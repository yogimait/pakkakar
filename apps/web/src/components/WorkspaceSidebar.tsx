'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock, Plus, Sparkles, X } from 'lucide-react';
import { Bahi, type BahiState } from '@/components/Bahi';
import { formatCountdown, formatInr, trapDialogTabFocus } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { ThemeMood } from '@/lib/themes';
import type { WalletDto, WorkspaceSummary } from '@/lib/types';

interface WorkspaceSidebarSharedProps {
  bahiState: BahiState;
  statusLine: string;
  hasActiveGoal: boolean;
  hasFundedGoal: boolean;
  mood: ThemeMood;
  labels: UiLabels;
  wallet: WalletDto;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  creatingWorkspace: boolean;
  switchingWorkspaceId: string | null;
  nowMs: number;
  onFillPrompt: (text: string) => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
}

function WorkspaceSidebarContent({
  bahiState,
  statusLine,
  hasActiveGoal,
  hasFundedGoal,
  mood,
  labels,
  wallet,
  workspaces,
  activeWorkspaceId,
  creatingWorkspace,
  switchingWorkspaceId,
  nowMs,
  onFillPrompt,
  onSelectWorkspace,
  onCreateWorkspace,
  onAfterSelect,
}: WorkspaceSidebarSharedProps & { onAfterSelect?: () => void }) {
  const [askOpen, setAskOpen] = useState(false);

  const prompts = hasActiveGoal
    ? [
        labels.askBahiPromptStart,
        ...(hasFundedGoal ? [labels.askBahiPromptShrink, labels.askBahiPromptProof] : []),
      ]
    : [labels.askBahiPromptGoal, labels.exampleRead, labels.exampleClean];

  return (
    <div className="space-y-3">
      {/* Compact interactive Bhai companion + Ask Bhai */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAskOpen((prev) => !prev)}
            aria-expanded={askOpen}
            aria-label={labels.askBahiBtn}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-canvas)] transition-transform duration-150 hover:-rotate-[3deg] focus-visible:-rotate-[3deg]"
          >
            <Bahi state={bahiState} size={46} />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[16px] font-semibold leading-tight text-[var(--ink-primary)]">
              {labels.bahiName}
            </h2>
            <p
              aria-live="polite"
              className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[var(--ink-secondary)]"
            >
              {statusLine}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAskOpen((prev) => !prev)}
          aria-expanded={askOpen}
          className="mt-2.5 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{labels.askBahiBtn}</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform duration-150 ${
              askOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {askOpen && (
          <div className="mt-2 space-y-1.5 border-t border-[var(--border-hairline)] pt-2">
            {prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  onFillPrompt(prompt);
                  setAskOpen(false);
                  onAfterSelect?.();
                }}
                className="flex min-h-[44px] w-full items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-left text-[12.5px] leading-snug text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {mood !== 'focus' && !askOpen && (
          <p className="mt-2.5 border-t border-[var(--border-hairline)] pt-2 text-[11.5px] leading-relaxed text-[var(--ink-muted)]">
            {labels.bahiNudge}
          </p>
        )}
      </div>

      {/* Global Wallet across all isolated workspaces */}
      <section
        aria-label={labels.globalWallet}
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
          <h2 className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
            {labels.globalWallet}
          </h2>
          <span className="tabular-nums text-[12px] font-semibold text-[var(--accent-primary)]">
            {formatInr(wallet.allocatedInr)}
          </span>
        </div>

        <dl className="mt-2.5 grid grid-cols-2 gap-2.5 text-[12px]">
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">{labels.totalAllocated}</dt>
            <dd className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatInr(wallet.allocatedInr)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">{labels.unlocked}</dt>
            <dd className="tabular-nums font-semibold text-[var(--state-verified)]">
              {formatInr(wallet.unlockedInr)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">{labels.lockedAtRisk}</dt>
            <dd className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatInr(wallet.lockedInr)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">{labels.forfeited}</dt>
            <dd
              className={`tabular-nums font-semibold ${
                wallet.forfeitedInr > 0
                  ? 'text-[var(--state-danger)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {formatInr(wallet.forfeitedInr)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Workspaces List & New Goal Session CTA */}
      <section aria-label={labels.goalSessions} className="space-y-2">
        <button
          type="button"
          disabled={creatingWorkspace}
          onClick={() => {
            onCreateWorkspace();
            onAfterSelect?.();
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>{labels.newGoalSession}</span>
        </button>

        <div className="flex items-center justify-between px-1 pt-1">
          <h2 className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
            {labels.goalSessions}
          </h2>
          <span className="tabular-nums text-[12px] text-[var(--ink-muted)]">
            {workspaces.length}
          </span>
        </div>

        <ul className="space-y-1.5">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            const isSwitching = ws.id === switchingWorkspaceId;
            const countdown = formatCountdown(ws.nextCutoffAt, nowMs);
            const displayTitle = ws.title.trim() || labels.newGoalSession;

            return (
              <li key={ws.id}>
                <button
                  type="button"
                  disabled={Boolean(switchingWorkspaceId)}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => {
                    onSelectWorkspace(ws.id);
                    onAfterSelect?.();
                  }}
                  className={`min-h-[44px] w-full rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-65 ${
                    isActive
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/70 shadow-xs'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--ink-primary)]">
                      {displayTitle}
                    </span>
                    <span className="tabular-nums shrink-0 text-[11.5px] font-semibold text-[var(--accent-primary)]">
                      {formatInr(ws.allocatedInr)}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11.5px]">
                    {ws.onboardingComplete ? (
                      <span className="tabular-nums rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-medium text-[var(--ink-secondary)]">
                        {ws.todayChecklistDone}/{ws.todayChecklistTotal}
                      </span>
                    ) : (
                      <span className="rounded border border-[var(--state-warn)]/30 bg-[var(--state-warn-bg)] px-1.5 py-0.5 font-medium text-[var(--state-warn)]">
                        {labels.onboardingStatus}
                      </span>
                    )}

                    {countdown && (
                      <span className="font-mono-tabular flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{isSwitching ? labels.loadingVault : countdown}</span>
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** Desktop left pane housing Bhai, Global Wallet, and isolated goal workspaces. */
export function WorkspaceSidebar(props: WorkspaceSidebarSharedProps) {
  return (
    <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:pt-4 lg:pb-4">
      <WorkspaceSidebarContent {...props} />
    </aside>
  );
}

interface WorkspaceDrawerProps extends WorkspaceSidebarSharedProps {
  open: boolean;
  onClose: () => void;
}

/** Mobile accessible drawer exposing Global Wallet and workspace switching. */
export function WorkspaceDrawer({
  open,
  onClose,
  ...shared
}: WorkspaceDrawerProps) {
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
    <div className="fixed inset-0 z-40 flex justify-start bg-[var(--backdrop)] lg:hidden">
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={shared.labels.goalSessions}
        className="flex h-dvh w-full max-w-[340px] flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {shared.labels.goalSessions}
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
          <WorkspaceSidebarContent {...shared} onAfterSelect={onClose} />
        </div>
      </aside>
      <button
        type="button"
        tabIndex={-1}
        aria-label={shared.labels.cancel}
        onClick={onClose}
        className="flex-1 cursor-default"
      />
    </div>
  );
}
