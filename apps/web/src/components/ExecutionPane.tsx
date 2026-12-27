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
  Sparkles,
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
      return <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--state-verified)]" />;
    case 'verifying':
      return <Loader2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--accent-primary)]" />;
    case 'held':
      return <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--state-warn)]" />;
    case 'forfeited':
      return <XCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--state-danger)]" />;
    default:
      return <Circle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--ink-muted)]/55" />;
  }
}

function getChecklistBadgeTone(status: ChecklistStatus): string {
  switch (status) {
    case 'verified':
      return 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]';
    case 'verifying':
      return 'bg-[var(--accent-soft)] text-[var(--accent-primary)]';
    case 'held':
      return 'bg-[var(--state-warn-bg)] text-[var(--state-warn)]';
    case 'forfeited':
      return 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]';
    default:
      return 'bg-[var(--bg-canvas)] text-[var(--ink-muted)]';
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
}: {
  cutoffIso: string | null | undefined;
  nowMs: number;
  countdown: string;
  settled: boolean;
  leftSuffix: string;
  timeLabel: string;
}) {
  const remainingMs = cutoffIso ? Math.max(0, new Date(cutoffIso).getTime() - nowMs) : 0;
  const fullDayMs = 24 * 3600_000;
  const ratio = settled ? 1 : Math.max(0.04, Math.min(1, remainingMs / fullDayMs));
  const urgent = !settled && remainingMs > 0 && remainingMs < 2 * 3600_000;

  const size = 148;
  const stroke = 7;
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
      className="relative flex h-[148px] w-[148px] shrink-0 items-center justify-center"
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
        <Clock className="mb-1 h-3.5 w-3.5 text-[var(--hero-muted)]" />
        <span className="font-mono-tabular text-[19px] font-semibold tracking-tight leading-none text-[var(--hero-ink)]">
          {countdown}
        </span>
        <span className="mt-1 text-[10.5px] font-medium tracking-wider text-[var(--hero-muted)] uppercase">
          {leftSuffix}
        </span>
      </div>
    </div>
  );
}

function PracticalityGauge({
  score,
  accepted,
  label,
}: {
  score: number;
  accepted: boolean;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = 52;
  const cx = 68;
  const cy = 62;
  const semiCirc = Math.PI * r;
  const dashOffset = semiCirc * (1 - clamped / 100);
  const strokeColor = accepted ? 'var(--state-verified)' : 'var(--state-danger)';

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[78px] w-[136px]">
        <svg viewBox="0 0 136 74" className="h-full w-full" aria-hidden="true">
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={semiCirc}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clamped}
          className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none"
        >
          <span
            className={`tabular-nums font-display text-[32px] font-semibold tracking-[-0.02em] ${
              accepted ? 'text-[var(--state-verified)]' : 'text-[var(--state-danger)]'
            }`}
          >
            {clamped}%
          </span>
        </div>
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
  const checklistPct = totalCount > 0 ? Math.min(1, doneCount / totalCount) : 0;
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

  const quickPrompts = session.onboardingComplete
    ? [
        labels.askBahiPromptStart,
        ...(primaryFunded ? [labels.askBahiPromptShrink, labels.askBahiPromptProof] : []),
      ]
    : [labels.exampleRead, labels.exampleClean, labels.askBahiPromptStart];

  const todayAmount = primaryFunded
    ? primaryFunded.envelope.amountInr
    : settledToday
      ? session.dailyBudgetInr
      : session.dailyBudgetInr;

  const heroGridCols = compact
    ? 'grid-cols-1 gap-4'
    : 'grid-cols-1 gap-4 2xl:grid-cols-12';

  return (
    <div className={compact ? 'space-y-4' : 'mx-auto w-full max-w-[920px] space-y-4'}>
      {/* ONBOARDING RITUAL STAGE — bold editorial invitation, not a blank chat box */}
      {!session.onboardingComplete ? (
        <>
          <div className="mission-hero-surface relative overflow-hidden rounded-[24px] p-6 sm:p-8">
            <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-[44ch] space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3 py-1 text-[11px] font-semibold tracking-wider text-[var(--hero-ring-active)] uppercase">
                  <Sparkles className="h-3 w-3" />
                  <span>{labels.onboardingStatus}</span>
                </span>
                <h2 className="font-display text-[28px] font-semibold leading-[1.14] tracking-[-0.02em] text-[var(--hero-ink)] sm:text-[34px]">
                  {labels.emptyHeading}
                </h2>
                <p className="text-[14.5px] leading-relaxed text-[var(--hero-muted)]">
                  {labels.emptyBody}
                </p>

                {onFillPrompt && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {[labels.exampleRead, labels.exampleClean].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          onFillPrompt(prompt);
                          onAfterAction?.();
                        }}
                        className="group inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--hero-cta-bg)] px-4 py-2 text-[13.5px] font-semibold text-[var(--hero-cta-ink)] shadow-sm transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <span>{prompt}</span>
                        <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-center gap-2">
                <div className="flex h-[112px] w-[112px] items-center justify-center rounded-3xl border border-[var(--hero-border)] bg-[var(--hero-surface)]">
                  <Bahi state={bahiState === 'idle' ? 'greeting' : bahiState} size={82} interactive showAura />
                </div>
              </div>
            </div>
          </div>

          {/* 3-Step Protocol Preview Bento Row */}
          <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
            {[
              { num: '01', title: labels.practicalityScore, value: `${session.durationDays} ${labels.dayPlanSuffix}` },
              { num: '02', title: labels.simulatedVault, value: formatInr(session.depositInr) },
              { num: '03', title: labels.contextSubmitProof, value: `${formatInr(session.dailyBudgetInr)}${labels.perDay}` },
            ].map((step) => (
              <div
                key={step.num}
                className="bento-tile flex flex-col justify-between rounded-[20px] p-4"
              >
                <span className="font-mono-tabular text-[11px] font-semibold text-[var(--accent-primary)]">
                  {step.num}
                </span>
                <div className="mt-3">
                  <div className="font-display text-[20px] font-semibold text-[var(--ink-primary)] tabular-nums">
                    {step.value}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">{step.title}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Practicality + Empty Checklist & Disabled Proof Controls (preserves E2E & onboarding visibility) */}
          <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'}`}>
            <section
              aria-label={labels.todaysChecklist}
              className={`bento-tile flex flex-col justify-between rounded-[22px] p-5 ${
                compact ? '' : 'md:col-span-7'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    {labels.todaysChecklist}
                  </h3>
                  <span className="tabular-nums text-[12px] font-medium text-[var(--ink-muted)]">
                    0/0
                  </span>
                </div>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                  {labels.noChecklistYet}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <span className="text-[12px] text-[var(--ink-muted)]">
                  {proofBlockedHint ?? labels.setGoalFirstHint}
                </span>
                <button
                  type="button"
                  disabled={!canSendProof}
                  onClick={() => {
                    onTriggerProof();
                    onAfterAction?.();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-muted)]"
                >
                  <Camera className="h-4 w-4" />
                  <span>{labels.contextSubmitProof}</span>
                </button>
              </div>
            </section>

            <div
              className={`bento-tile flex flex-col items-center justify-center rounded-[22px] p-5 text-center ${
                compact ? '' : 'md:col-span-5'
              }`}
            >
              <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {labels.practicalityScore}
              </span>
              <div className="mt-3">
                {practicalityScore !== null ? (
                  <PracticalityGauge
                    score={practicalityScore}
                    accepted={false}
                    label={labels.practicalityScore}
                  />
                ) : (
                  <div className="font-display text-[36px] font-semibold leading-none text-[var(--ink-muted)]/45 tabular-nums">
                    —
                  </div>
                )}
              </div>
              <div className="mt-2 flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5" />
                {countdown && (
                  <span className="font-mono-tabular">
                    {countdown} {labels.leftSuffix}
                  </span>
                )}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* ACTIVE MISSION CONTROL — Jaw-dropping Dark Jewel Hero Tile + Bento Grid */}
          <div className="mission-hero-surface relative overflow-hidden rounded-[26px] p-6 sm:p-7">
            <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              {/* Left: Goal + Hero Rupee Stake + Primary Proof CTA */}
              <div className="min-w-0 flex-1 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3 py-1 text-[11.5px] font-semibold ${
                      settledToday
                        ? 'text-[var(--hero-ring-done)]'
                        : 'text-[var(--hero-ring-active)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        settledToday
                          ? 'bg-[var(--hero-ring-done)]'
                          : 'bg-[var(--hero-ring-active)] animate-pulse-soft'
                      }`}
                    />
                    <span>
                      {settledToday
                        ? labels.contextAllSettled
                        : primaryFunded
                          ? `${labels.contextFundedLabel} · ${formatInr(primaryFunded.envelope.amountInr)}`
                          : labels.noStakeToday}
                    </span>
                  </span>

                  {streak > 0 && (
                    <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--hero-ink)]">
                      <Flame className="h-3.5 w-3.5 text-[var(--hero-ring-active)]" />
                      <span>
                        {streak} {labels.dayStreak}
                      </span>
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="tabular-nums font-display text-[44px] font-semibold leading-none tracking-[-0.03em] text-[var(--hero-ink)] sm:text-[52px]">
                      {formatInr(todayAmount)}
                    </span>
                    <span className="text-[13px] font-medium text-[var(--hero-muted)]">
                      {settledToday ? labels.unlockedPast : labels.todayWord}
                    </span>
                  </div>
                  <h2 className="font-display mt-2.5 line-clamp-2 text-[22px] font-semibold leading-[1.22] tracking-[-0.015em] text-[var(--hero-ink)] sm:text-[26px]">
                    {primaryGoal?.title ?? labels.noGoalsYet}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!canSendProof}
                    onClick={() => {
                      onTriggerProof();
                      onAfterAction?.();
                    }}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[var(--hero-cta-bg)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--hero-cta-ink)] shadow-sm transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{labels.contextSubmitProof}</span>
                  </button>

                  {onFillPrompt && !settledToday && (
                    <button
                      type="button"
                      onClick={() => {
                        onFillPrompt(labels.askBahiPromptStart);
                        onAfterAction?.();
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[var(--hero-border)] bg-[var(--hero-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--hero-ink)] transition-colors hover:bg-white/15"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--hero-ring-active)]" />
                      <span>{labels.askBahiBtn}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Sculpted Radial Countdown Dial + Reactive Bhai */}
              <div className="flex shrink-0 items-center justify-center gap-4 self-center md:self-auto">
                {countdown && (
                  <CountdownDial
                    cutoffIso={effectiveCutoff}
                    nowMs={nowMs}
                    countdown={countdown}
                    settled={settledToday}
                    leftSuffix={labels.leftSuffix}
                    timeLabel={labels.timeLeftToProve}
                  />
                )}
                {!compact && (
                  <div className="hidden flex-col items-center sm:flex">
                    <Bahi state={bahiState} size={60} interactive showAura />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bento Row 2: Execution Checklist + Precision Gauge & Passbook Ticket */}
          <div className={`grid ${heroGridCols}`}>
            {/* Today's Execution Checklist Card */}
            <section
              aria-label={labels.todaysChecklist}
              className={`bento-tile rounded-[22px] p-5 ${compact ? '' : '2xl:col-span-7'}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  {labels.todaysChecklist}
                </h3>
                {totalCount > 0 && (
                  <span className="tabular-nums font-display text-[22px] font-semibold leading-none text-[var(--ink-primary)]">
                    {doneCount}
                    <span className="text-[15px] font-normal text-[var(--ink-muted)]">
                      /{totalCount}
                    </span>
                  </span>
                )}
              </div>

              {totalCount > 0 && (
                <div
                  aria-hidden="true"
                  className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-[var(--state-verified)] transition-transform duration-300"
                    style={{ transform: `scaleX(${checklistPct})` }}
                  />
                </div>
              )}

              {checklist.length === 0 ? (
                <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                  {labels.noChecklistYet}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {checklist.map((item) => (
                    <li key={item.id} className="flex items-start gap-3 py-3.5 first:pt-2 last:pb-1">
                      {getChecklistIcon(item.status)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2.5">
                          <span className="text-[14px] font-semibold leading-snug text-[var(--ink-primary)]">
                            {item.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getChecklistBadgeTone(
                              item.status
                            )}`}
                          >
                            {getChecklistStatusLabel(item.status, labels)}
                          </span>
                        </div>
                        {item.proofRequirement && (
                          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                            {item.proofRequirement}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Right Bento Stack: Practicality Arc + 10-Day Digital Passbook Ticket */}
            <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 2xl:col-span-5 2xl:grid-cols-1'}`}>
              {/* Practicality Precision Arc Tile */}
              {practicalityScore !== null && (
                <div className="bento-tile flex flex-col justify-between rounded-[22px] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                      {labels.practicalityScore}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        session.onboardingComplete
                          ? 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]'
                          : 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
                      }`}
                    >
                      {session.onboardingComplete ? labels.statusPassed : labels.statusFailed}
                    </span>
                  </div>
                  <div className="mt-2">
                    <PracticalityGauge
                      score={practicalityScore}
                      accepted={session.onboardingComplete}
                      label={labels.practicalityScore}
                    />
                  </div>
                  {session.planSummary && (
                    <p className="mt-2 line-clamp-2 text-center text-[12px] leading-relaxed text-[var(--ink-muted)]">
                      {session.planSummary}
                    </p>
                  )}
                </div>
              )}

              {/* 10-Day Digital Passbook Ticket */}
              <div className="bento-tile flex flex-col justify-between rounded-[22px] p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                      {labels.sessionVault}
                    </span>
                    <span className="tabular-nums text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                      {verifiedDayCount}/{totalDays}
                    </span>
                  </div>

                  {/* 10-day visual stamp strip */}
                  <div
                    className="mt-3 grid grid-cols-10 gap-1"
                    aria-hidden="true"
                  >
                    {Array.from({ length: totalDays }).map((_, idx) => {
                      const isDone = idx < verifiedDayCount;
                      const isMiss = !isDone && idx < verifiedDayCount + forfeitedDayCount;
                      return (
                        <span
                          key={idx}
                          className={`h-2.5 rounded-full transition-colors ${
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
                </div>

                {/* Perforated dashed passbook divider */}
                <div className="my-3.5 border-t border-dashed border-[var(--border-strong)]" />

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

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      onOpenNotes(e.currentTarget);
                      onAfterAction?.();
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] px-2.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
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
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] px-2.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <Vault className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span className="truncate">{labels.vaultBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bento Row 3: Quick Coach Triggers Strip */}
          {onFillPrompt && quickPrompts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    onFillPrompt(prompt);
                    onAfterAction?.();
                  }}
                  className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-medium text-[var(--ink-secondary)] shadow-[var(--shadow-pill)] transition-all hover:border-[var(--accent-primary)]/40 hover:text-[var(--accent-primary)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>{prompt}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-55 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Desktop CENTER Bento Mission Control Board (replaces chat-first layout). */
export function ExecutionPane(props: ExecutionPaneSharedProps) {
  if (!props.session) return null;
  return (
    <aside className="quiet-scroll hidden min-w-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-5 py-6 xl:flex xl:flex-col 2xl:px-8">
      <MissionBoardContent {...props} />
    </aside>
  );
}

interface ExecutionDrawerProps extends ExecutionPaneSharedProps {
  open: boolean;
  onClose: () => void;
}

/** Responsive drawer exposing the Bento Mission Control Board on mobile and compact viewports. */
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
        className="animate-drawer-in flex h-dvh w-full max-w-[400px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)]"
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

        <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto p-4">
          <MissionBoardContent {...shared} compact onAfterAction={onClose} />
        </div>
      </aside>
    </div>
  );
}
