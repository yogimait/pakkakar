'use client';

import { BookOpen, Camera, FileText, Vault } from 'lucide-react';
import { formatInr, type FundedGoalOption } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { GoalDto, SessionDto } from '@/lib/types';

interface ContextRailProps {
  session: SessionDto | null;
  activeGoals: GoalDto[];
  fundedGoals: FundedGoalOption[];
  labels: UiLabels;
  onTriggerProof: () => void;
  onTriggerStartChat: () => void;
  onOpenVault: (trigger: HTMLButtonElement) => void;
  onOpenNotes: (trigger: HTMLButtonElement) => void;
}

export function ContextRail({
  session,
  activeGoals,
  fundedGoals,
  labels,
  onTriggerProof,
  onTriggerStartChat,
  onOpenVault,
  onOpenNotes,
}: ContextRailProps) {
  if (!session) return null;

  const primaryFunded = fundedGoals[0] ?? null;
  const primaryGoal = primaryFunded?.goal ?? activeGoals[0] ?? null;
  const streak = session.currentStreak ?? 0;

  return (
    <aside className="hidden xl:flex xl:w-[236px] xl:shrink-0 xl:flex-col xl:gap-3 xl:overflow-y-auto xl:pt-4 xl:pb-4">
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
            {labels.contextTodayTitle}
          </h2>
          <button
            type="button"
            onClick={(e) => onOpenVault(e.currentTarget)}
            aria-label={labels.vaultTitle}
            className="flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)]"
          >
            <Vault className="h-3.5 w-3.5" />
            <span>{labels.vaultBtn}</span>
          </button>
        </div>

        <div className="mt-3 border-y border-[var(--border-hairline)] py-3">
          {primaryGoal ? (
            <>
              <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--ink-primary)]">
                {primaryGoal.title}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[var(--ink-muted)]">{labels.contextFundedLabel}</span>
                {primaryFunded ? (
                  <span className="tabular-nums rounded border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent-primary)]">
                    {formatInr(primaryFunded.envelope.amountInr)}
                  </span>
                ) : (
                  <span className="text-[var(--ink-muted)]">{labels.noStakeToday}</span>
                )}
              </div>
            </>
          ) : (
            <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
              {labels.noGoalsYet}
            </p>
          )}
        </div>

        <div className="mt-3">
          <p className="mb-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            {labels.contextNextAction}
          </p>
          {primaryFunded ? (
            <button
              type="button"
              onClick={onTriggerProof}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
            >
              <Camera className="h-4 w-4" />
              <span>{labels.contextSubmitProof}</span>
            </button>
          ) : activeGoals.length > 0 ? (
            <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--state-verified)]/30 bg-[var(--state-verified-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--state-verified)]">
              <FileText className="h-4 w-4 shrink-0" />
              <span>{labels.contextAllSettled}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onTriggerStartChat}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
            >
              <span>{labels.contextStartChat}</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-2.5">
          {streak > 0 && (
            <p className="tabular-nums text-[12.5px] font-medium text-[var(--state-warn)]">
              {streak} {labels.dayStreak}
            </p>
          )}
          <button
            type="button"
            onClick={(e) => onOpenNotes(e.currentTarget)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{labels.progressTitle}</span>
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
