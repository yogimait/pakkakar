'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, X } from 'lucide-react';
import { formatDateIst, formatInr, formatProcrastinationType, formatTimeIst } from '@/lib/helpers';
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
    className: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
  },
  unlocked: {
    label: 'Unlocked',
    className: 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]',
  },
  partial_downscale: {
    label: 'Partial ₹10',
    className: 'bg-[var(--state-warn-bg)] text-[var(--state-warn)]',
  },
  forfeited: {
    label: 'Forfeited',
    className: 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]',
  },
  rolled_over: {
    label: 'Rolled over',
    className: 'bg-[var(--accent-soft)] text-[var(--accent-primary)]',
  },
};

const LEDGER_LABELS: Record<LedgerEntryDto['type'], string> = {
  deposit: 'Deposit locked',
  unlock: 'Daily unlock',
  downscale_unlock: 'Mini-goal unlock',
  rollover: 'Buffer rollover',
  forfeit: 'Missed day forfeit',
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

  useEffect(() => {
    if (!open) return;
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
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30">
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
        className="animate-drawer-in flex h-dvh w-full max-w-[440px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">
              Vault Ledger &amp; Goals
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Escrow invariant: locked + unlocked + forfeited = deposit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vault Ledger drawer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--state-danger)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading && !vault ? (
            <p className="text-[13px] text-[var(--ink-muted)]">Loading vault...</p>
          ) : (
            <>
              {/* Session summary */}
              {session && (
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                      {session.durationDays}-Day Plan ({formatInr(session.depositInr)})
                    </span>
                    <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-secondary)]">
                      {formatInr(session.dailyBudgetInr)}/day
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[var(--bg-canvas)] p-2">
                      <div className="text-[11px] text-[var(--ink-muted)]">Locked</div>
                      <div className="tabular-nums text-[14px] font-bold text-[var(--ink-primary)]">
                        {formatInr(session.vaultLockedInr)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--state-verified-bg)] p-2">
                      <div className="text-[11px] text-[var(--state-verified)]">Unlocked</div>
                      <div className="tabular-nums text-[14px] font-bold text-[var(--state-verified)]">
                        {formatInr(session.vaultUnlockedInr)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--state-danger-bg)] p-2">
                      <div className="text-[11px] text-[var(--state-danger)]">Forfeited</div>
                      <div className="tabular-nums text-[14px] font-bold text-[var(--state-danger)]">
                        {formatInr(session.vaultForfeitedInr)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-[12px] text-[var(--ink-secondary)]">
                    <span>Style: {formatProcrastinationType(session.procrastinationType)}</span>
                    <span className="tabular-nums">Misses: {session.consecutiveMisses}</span>
                  </div>
                </section>
              )}

              {/* Goals */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">
                    Goals ({goals.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowGoalForm((prev) => !prev)}
                    className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add goal</span>
                  </button>
                </div>

                {showGoalForm && (
                  <form
                    onSubmit={handleCreateGoal}
                    className="mb-3 space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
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
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[13px] text-[var(--ink-primary)]"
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
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[12.5px] text-[var(--ink-primary)]"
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
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12.5px] text-[var(--ink-primary)]"
                        />
                      </div>
                    </div>
                    {goalFormError && (
                      <p className="text-[12px] text-[var(--state-danger)]">{goalFormError}</p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowGoalForm(false)}
                        className="rounded-lg px-2.5 py-1 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingGoal}
                        className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
                      >
                        {savingGoal ? 'Saving...' : 'Save goal'}
                      </button>
                    </div>
                  </form>
                )}

                {goals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-[12.5px] text-[var(--ink-muted)]">
                    No goals yet. Set one in chat or tap Add goal above.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {goals.map((goal) => (
                      <li
                        key={goal.id}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                            {goal.title}
                          </span>
                          <span className="tabular-nums shrink-0 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--accent-primary)]">
                            {formatInr(goal.dailyStakeInr)}/day
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11.5px] text-[var(--ink-muted)]">
                          <span className="capitalize">{goal.category}</span>
                          <span className="capitalize">{goal.status}</span>
                          {goal.proofRule && <span className="truncate">{goal.proofRule}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Daily Envelopes */}
              <section>
                <h3 className="mb-2 text-[13px] font-semibold text-[var(--ink-primary)]">
                  Daily Envelopes ({envelopes.length})
                </h3>
                {envelopes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-[12.5px] text-[var(--ink-muted)]">
                    Daily envelopes appear once a goal is active.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {envelopes.map((env) => {
                      const badge = ENVELOPE_BADGE[env.status];
                      const goalLabel = goalTitleById.get(env.goalId) ?? 'Daily slice';
                      return (
                        <li
                          key={env.id}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-primary)]">
                                <span className="tabular-nums">{env.dateIst}</span>
                                {env.kind === 'buffer' && (
                                  <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent-primary)]">
                                    Buffer
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11.5px] text-[var(--ink-muted)]">
                                {env.miniGoal ? `Mini: ${env.miniGoal}` : goalLabel}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="tabular-nums text-[13px] font-semibold text-[var(--ink-primary)]">
                                {formatInr(env.amountInr)}
                              </span>
                              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>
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

              {/* Hash-chained Ledger */}
              <section>
                <div className="mb-2 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[var(--state-verified)]" />
                  <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">
                    Hash-Chained Ledger ({ledger.length})
                  </h3>
                </div>
                {ledger.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-[12.5px] text-[var(--ink-muted)]">
                    No ledger transitions recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {ledger.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-primary)]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                            {LEDGER_LABELS[entry.type]}
                          </span>
                          <span className="tabular-nums text-[13px] font-bold text-[var(--ink-primary)]">
                            {formatInr(entry.amountInr)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                          <span className="tabular-nums">
                            L {formatInr(entry.lockedAfterInr)} / U {formatInr(entry.unlockedAfterInr)} / F {formatInr(entry.forfeitedAfterInr)}
                          </span>
                          <span>
                            {formatDateIst(entry.createdAt)} {formatTimeIst(entry.createdAt)}
                          </span>
                        </div>
                        <div className="font-mono-tabular mt-1 truncate text-[10.5px] text-[var(--ink-muted)]">
                          #{entry.entryHash.slice(0, 12)} ← {entry.prevHash.slice(0, 8)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
