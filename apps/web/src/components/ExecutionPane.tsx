'use client';

import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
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
import { Bahi, type BahiState } from '@/components/Bahi';
import {
  formatCountdown,
  formatInr,
  trapDialogTabFocus,
  type FundedGoalOption,
} from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type {
  ChecklistItemDto,
  ChecklistStatus,
  EnvelopeDto,
  GoalDto,
  SessionDto,
} from '@/lib/types';

interface ExecutionPaneSharedProps {
  session: SessionDto | null;
  activeGoals: GoalDto[];
  fundedGoals: FundedGoalOption[];
  checklist: ChecklistItemDto[];
  envelopes?: EnvelopeDto[];
  bahiState?: BahiState;
  cutoffAt: string | null;
  nowMs: number;
  proofBlockedHint: string | null;
  labels: UiLabels;
  onTriggerProof: () => void;
  onFillPrompt?: (text: string) => void;
  onOpenVault: (trigger: HTMLButtonElement) => void;
  onOpenNotes: (trigger: HTMLButtonElement) => void;
}

function getChecklistIcon(status: ChecklistStatus) {
  switch (status) {
    case 'verified':
      return <CheckCircle2 className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[var(--state-verified)]" />;
    case 'verifying':
      return <Loader2 className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[var(--accent-primary)]" />;
    case 'held':
      return <AlertCircle className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[var(--state-warn)]" />;
    case 'forfeited':
      return <XCircle className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[var(--state-danger)]" />;
    default:
      return <Circle className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[var(--ink-muted)]/45" />;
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

function CountdownDial({
  cutoffIso,
  nowMs,
  countdown,
  settled,
  leftSuffix,
  timeLabel,
  size = 132,
}: {
  cutoffIso: string | null | undefined;
  nowMs: number;
  countdown: string;
  settled: boolean;
  leftSuffix: string;
  timeLabel: string;
  size?: number;
}) {
  const remainingMs = cutoffIso ? Math.max(0, new Date(cutoffIso).getTime() - nowMs) : 0;
  const fullDayMs = 24 * 3600_000;
  const ratio = settled ? 1 : Math.max(0.05, Math.min(1, remainingMs / fullDayMs));
  const urgent = !settled && remainingMs > 0 && remainingMs < 2 * 3600_000;

  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - ratio);

  const ringStroke = settled
    ? 'var(--hero-ring-done)'
    : urgent
      ? 'var(--hero-ring-urgent)'
      : 'var(--hero-ring-active)';

  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex shrink-0 items-center justify-center"
      aria-label={`${timeLabel} ${countdown} ${leftSuffix}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--hero-ring-track)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={ringStroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`font-mono-tabular font-medium tracking-tight leading-none text-[var(--hero-ink)] ${
            size < 120 ? 'text-[15px]' : 'text-[18px]'
          }`}
        >
          {countdown}
        </span>
        <span className="mt-1.5 text-[10px] font-medium tracking-widest text-[var(--hero-muted)] uppercase">
          {leftSuffix}
        </span>
      </div>
    </div>
  );
}

function MissionBoardContent({
  session,
  activeGoals,
  fundedGoals,
  checklist,
  envelopes = [],
  bahiState = 'idle',
  cutoffAt,
  nowMs,
  proofBlockedHint,
  labels,
  onTriggerProof,
  onFillPrompt,
  onOpenVault,
  onOpenNotes,
  onAfterAction,
  compact = false,
}: ExecutionPaneSharedProps & { onAfterAction?: () => void; compact?: boolean }) {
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
  const effectiveCutoff = cutoffAt ?? session.cutoffAt;
  const countdown = formatCountdown(effectiveCutoff, nowMs);
  const canSendProof = session.onboardingComplete && primaryFunded !== null;
  const settledToday = session.onboardingComplete && activeGoals.length > 0 && primaryFunded === null;

  const totalDays = Math.max(1, session.durationDays ?? 10);
  const verifiedDates = new Set(
    envelopes
      .filter((e) => e.kind === 'daily' && (e.status === 'unlocked' || e.status === 'partial_downscale'))
      .map((e) => e.dateIst)
  );
  const forfeitedDates = new Set(
    envelopes.filter((e) => e.kind === 'daily' && e.status === 'forfeited').map((e) => e.dateIst)
  );
  const verifiedDayCount = verifiedDates.size;
  const forfeitedDayCount = forfeitedDates.size;

  const todayAmount = primaryFunded ? primaryFunded.envelope.amountInr : session.dailyBudgetInr;

  return (
    <div className={compact ? 'space-y-5' : 'mx-auto w-full max-w-[860px] space-y-6'}>
      {!session.onboardingComplete ? (
        /* MINIMAL ONBOARDING RITUAL STAGE */
        <>
          <div className="mission-hero-surface relative overflow-hidden rounded-[28px] p-7 sm:p-10">
            <div className="relative z-10 flex flex-col items-start gap-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-[40ch]">
                <h2 className="font-display text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--hero-ink)] sm:text-[38px]">
                  {labels.emptyHeading}
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--hero-muted)]">
                  {labels.emptyBody}
                </p>

                {onFillPrompt && (
                  <div className="mt-7 flex flex-wrap gap-2.5">
                    {[labels.exampleRead, labels.exampleClean].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          onFillPrompt(prompt);
                          onAfterAction?.();
                        }}
                        className="group inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--hero-cta-bg)] px-5 py-2 text-[13.5px] font-semibold text-[var(--hero-cta-ink)] transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <span>{prompt}</span>
                        <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="shrink-0 self-center sm:self-auto">
                <Bahi
                  state={bahiState === 'idle' ? 'greeting' : bahiState}
                  size={compact ? 76 : 96}
                  interactive
                  showAura
                  onDark
                />
              </div>
            </div>
          </div>

          {/* Whisper-clean 1-line protocol strip — avoids assuming 10 days before user confirms timeline */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--border-subtle)] px-1 pb-4 text-[12.5px] text-[var(--ink-muted)]">
            <span>
              <strong className="font-mono-tabular mr-1.5 text-[var(--accent-primary)]">01</strong>
              {labels.contextStartChat}
            </span>
            <span className="tabular-nums">
              <strong className="font-mono-tabular mr-1.5 text-[var(--accent-primary)]">02</strong>
              {formatInr(session.depositInr)} {labels.simulatedVault}
            </span>
            <span>
              <strong className="font-mono-tabular mr-1.5 text-[var(--accent-primary)]">03</strong>
              {labels.todaysChecklist}
            </span>
          </div>

          {/* Serene empty checklist + practicality readout */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <section aria-label={labels.todaysChecklist} className="min-w-0 flex-1 space-y-2 px-1">
              <h3 className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                {labels.todaysChecklist}
              </h3>
              <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                {labels.noChecklistYet}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  disabled={!canSendProof}
                  onClick={() => {
                    onTriggerProof();
                    onAfterAction?.();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--bg-subtle)] px-4 text-[13px] font-medium text-[var(--ink-muted)] disabled:cursor-not-allowed"
                >
                  <Camera className="h-4 w-4" />
                  <span>{labels.contextSubmitProof}</span>
                </button>
                {proofBlockedHint && (
                  <p className="mt-2 text-[12px] text-[var(--ink-muted)]">{proofBlockedHint}</p>
                )}
              </div>
            </section>

            <div className="shrink-0 px-1 sm:text-right">
              <span className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                {labels.practicalityScore}
              </span>
              <div
                className={`mt-1 font-display text-[36px] font-semibold leading-none tabular-nums ${
                  practicalityScore !== null
                    ? 'text-[var(--state-danger)]'
                    : 'text-[var(--ink-muted)]/40'
                }`}
              >
                {practicalityScore !== null ? `${practicalityScore}%` : '—'}
              </div>
              {countdown && (
                <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[var(--ink-muted)] sm:justify-end">
                  <Clock className="h-3 w-3" />
                  <span className="font-mono-tabular">
                    {countdown} {labels.leftSuffix}
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* MINIMAL ACTIVE MISSION CONTROL */
        <>
          {/* Hero Jewel Instrument Card */}
          <div
            className={`mission-hero-surface relative overflow-hidden ${
              compact ? 'rounded-[22px] p-5' : 'rounded-[28px] p-7 sm:p-9'
            }`}
          >
            <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3 text-[12px] font-medium text-[var(--hero-muted)]">
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      settledToday ? 'text-[var(--hero-ring-done)]' : 'text-[var(--hero-ring-active)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        settledToday ? 'bg-[var(--hero-ring-done)]' : 'bg-[var(--hero-ring-active)]'
                      }`}
                    />
                    <span>{settledToday ? labels.contextAllSettled : labels.contextFundedLabel}</span>
                  </span>

                  {streak > 0 && (
                    <span className="tabular-nums inline-flex items-center gap-1 text-[var(--hero-muted)]">
                      <Flame className="h-3.5 w-3.5 text-[var(--hero-ring-active)]" />
                      <span>
                        {streak} {labels.dayStreak}
                      </span>
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-baseline gap-2.5">
                  <span
                    className={`tabular-nums font-display font-semibold leading-none tracking-[-0.03em] text-[var(--hero-ink)] ${
                      compact ? 'text-[40px]' : 'text-[48px] sm:text-[56px]'
                    }`}
                  >
                    {formatInr(todayAmount)}
                  </span>
                  <span className="text-[13px] text-[var(--hero-muted)]">
                    {settledToday ? labels.unlockedPast : labels.todayWord}
                  </span>
                </div>

                <h2
                  className={`font-display mt-2.5 line-clamp-2 max-w-[30ch] font-semibold leading-[1.24] tracking-[-0.015em] text-[var(--hero-ink)] ${
                    compact ? 'text-[20px]' : 'text-[22px] sm:text-[26px]'
                  }`}
                >
                  {primaryGoal?.title ?? labels.noGoalsYet}
                </h2>

                <div className="mt-5">
                  <button
                    type="button"
                    disabled={!canSendProof}
                    onClick={() => {
                      onTriggerProof();
                      onAfterAction?.();
                    }}
                    className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--hero-cta-bg)] px-6 py-2.5 text-[13.5px] font-semibold text-[var(--hero-cta-ink)] transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 ${
                      compact ? 'w-full' : ''
                    }`}
                  >
                    <Camera className="h-4 w-4" />
                    <span>{labels.contextSubmitProof}</span>
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-center gap-4 self-center sm:gap-5 md:self-auto">
                {countdown && (
                  <CountdownDial
                    cutoffIso={effectiveCutoff}
                    nowMs={nowMs}
                    countdown={countdown}
                    settled={settledToday}
                    leftSuffix={labels.leftSuffix}
                    timeLabel={labels.timeLeftToProve}
                    size={compact ? 112 : 132}
                  />
                )}
                <Bahi
                  state={bahiState}
                  size={compact ? 58 : 76}
                  interactive
                  showAura
                  onDark
                />
              </div>
            </div>
          </div>

          {/* Calm 2-column open workspace grid below hero */}
          <div className={`grid gap-6 ${compact ? 'grid-cols-1' : 'grid-cols-1 2xl:grid-cols-12'}`}>
            {/* Checklist — open hairline list */}
            <section
              aria-label={labels.todaysChecklist}
              className={`rounded-[22px] bg-[var(--bg-surface)] p-6 ${
                compact ? '' : '2xl:col-span-7'
              }`}
              style={{ border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <h3 className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                  {labels.todaysChecklist}
                </h3>
                {totalCount > 0 && (
                  <span className="tabular-nums text-[14px] font-semibold text-[var(--ink-primary)]">
                    {doneCount}/{totalCount}
                  </span>
                )}
              </div>

              {checklist.length === 0 ? (
                <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                  {labels.noChecklistYet}
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {checklist.map((item) => (
                    <li key={item.id} className="flex items-start gap-3 py-3.5 last:pb-1">
                      {getChecklistIcon(item.status)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[14px] font-medium leading-snug text-[var(--ink-primary)]">
                            {item.title}
                          </span>
                          <span
                            className={`shrink-0 text-[11.5px] font-medium ${getChecklistStatusTone(
                              item.status
                            )}`}
                          >
                            {getChecklistStatusLabel(item.status, labels)}
                          </span>
                        </div>
                        {item.proofRequirement && (
                          <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                            {item.proofRequirement}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Unified Minimal Summary Tile: Practicality + 10-Day Stamp + Vault */}
            <div
              className={`flex flex-col justify-between rounded-[22px] bg-[var(--bg-surface)] p-6 ${
                compact ? '' : '2xl:col-span-5'
              }`}
              style={{ border: '1px solid var(--border-subtle)' }}
            >
              <div>
                {practicalityScore !== null && (
                  <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
                    <span className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                      {labels.practicalityScore}
                    </span>
                    <span
                      className={`tabular-nums font-display text-[28px] font-semibold leading-none ${
                        session.onboardingComplete
                          ? 'text-[var(--state-verified)]'
                          : 'text-[var(--state-danger)]'
                      }`}
                    >
                      {practicalityScore}%
                    </span>
                  </div>
                )}

                <div className={practicalityScore !== null ? 'pt-4' : ''}>
                  <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                    <span>{labels.sessionVault}</span>
                    <span className="tabular-nums">
                      {verifiedDayCount}/{totalDays}
                    </span>
                  </div>

                  {totalDays <= 30 ? (
                    <div className="mt-3 grid grid-cols-10 gap-1.5" aria-hidden="true">
                      {Array.from({ length: totalDays }).map((_, idx) => {
                        const isDone = idx < verifiedDayCount;
                        const isMiss = !isDone && idx < verifiedDayCount + forfeitedDayCount;
                        return (
                          <span
                            key={idx}
                            className={`h-2 rounded-full ${
                              isDone
                                ? 'bg-[var(--state-verified)]'
                                : isMiss
                                  ? 'bg-[var(--state-danger)]'
                                  : 'bg-[var(--bg-subtle)]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                    >
                      <div
                        className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--state-verified)]"
                        style={{ transform: `scaleX(${Math.min(1, verifiedDayCount / totalDays)})` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t border-dashed border-[var(--border-strong)] pt-4">
                <dl className="grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <dt className="text-[var(--ink-muted)]">{labels.unlocked}</dt>
                    <dd className="tabular-nums mt-0.5 text-[15px] font-semibold text-[var(--state-verified)]">
                      {formatInr(session.vaultUnlockedInr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">{labels.locked}</dt>
                    <dd className="tabular-nums mt-0.5 text-[15px] font-semibold text-[var(--ink-primary)]">
                      {formatInr(session.vaultLockedInr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">{labels.forfeited}</dt>
                    <dd
                      className={`tabular-nums mt-0.5 text-[15px] font-semibold ${
                        session.vaultForfeitedInr > 0
                          ? 'text-[var(--state-danger)]'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {formatInr(session.vaultForfeitedInr)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center gap-4 pt-1 text-[12.5px] font-medium">
                  <button
                    type="button"
                    onClick={(e) => {
                      onOpenNotes(e.currentTarget);
                      onAfterAction?.();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent-primary)]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{labels.notesBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      onOpenVault(e.currentTarget);
                      onAfterAction?.();
                    }}
                    aria-label={labels.vaultTitle}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent-primary)]"
                  >
                    <Vault className="h-3.5 w-3.5" />
                    <span>{labels.vaultBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Desktop CENTER Minimal Mission Control Board. */
export function ExecutionPane(props: ExecutionPaneSharedProps) {
  if (!props.session) return null;
  return (
    <aside className="quiet-scroll hidden min-w-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-7 py-8 xl:flex xl:flex-col 2xl:px-10">
      <MissionBoardContent {...props} />
    </aside>
  );
}

interface ExecutionDrawerProps extends ExecutionPaneSharedProps {
  open: boolean;
  onClose: () => void;
}

/** Responsive drawer exposing Mission Control Board on mobile and compact viewports. */
export function ExecutionDrawer({ open, onClose, ...shared }: ExecutionDrawerProps) {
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
        className="animate-drawer-in flex h-dvh w-[min(100vw,400px)] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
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

        <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <MissionBoardContent {...shared} compact onAfterAction={onClose} />
        </div>
      </aside>
    </div>
  );
}
