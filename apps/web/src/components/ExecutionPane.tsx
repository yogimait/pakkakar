'use client';

import { useEffect, useRef } from 'react';
import { BookOpen, Camera, CheckSquare, Clock, FileText, Vault, X } from 'lucide-react';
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

function getChecklistBadgeTone(status: ChecklistStatus): string {
  switch (status) {
    case 'verified':
      return 'border-[var(--state-verified)]/35 bg-[var(--state-verified-bg)] text-[var(--state-verified)]';
    case 'verifying':
      return 'border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] text-[var(--accent-primary)]';
    case 'held':
      return 'border-[var(--state-warn)]/35 bg-[var(--state-warn-bg)] text-[var(--state-warn)]';
    case 'forfeited':
      return 'border-[var(--state-danger)]/35 bg-[var(--state-danger-bg)] text-[var(--state-danger)]';
    default:
      return 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]';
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

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
          {labels.contextTodayTitle}
        </h2>
        <button
          type="button"
          onClick={(e) => {
            onOpenVault(e.currentTarget);
            onAfterAction?.();
          }}
          aria-label={labels.vaultTitle}
          className="flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)]"
        >
          <Vault className="h-3.5 w-3.5" />
          <span>{labels.vaultBtn}</span>
        </button>
      </div>

      {/* Goal + Practicality Score */}
      <div className="border-y border-[var(--border-hairline)] py-3">
        {primaryGoal ? (
          <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--ink-primary)]">
            {primaryGoal.title}
          </p>
        ) : (
          <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
            {labels.noGoalsYet}
          </p>
        )}

        {practicalityScore !== null && (
          <div className="mt-2.5">
            <div className="mb-1 flex items-center justify-between text-[11.5px]">
              <span className="font-medium text-[var(--ink-muted)]">
                {labels.practicalityScore}
              </span>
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
                className={`h-full w-full origin-left ${
                  session.onboardingComplete
                    ? 'bg-[var(--state-verified)]'
                    : 'bg-[var(--state-danger)]'
                }`}
                style={{ transform: `scaleX(${practicalityScore / 100})` }}
              />
            </div>
          </div>
        )}

        {countdown && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12px]">
            <span className="flex items-center gap-1.5 text-[var(--ink-muted)]">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>{labels.timeLeftToProve}</span>
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--ink-primary)]">
              {countdown} {labels.leftSuffix}
            </span>
          </div>
        )}
      </div>

      {/* Today's Checklist */}
      <section aria-label={labels.todaysChecklist} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-primary)]">
            <CheckSquare className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{labels.todaysChecklist}</span>
          </h3>
          {totalCount > 0 && (
            <span className="tabular-nums rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
              {doneCount}/{totalCount}
            </span>
          )}
        </div>

        {checklist.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
            {labels.noChecklistYet}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12.5px] font-medium leading-snug text-[var(--ink-primary)]">
                    {item.title}
                  </span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${getChecklistBadgeTone(
                      item.status
                    )}`}
                  >
                    {getChecklistStatusLabel(item.status, labels)}
                  </span>
                </div>
                {item.proofRequirement && (
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                    {item.proofRequirement}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Funded Today & Send Proof CTA */}
      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[var(--ink-muted)]">{labels.contextFundedLabel}</span>
          {primaryFunded ? (
            <span className="tabular-nums rounded border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent-primary)]">
              {formatInr(primaryFunded.envelope.amountInr)}
            </span>
          ) : (
            <span className="text-[var(--ink-muted)]">{labels.noStakeToday}</span>
          )}
        </div>

        <button
          type="button"
          disabled={!canSendProof}
          onClick={() => {
            onTriggerProof();
            onAfterAction?.();
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Camera className="h-4 w-4" />
          <span>{labels.contextSubmitProof}</span>
        </button>

        {!canSendProof && (
          <p className="text-[11.5px] leading-snug text-[var(--ink-muted)]">
            {session.onboardingComplete && activeGoals.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--state-verified)]">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>{labels.contextAllSettled}</span>
              </span>
            ) : (
              proofBlockedHint ?? labels.setGoalFirstHint
            )}
          </p>
        )}
      </div>

      {/* Session Vault mini summary & Verified notes */}
      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
        <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
          {labels.sessionVault}
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-center text-[11px]">
          <div>
            <div className="text-[var(--ink-muted)]">{labels.unlocked}</div>
            <div className="tabular-nums font-semibold text-[var(--state-verified)]">
              {formatInr(session.vaultUnlockedInr)}
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">{labels.locked}</div>
            <div className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatInr(session.vaultLockedInr)}
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">{labels.forfeited}</div>
            <div
              className={`tabular-nums font-semibold ${
                session.vaultForfeitedInr > 0
                  ? 'text-[var(--state-danger)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {formatInr(session.vaultForfeitedInr)}
            </div>
          </div>
        </div>

        {streak > 0 && (
          <p className="tabular-nums text-[12px] font-medium text-[var(--state-warn)]">
            {streak} {labels.dayStreak}
          </p>
        )}

        <button
          type="button"
          onClick={(e) => {
            onOpenNotes(e.currentTarget);
            onAfterAction?.();
          }}
          className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
        >
          <span className="flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{labels.progressTitle}</span>
          </span>
        </button>
      </div>
    </div>
  );
}

/** Desktop right Live Execution pane showing checklist, countdown, practicality, and vault summary. */
export function ExecutionPane(props: ExecutionPaneSharedProps) {
  if (!props.session) return null;
  return (
    <aside className="hidden xl:flex xl:w-[268px] xl:shrink-0 xl:flex-col xl:gap-3 xl:overflow-y-auto xl:pt-4 xl:pb-4">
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
    <div className="fixed inset-0 z-40 flex justify-end bg-[var(--backdrop)] xl:hidden">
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
        className="animate-drawer-in flex h-dvh w-full max-w-[360px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {shared.labels.todaysChecklist}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={shared.labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <ExecutionPaneContent {...shared} onAfterAction={onClose} />
        </div>
      </aside>
    </div>
  );
}
