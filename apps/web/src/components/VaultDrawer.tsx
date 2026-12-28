'use client';

import { useEffect, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import {
  formatDateIst,
  formatInr,
  formatProcrastinationType,
  formatTimeIst,
  istDateKey,
  trapDialogTabFocus,
} from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { EnvelopeStatus, GoalCategory, LedgerEntryDto, VaultDto } from '@/lib/types';

interface VaultDrawerProps {
  open: boolean;
  locale: string;
  labels: UiLabels;
  onClose: () => void;
  vault: VaultDto | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNewWorkspace?: () => void;
}

export function VaultDrawer({
  open,
  locale,
  labels,
  onClose,
  vault,
  loading,
  error,
  onRefresh,
  onNewWorkspace,
}: VaultDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      trapDialogTabFocus(dialogRef.current, e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const ENVELOPE_BADGE: Record<EnvelopeStatus, { label: string; className: string }> = {
    locked: {
      label: labels.locked,
      className: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
    },
    unlocked: {
      label: labels.unlocked,
      className: 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]',
    },
    partial_downscale: {
      label: '₹10',
      className: 'bg-[var(--state-warn-bg)] text-[var(--state-warn)]',
    },
    forfeited: {
      label: labels.forfeited,
      className: 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]',
    },
    rolled_over: {
      label: labels.envRolledOver,
      className: 'bg-[var(--accent-soft)] text-[var(--accent-primary)]',
    },
  };

  const LEDGER_LABELS: Record<LedgerEntryDto['type'], string> = {
    deposit: labels.ledgerDeposit,
    unlock: labels.unlocked,
    downscale_unlock: labels.ledgerDownscale,
    rollover: labels.ledgerRollover,
    forfeit: labels.ledgerForfeit,
  };

  const CATEGORY_LABELS: Record<GoalCategory, string> = {
    study: labels.catStudy,
    reading: labels.catReading,
    cleaning: labels.catCleaning,
    fitness: labels.catFitness,
    custom: labels.catCustom,
  };

  const GOAL_STATUS_LABELS: Record<'active' | 'archived' | 'completed', string> = {
    active: labels.statusActive,
    archived: labels.statusArchived,
    completed: labels.statusCompleted,
  };

  const session = vault?.session;
  const goals = vault?.goals ?? [];
  const envelopes = vault?.envelopes ?? [];
  const ledger = vault?.ledger ?? [];
  const goalTitleById = new Map(goals.map((g) => [g.id, g.title]));
  const todayKey = istDateKey();

  const settledDaysCount = new Set(
    envelopes
      .filter((e) => e.kind === 'daily' && (e.status === 'unlocked' || e.status === 'partial_downscale'))
      .map((e) => e.dateIst)
  ).size;
  const totalDays = Math.max(1, session?.durationDays ?? 10);

  const ledgerByDate = new Map<string, LedgerEntryDto[]>();
  for (const entry of ledger) {
    const dateLabel = formatDateIst(entry.createdAt, locale);
    const list = ledgerByDate.get(dateLabel) ?? [];
    list.push(entry);
    ledgerByDate.set(dateLabel, list);
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[var(--backdrop)] backdrop-blur-[2px]">
      <button
        type="button"
        tabIndex={-1}
        aria-label={labels.cancel}
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={labels.vaultTitle}
        className="animate-drawer-in flex h-dvh w-full flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)] shadow-[var(--shadow-overlay)] md:max-w-[432px]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="font-display text-[21px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              {labels.vaultTitle}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
              {labels.vaultSubtitle} = {formatInr(session?.depositInr ?? 200)}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="quiet-scroll flex-1 space-y-6 overflow-y-auto px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--state-danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--state-danger)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="min-h-[36px] font-semibold underline"
              >
                {labels.retry}
              </button>
            </div>
          )}

          {loading && !vault ? (
            <p className="text-[13px] text-[var(--ink-muted)]">{labels.loadingVault}</p>
          ) : (
            <>
              {session && (
                <section className="rounded-2xl bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-pill)]">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                    <h3 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
                      {session.onboardingComplete
                        ? `${session.durationDays} ${labels.dayPlanSuffix} (${formatInr(session.depositInr)})`
                        : `${labels.simulatedVault} (${formatInr(session.depositInr)})`}
                    </h3>
                    <span className="tabular-nums shrink-0 rounded-full bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                      {session.onboardingComplete
                        ? `${formatInr(session.dailyBudgetInr)}${labels.perDay}`
                        : labels.onboardingStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] py-3.5">
                    <div className="pr-2">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {labels.unlocked}
                      </div>
                      <div className="tabular-nums mt-0.5 text-[18px] font-semibold text-[var(--state-verified)]">
                        {formatInr(session.vaultUnlockedInr)}
                      </div>
                    </div>
                    <div className="px-3">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {labels.locked}
                      </div>
                      <div className="tabular-nums mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
                        {formatInr(session.vaultLockedInr)}
                      </div>
                    </div>
                    <div className="pl-3">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {labels.forfeited}
                      </div>
                      <div
                        className={`tabular-nums mt-0.5 text-[18px] font-semibold ${
                          session.vaultForfeitedInr > 0
                            ? 'text-[var(--state-danger)]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {formatInr(session.vaultForfeitedInr)}
                      </div>
                    </div>
                  </div>

                  {session.onboardingComplete && (
                    <>
                      {totalDays <= 30 ? (
                        <div className="grid grid-cols-10 gap-1" aria-hidden="true">
                          {Array.from({ length: totalDays }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 rounded-full ${
                                idx < settledDaysCount
                                  ? 'bg-[var(--state-verified)]'
                                  : 'bg-[var(--bg-subtle)]'
                              }`}
                            />
                          ))}
                        </div>
                      ) : (
                        <div
                          aria-hidden="true"
                          className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                        >
                          <div
                            className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--state-verified)]"
                            style={{ transform: `scaleX(${Math.min(1, settledDaysCount / totalDays)})` }}
                          />
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[12px] text-[var(--ink-secondary)]">
                        <span>{formatProcrastinationType(session.procrastinationType, labels)}</span>
                        <span className="tabular-nums font-semibold text-[var(--state-verified)]">
                          {settledDaysCount} {labels.ofWord} {totalDays} {labels.daysUnlocked}
                        </span>
                      </div>
                    </>
                  )}
                </section>
              )}

              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    {labels.goalsTitle} ({goals.length})
                  </h3>
                  {onNewWorkspace && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNewWorkspace();
                      }}
                      className="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-[12.5px] font-semibold text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{labels.newGoalSession}</span>
                    </button>
                  )}
                </div>

                {goals.length === 0 ? (
                  <p className="rounded-xl bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    {labels.noGoalsYet}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] px-4 shadow-[var(--shadow-pill)]">
                    {goals.map((goal) => {
                      const todayEnv = envelopes.find(
                        (env) =>
                          env.goalId === goal.id &&
                          env.kind === 'daily' &&
                          env.dateIst === todayKey
                      );
                      const stakeBadge =
                        !todayEnv || todayEnv.amountInr <= 0
                          ? {
                              label: labels.noStakeToday,
                              tone: 'bg-[var(--bg-canvas)] text-[var(--ink-muted)]',
                            }
                          : todayEnv.status === 'unlocked'
                            ? {
                                label: `${formatInr(todayEnv.amountInr)} ${labels.unlockedPast}`,
                                tone: 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]',
                              }
                            : todayEnv.status === 'partial_downscale'
                              ? {
                                  label: `${formatInr(Math.min(10, todayEnv.amountInr))} ${labels.unlockedPast}`,
                                  tone: 'bg-[var(--state-warn-bg)] text-[var(--state-warn)]',
                                }
                              : todayEnv.status === 'forfeited'
                                ? {
                                    label: labels.forfeitedToday,
                                    tone: 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]',
                                  }
                                : {
                                    label: `${formatInr(todayEnv.amountInr)} ${labels.todayWord}`,
                                    tone: 'bg-[var(--accent-soft)] text-[var(--accent-primary)]',
                                  };
                      return (
                        <li key={goal.id} className="py-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
                              {goal.title}
                            </span>
                            <span
                              className={`tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${stakeBadge.tone}`}
                            >
                              {stakeBadge.label}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                            <span>{CATEGORY_LABELS[goal.category]}</span>
                            <span>{GOAL_STATUS_LABELS[goal.status]}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    {labels.envelopesTitle}
                  </h3>
                  <span className="tabular-nums text-[12px] font-medium text-[var(--ink-muted)]">
                    {envelopes.length} {labels.totalWord}
                  </span>
                </div>
                {envelopes.length === 0 ? (
                  <p className="rounded-xl bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    {labels.noEnvelopes}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] px-4 shadow-[var(--shadow-pill)]">
                    {envelopes.map((env) => {
                      const badge = ENVELOPE_BADGE[env.status];
                      const goalLabel = goalTitleById.get(env.goalId) ?? labels.dailySlice;
                      return (
                        <li key={env.id} className="py-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
                                <span className="tabular-nums font-medium">{env.dateIst}</span>
                                {env.kind === 'buffer' && (
                                  <span className="rounded-full bg-[var(--state-warn-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--state-warn)]">
                                    {labels.bufferStillLocked}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                                {env.miniGoal ? `${labels.miniPrefix} ${env.miniGoal}` : goalLabel}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`tabular-nums text-[14px] font-semibold ${
                                  env.status === 'unlocked'
                                    ? 'text-[var(--state-verified)]'
                                    : 'text-[var(--ink-primary)]'
                                }`}
                              >
                                {formatInr(env.amountInr)}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  {labels.ledgerStatement}
                </h3>
                {ledger.length === 0 ? (
                  <p className="rounded-xl bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    {labels.noLedger}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {Array.from(ledgerByDate.entries()).map(([dateGroup, entries]) => (
                      <div key={dateGroup}>
                        <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--ink-muted)]">
                          {dateGroup}
                        </div>
                        <ul className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] px-4 shadow-[var(--shadow-pill)]">
                          {entries.map((entry) => {
                            const isPositive =
                              entry.type === 'unlock' || entry.type === 'downscale_unlock';
                            return (
                              <li key={entry.id} className="py-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                                    {formatInr(entry.amountInr)} · {LEDGER_LABELS[entry.type]}
                                  </span>
                                  <span
                                    className={`tabular-nums text-[14px] font-semibold ${
                                      isPositive
                                        ? 'text-[var(--state-verified)]'
                                        : 'text-[var(--ink-primary)]'
                                    }`}
                                  >
                                    {isPositive ? '+' : ''}
                                    {formatInr(entry.amountInr)}
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between text-[11.5px] text-[var(--ink-muted)]">
                                  <span className="tabular-nums">
                                    {labels.locked} {formatInr(entry.lockedAfterInr)} / {labels.unlocked}{' '}
                                    {formatInr(entry.unlockedAfterInr)}
                                  </span>
                                  <span>{formatTimeIst(entry.createdAt, locale)}</span>
                                </div>
                                <details className="mt-1.5 text-[11.5px] text-[var(--ink-muted)]">
                                  <summary className="cursor-pointer font-medium hover:text-[var(--accent-primary)]">
                                    {labels.receiptHash}
                                  </summary>
                                  <p className="font-mono-tabular mt-1 break-all rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
                                    #{entry.entryHash.slice(0, 12)} ← #{entry.prevHash.slice(0, 8)}
                                  </p>
                                </details>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
