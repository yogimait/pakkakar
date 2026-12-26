'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  formatDateIst,
  formatInr,
  formatProcrastinationType,
  formatTimeIst,
  istDateKey,
} from '@/lib/helpers';
import type { EnvelopeStatus, GoalCategory, LedgerEntryDto, VaultDto } from '@/lib/types';

interface VaultDrawerProps {
  open: boolean;
  onClose: () => void;
  vault: VaultDto | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateGoal: (input: { title: string; category: GoalCategory; proofRule?: string }) => Promise<void>;
}

const ENVELOPE_BADGE: Record<EnvelopeStatus, { label: string; className: string }> = {
  locked: {
    label: 'Locked',
    className: 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
  },
  unlocked: {
    label: 'Unlocked',
    className: 'border-[var(--state-verified)]/40 bg-[var(--state-verified-bg)] text-[var(--state-verified)]',
  },
  partial_downscale: {
    label: 'Partial ₹10',
    className: 'border-[var(--state-warn)]/40 bg-[var(--state-warn-bg)] text-[var(--state-warn)]',
  },
  forfeited: {
    label: 'Forfeited',
    className: 'border-[var(--state-danger)]/40 bg-[var(--state-danger-bg)] text-[var(--state-danger)]',
  },
  rolled_over: {
    label: 'Rolled over',
    className: 'border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] text-[var(--accent-primary)]',
  },
};

const LEDGER_LABELS: Record<LedgerEntryDto['type'], string> = {
  deposit: 'Simulated deposit locked',
  unlock: 'Unlocked',
  downscale_unlock: 'Mini-goal unlocked',
  rollover: 'Moved to buffer',
  forfeit: 'Forfeited (missed day)',
};

export function VaultDrawer({
  open,
  onClose,
  vault,
  loading,
  error,
  onRefresh,
  onCreateGoal,
}: VaultDrawerProps) {
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState<GoalCategory>('study');
  const [proofRule, setProofRule] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalFormError, setGoalFormError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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

  // Group ledger entries by IST date
  const ledgerByDate = new Map<string, LedgerEntryDto[]>();
  for (const entry of ledger) {
    const dateLabel = formatDateIst(entry.createdAt);
    const list = ledgerByDate.get(dateLabel) ?? [];
    list.push(entry);
    ledgerByDate.set(dateLabel, list);
  }

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = goalTitle.trim();
    if (!trimmed) {
      setGoalFormError('Enter a clear daily goal.');
      return;
    }
    setSavingGoal(true);
    setGoalFormError(null);
    try {
      await onCreateGoal({
        title: trimmed,
        category: goalCategory,
        proofRule: proofRule.trim() || undefined,
      });
      setGoalTitle('');
      setProofRule('');
      setShowGoalForm(false);
    } catch (err) {
      setGoalFormError(err instanceof Error ? err.message : 'Failed to create goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35">
      <button
        type="button"
        aria-label="Close vault drawer backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Vault Ledger and Goals"
        className="animate-drawer-in flex h-dvh w-full flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)] md:max-w-[420px]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div>
            <h2 className="font-display text-[19px] font-semibold text-[var(--ink-primary)]">
              Vault Ledger &amp; Goals
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Simulated deposit · locked + unlocked + forfeited = {formatInr(session?.depositInr ?? 200)}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Vault Ledger drawer"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--state-danger)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="min-h-[36px] font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading && !vault ? (
            <p className="text-[13px] text-[var(--ink-muted)]">Loading vault…</p>
          ) : (
            <>
              {/* Plan Summary Card */}
              {session && (
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                    <h3 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
                      {session.durationDays}-day simulated plan ({formatInr(session.depositInr)})
                    </h3>
                    <span className="tabular-nums shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                      {formatInr(session.dailyBudgetInr)}/day
                    </span>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] py-3">
                    <div className="pr-2">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">Unlocked</div>
                      <div className="tabular-nums mt-0.5 text-[17px] font-semibold text-[var(--state-verified)]">
                        {formatInr(session.vaultUnlockedInr)}
                      </div>
                    </div>
                    <div className="px-3">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">Locked</div>
                      <div className="tabular-nums mt-0.5 text-[17px] font-semibold text-[var(--ink-primary)]">
                        {formatInr(session.vaultLockedInr)}
                      </div>
                    </div>
                    <div className="pl-3">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">Forfeited</div>
                      <div
                        className={`tabular-nums mt-0.5 text-[17px] font-semibold ${
                          session.vaultForfeitedInr > 0
                            ? 'text-[var(--state-danger)]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {formatInr(session.vaultForfeitedInr)}
                      </div>
                    </div>
                  </div>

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

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[12px] text-[var(--ink-secondary)]">
                    <span>{formatProcrastinationType(session.procrastinationType)}</span>
                    <span className="tabular-nums font-semibold text-[var(--state-verified)]">
                      {settledDaysCount} of {totalDays} days unlocked
                    </span>
                  </div>
                </section>
              )}

              {/* Goals & Today's Envelopes */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
                    Goals ({goals.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowGoalForm((prev) => !prev)}
                    className="flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add goal</span>
                  </button>
                </div>

                {showGoalForm && (
                  <form
                    onSubmit={handleCreateGoal}
                    className="mb-3 space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--ink-secondary)]">
                        Goal title
                      </label>
                      <input
                        type="text"
                        value={goalTitle}
                        onChange={(e) => setGoalTitle(e.target.value)}
                        placeholder="e.g. Read 10 pages with handwritten notes"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[14px] text-[var(--ink-primary)]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--ink-secondary)]">
                          Category
                        </label>
                        <select
                          value={goalCategory}
                          onChange={(e) => setGoalCategory(e.target.value as GoalCategory)}
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[13px] text-[var(--ink-primary)]"
                        >
                          <option value="study">Study</option>
                          <option value="reading">Reading</option>
                          <option value="cleaning">Cleaning</option>
                          <option value="fitness">Fitness</option>
                          <option value="custom">Custom</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--ink-secondary)]">
                          Proof rule (optional)
                        </label>
                        <input
                          type="text"
                          value={proofRule}
                          onChange={(e) => setProofRule(e.target.value)}
                          placeholder="Photo of notes"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[13px] text-[var(--ink-primary)]"
                        />
                      </div>
                    </div>
                    {goalFormError && (
                      <p className="text-[12.5px] text-[var(--state-danger)]">{goalFormError}</p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowGoalForm(false)}
                        className="min-h-[44px] rounded-lg px-3.5 text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingGoal}
                        className="min-h-[44px] rounded-lg bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
                      >
                        {savingGoal ? 'Saving…' : 'Save goal'}
                      </button>
                    </div>
                  </form>
                )}

                {goals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    No goals yet. Set one in chat or tap Add goal above.
                  </p>
                ) : (
                  <ul className="space-y-2">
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
                              label: 'No stake today',
                              tone: 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]',
                            }
                          : todayEnv.status === 'unlocked'
                            ? {
                                label: `${formatInr(todayEnv.amountInr)} unlocked`,
                                tone: 'border-[var(--state-verified)]/30 bg-[var(--state-verified-bg)] text-[var(--state-verified)]',
                              }
                            : todayEnv.status === 'partial_downscale'
                              ? {
                                  label: `${formatInr(Math.min(10, todayEnv.amountInr))} unlocked`,
                                  tone: 'border-[var(--state-warn)]/30 bg-[var(--state-warn-bg)] text-[var(--state-warn)]',
                                }
                              : todayEnv.status === 'forfeited'
                                ? {
                                    label: 'Forfeited today',
                                    tone: 'border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] text-[var(--state-danger)]',
                                  }
                                : {
                                    label: `${formatInr(todayEnv.amountInr)} today`,
                                    tone: 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--accent-primary)]',
                                  };
                      return (
                        <li
                          key={goal.id}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
                              {goal.title}
                            </span>
                            <span
                              className={`tabular-nums shrink-0 rounded border px-2 py-0.5 text-[12px] font-semibold ${stakeBadge.tone}`}
                            >
                              {stakeBadge.label}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                            <span className="capitalize">{goal.category}</span>
                            <span className="capitalize">{goal.status}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Daily & Buffer Envelopes */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
                    Daily &amp; Buffer Envelopes
                  </h3>
                  <span className="tabular-nums text-[12px] font-medium text-[var(--ink-muted)]">
                    {envelopes.length} total
                  </span>
                </div>
                {envelopes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    Daily envelopes appear once a goal is active.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                    {envelopes.map((env) => {
                      const badge = ENVELOPE_BADGE[env.status];
                      const goalLabel = goalTitleById.get(env.goalId) ?? 'Daily slice';
                      return (
                        <li key={env.id} className="px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
                                <span className="tabular-nums font-medium">{env.dateIst}</span>
                                {env.kind === 'buffer' && (
                                  <span className="rounded border border-[var(--state-warn)]/30 bg-[var(--state-warn-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--state-warn)]">
                                    Buffer · still locked
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                                {env.miniGoal ? `Mini: ${env.miniGoal}` : goalLabel}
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
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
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

              {/* Ledger grouped by IST date */}
              <section>
                <h3 className="font-display mb-2 text-[16px] font-semibold text-[var(--ink-primary)]">
                  Ledger Statement
                </h3>
                {ledger.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-[13px] text-[var(--ink-muted)]">
                    No ledger transitions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {Array.from(ledgerByDate.entries()).map(([dateGroup, entries]) => (
                      <div key={dateGroup}>
                        <div className="mb-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                          {dateGroup}
                        </div>
                        <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                          {entries.map((entry) => {
                            const isPositive =
                              entry.type === 'unlock' || entry.type === 'downscale_unlock';
                            return (
                              <li key={entry.id} className="px-3.5 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                                    {formatInr(entry.amountInr)} {LEDGER_LABELS[entry.type].toLowerCase()}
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
                                <div className="mt-1 flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
                                  <span className="tabular-nums">
                                    Locked {formatInr(entry.lockedAfterInr)} / Unlocked {formatInr(entry.unlockedAfterInr)}
                                  </span>
                                  <span>{formatTimeIst(entry.createdAt)}</span>
                                </div>
                                <details className="mt-1.5 text-[11.5px] text-[var(--ink-muted)]">
                                  <summary className="cursor-pointer font-medium hover:text-[var(--accent-primary)]">
                                    Receipt hash
                                  </summary>
                                  <p className="font-mono-tabular mt-1 break-all rounded bg-[var(--bg-canvas)] px-2 py-1 text-[11px]">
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
