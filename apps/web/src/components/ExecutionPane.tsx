'use client';

import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Loader2,
  Vault,
  X,
  XCircle,
} from 'lucide-react';
import { formatCountdown, formatInr, trapDialogTabFocus, type FundedGoalOption } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { ChecklistItemDto, ChecklistStatus, GoalDto, SessionDto } from '@/lib/types';

interface ExecutionPaneSharedProps {
  session: SessionDto | null;
  activeGoals: GoalDto[];
  fundedGoals: FundedGoalOption[];
  checklist: ChecklistItemDto[];
  cutoffAt: string | null;
  nowMs: number;
  proofBlockedHint: string | null;
  labels: UiLabels;
  onTriggerProof: () => void;
  onOpenVault: (trigger: HTMLButtonElement) => void;
  onOpenNotes: (trigger: HTMLButtonElement) => void;
}

function getChecklistIcon(status: ChecklistStatus) {
  switch (status) {
    case 'verified':
      return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-verified)]" />;
    case 'verifying':
      return <Loader2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />;
    case 'held':
      return <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-warn)]" />;
    case 'forfeited':
      return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-danger)]" />;
    default:
      return <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)]/60" />;
  }
}

function getChecklistStatusTone(status: ChecklistStatus): string {
  switch (status) {
    case 'verified':
      return 'text-[var(--state-verified)]';
    case 'verifying':
      return 'text-[var(--accent-primary)]';
    case 'held':
      return 'text-[var(--state-warn)]';
    case 'forfeited':
      return 'text-[var(--state-danger)]';
    default:
      return 'text-[var(--ink-muted)]';
  }
}

function getChecklistStatusLabel(status: ChecklistStatus, labels: UiLabels): string {
  switch (status) {
    case 'verified':
      return labels.sealVerified;
    case 'verifying':
      return labels.verifyingStatus;
    case 'held':
      return labels.heldStatus;
    case 'forfeited':
      return labels.forfeited;
    default:
      return labels.pendingStatus;
  }
}

function ExecutionPaneContent({
  session,
  activeGoals,
  fundedGoals,
  checklist,
  cutoffAt,
  nowMs,
  proofBlockedHint,
  labels,
  onTriggerProof,
  onOpenVault,
  onOpenNotes,
  onAfterAction,
}: ExecutionPaneSharedProps & { onAfterAction?: () => void }) {
  if (!session) return null;

  const primaryFunded = fundedGoals[0] ?? null;
  const primaryGoal = primaryFunded?.goal ?? activeGoals[0] ?? null;
  const streak = session.currentStreak ?? 0;
  const practicalityScore =
    session.practicalityScore !== null && session.practicalityScore !== undefined
      ? Math.max(0, Math.min(100, Math.round(session.practicalityScore)))
      : null;

  const doneCount = checklist.filter((item) => item.status === 'verified').length;
  const totalCount = checklist.length;
  const countdown = formatCountdown(cutoffAt ?? session.cutoffAt, nowMs);
  const canSendProof = session.onboardingComplete && primaryFunded !== null;

  const deposit = Math.max(1, session.depositInr);
  const unlockedPct = Math.min(1, session.vaultUnlockedInr / deposit);
  const forfeitedPct = Math.min(1 - unlockedPct, session.vaultForfeitedInr / deposit);

  return (
    <div className="flex h-full flex-col">
      {/* Scrollable inspector body */}
      <div className="quiet-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-4 pb-4">
        {/* Countdown hero */}
        {countdown && (
          <div className="rounded-2xl bg-[var(--bg-surface)] px-4 py-3.5 shadow-[var(--shadow-pill)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              <Clock className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" />
              <span>{labels.timeLeftToProve}</span>
            </div>
            <div className="font-mono-tabular mt-1 text-[26px] font-semibold tracking-tight leading-none text-[var(--ink-primary)]">
              {countdown}
            </div>
            <div className="mt-1 text-[11.5px] text-[var(--ink-muted)]">{labels.leftSuffix}</div>
          </div>
        )}

        {/* Active goal & Practicality bar */}
        <div className="space-y-2.5">
          <h2 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            {labels.contextTodayTitle}
          </h2>
          {primaryGoal ? (
            <p className="line-clamp-3 text-[14px] font-semibold leading-snug text-[var(--ink-primary)]">
              {primaryGoal.title}
            </p>
          ) : (
            <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
              {labels.noGoalsYet}
            </p>
          )}

          {practicalityScore !== null && (
            <div className="pt-1">
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-muted)]">{labels.practicalityScore}</span>
                <span
                  className={`tabular-nums font-semibold ${
                    session.onboardingComplete
                      ? 'text-[var(--state-verified)]'
                      : 'text-[var(--state-danger)]'
                  }`}
                >
                  {practicalityScore}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={labels.practicalityScore}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={practicalityScore}
                className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
              >
                <div
                  className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                    session.onboardingComplete
                      ? 'bg-[var(--state-verified)]'
                      : 'bg-[var(--state-danger)]'
                  }`}
                  style={{ transform: `scaleX(${practicalityScore / 100})` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Today's Checklist — crisp hairline rows, zero box-in-box clutter */}
        <section
          aria-label={labels.todaysChecklist}
          className="space-y-2 border-t border-[var(--border-hairline)] pt-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {labels.todaysChecklist}
            </h3>
            {totalCount > 0 && (
              <span className="tabular-nums text-[12px] font-semibold text-[var(--ink-secondary)]">
                {doneCount}/{totalCount}
              </span>
            )}
          </div>

          {checklist.length === 0 ? (
            <p className="py-2 text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
              {labels.noChecklistYet}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {checklist.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5 py-2.5">
                  {getChecklistIcon(item.status)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[13px] font-medium leading-snug ${
                          item.status === 'verified'
                            ? 'text-[var(--ink-primary)]'
                            : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`shrink-0 text-[11px] font-semibold ${getChecklistStatusTone(
                          item.status
                        )}`}
                      >
                        {getChecklistStatusLabel(item.status, labels)}
                      </span>
                    </div>
                    {item.proofRequirement && (
                      <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--ink-muted)]">
                        {item.proofRequirement}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Funded today + Proof CTA */}
        <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex items-center justify-between gap-2 text-[12.5px]">
            <span className="text-[var(--ink-muted)]">{labels.contextFundedLabel}</span>
            {primaryFunded ? (
              <span className="tabular-nums font-semibold text-[var(--accent-primary)]">
                {formatInr(primaryFunded.envelope.amountInr)}
              </span>
            ) : (
              <span className="font-medium text-[var(--ink-secondary)]">{labels.noStakeToday}</span>
            )}
          </div>

          <button
            type="button"
            disabled={!canSendProof}
            onClick={() => {
              onTriggerProof();
              onAfterAction?.();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-muted)] disabled:shadow-none"
          >
            <Camera className="h-4 w-4" />
            <span>{labels.contextSubmitProof}</span>
          </button>

          {!canSendProof && (
            <p className="text-[11.5px] leading-snug text-[var(--ink-muted)]">
              {session.onboardingComplete && activeGoals.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--state-verified)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{labels.contextAllSettled}</span>
                </span>
              ) : (
                proofBlockedHint ?? labels.setGoalFirstHint
              )}
            </p>
          )}
        </div>
      </div>

      {/* Anchored Session Vault & Quick Links footer */}
      <div className="shrink-0 space-y-3 border-t border-[var(--border-hairline)] px-4 pt-3 pb-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {labels.sessionVault}
            </span>
            {streak > 0 && (
              <span className="tabular-nums inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent-gold)]">
                <Flame className="h-3.5 w-3.5" />
                <span>
                  {streak} {labels.dayStreak}
                </span>
              </span>
            )}
          </div>

          <div
            aria-hidden="true"
            className="relative mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
          >
            <div
              className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--state-verified)] transition-transform duration-300"
              style={{ transform: `scaleX(${unlockedPct})` }}
            />
            {forfeitedPct > 0 && (
              <div
                className="absolute inset-y-0 right-0 w-full origin-right bg-[var(--state-danger)] transition-transform duration-300"
                style={{ transform: `scaleX(${forfeitedPct})` }}
              />
            )}
          </div>

          <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.unlocked}</dt>
              <dd className="tabular-nums mt-0.5 text-[12.5px] font-semibold text-[var(--state-verified)]">
                {formatInr(session.vaultUnlockedInr)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.locked}</dt>
              <dd className="tabular-nums mt-0.5 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                {formatInr(session.vaultLockedInr)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.forfeited}</dt>
              <dd
                className={`tabular-nums mt-0.5 text-[12.5px] font-semibold ${
                  session.vaultForfeitedInr > 0
                    ? 'text-[var(--state-danger)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {formatInr(session.vaultForfeitedInr)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              onOpenNotes(e.currentTarget);
              onAfterAction?.();
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2 text-[12px] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="truncate">{labels.notesBtn}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              onOpenVault(e.currentTarget);
              onAfterAction?.();
            }}
            aria-label={labels.vaultTitle}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2 text-[12px] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <Vault className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="truncate">{labels.vaultBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Desktop right Live Execution inspector rail. */
export function ExecutionPane(props: ExecutionPaneSharedProps) {
  if (!props.session) return null;
  return (
    <aside className="hidden xl:flex xl:w-[288px] xl:shrink-0 xl:flex-col xl:border-l xl:border-[var(--border-hairline)] xl:bg-[var(--bg-rail)]">
      <ExecutionPaneContent {...props} />
    </aside>
  );
}

interface ExecutionDrawerProps extends ExecutionPaneSharedProps {
  open: boolean;
  onClose: () => void;
}

/** Responsive drawer exposing Live Execution pane on mobile and compact desktop viewports. */
export function ExecutionDrawer({ open, onClose, ...shared }: ExecutionDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      trapDialogTabFocus(dialogRef.current, e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[var(--backdrop)] backdrop-blur-[2px] xl:hidden">
      <button
        type="button"
        tabIndex={-1}
        aria-label={shared.labels.cancel}
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={shared.labels.todaysChecklist}
        className="animate-drawer-in flex h-dvh w-full max-w-[356px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {shared.labels.todaysChecklist}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={shared.labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <ExecutionPaneContent {...shared} onAfterAction={onClose} />
        </div>
      </aside>
    </div>
  );
}
