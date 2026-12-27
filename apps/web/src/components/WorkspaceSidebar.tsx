'use client';

import { useEffect, useRef } from 'react';
import { Clock, Plus, X } from 'lucide-react';
import { type BahiState } from '@/components/Bahi';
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

function getStatusDotClass(state: BahiState): string {
  switch (state) {
    case 'celebrating':
      return 'bg-[var(--state-verified)]';
    case 'listening':
    case 'thinking':
    case 'waking':
      return 'bg-[var(--accent-primary)] animate-pulse-soft';
    case 'concerned':
      return 'bg-[var(--state-warn)]';
    case 'rejected':
    case 'sleepy':
      return 'bg-[var(--state-danger)]';
    default:
      return 'bg-[var(--state-verified)]/75';
  }
}

function WorkspaceSidebarContent({
  bahiState,
  statusLine,
  labels,
  wallet,
  workspaces,
  activeWorkspaceId,
  creatingWorkspace,
  switchingWorkspaceId,
  nowMs,
  onSelectWorkspace,
  onCreateWorkspace,
  onAfterSelect,
}: WorkspaceSidebarSharedProps & { onAfterSelect?: () => void }) {
  const totalAllocated = Math.max(1, wallet.allocatedInr);
  const unlockedPct = Math.min(1, wallet.unlockedInr / totalAllocated);
  const forfeitedPct = Math.min(1 - unlockedPct, wallet.forfeitedInr / totalAllocated);

  return (
    <div className="flex h-full flex-col">
      {/* Minimal New Goal CTA */}
      <div className="shrink-0 px-3 pt-4 pb-3">
        <button
          type="button"
          disabled={creatingWorkspace}
          onClick={() => {
            onCreateWorkspace();
            onAfterSelect?.();
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>{labels.newGoalSession}</span>
        </button>
      </div>

      {/* Pure minimal workspace list */}
      <section
        aria-label={labels.goalSessions}
        className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-3"
      >
        <div className="flex items-center justify-between px-2.5 pb-1.5">
          <h2 className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
            {labels.goalSessions}
          </h2>
          <span className="tabular-nums text-[11px] text-[var(--ink-muted)]">
            {workspaces.length}
          </span>
        </div>

        <ul className="space-y-0.5">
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
                  className={`relative min-h-[44px] w-full rounded-xl px-3 py-2.5 text-left transition-colors disabled:opacity-65 ${
                    isActive
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-3 bottom-3 w-[2.5px] rounded-r-full bg-[var(--accent-primary)]"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`line-clamp-2 text-[13px] leading-snug ${
                        isActive ? 'font-semibold text-[var(--ink-primary)]' : 'font-medium'
                      }`}
                    >
                      {displayTitle}
                    </span>
                    <span className="tabular-nums shrink-0 text-[11.5px] text-[var(--ink-muted)]">
                      {formatInr(ws.allocatedInr)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                    {ws.onboardingComplete ? (
                      <span className="tabular-nums">
                        {ws.todayChecklistDone}/{ws.todayChecklistTotal}
                      </span>
                    ) : (
                      <span className="text-[var(--state-warn)]">{labels.onboardingStatus}</span>
                    )}

                    {countdown && (
                      <span className="font-mono-tabular flex items-center gap-1 text-[10.5px]">
                        <Clock className="h-2.5 w-2.5 shrink-0" />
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

      {/* Whisper live status line + quiet Global Wallet dock */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${getStatusDotClass(bahiState)}`}
          />
          <p aria-live="polite" className="truncate">
            {statusLine}
          </p>
        </div>

        <section aria-label={labels.globalWallet}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[11px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
              {labels.globalWallet}
            </h2>
            <span className="tabular-nums font-display text-[17px] font-semibold text-[var(--ink-primary)]">
              {formatInr(wallet.allocatedInr)}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="relative mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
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

          <dl className="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.unlocked}</dt>
              <dd className="tabular-nums mt-0.5 text-[12px] font-semibold text-[var(--state-verified)]">
                {formatInr(wallet.unlockedInr)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.lockedAtRisk}</dt>
              <dd className="tabular-nums mt-0.5 text-[12px] font-semibold text-[var(--ink-primary)]">
                {formatInr(wallet.lockedInr)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--ink-muted)]">{labels.forfeited}</dt>
              <dd
                className={`tabular-nums mt-0.5 text-[12px] font-semibold ${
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
      </div>
    </div>
  );
}

/** Desktop left minimal portfolio rail. */
export function WorkspaceSidebar(props: WorkspaceSidebarSharedProps) {
  return (
    <aside className="hidden lg:flex lg:w-[232px] xl:w-[238px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-rail)]">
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
    <div className="fixed inset-0 z-40 flex justify-start bg-[var(--backdrop)] backdrop-blur-[2px] lg:hidden">
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={shared.labels.goalSessions}
        className="animate-drawer-in-left flex h-dvh w-full max-w-[320px] flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-rail)] shadow-[var(--shadow-overlay)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {shared.labels.goalSessions}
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
