'use client';

import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Globe,
  Sparkles,
  Vault,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@/lib/languages';
import { formatInr } from '@/lib/helpers';
import type { DemoPresetInfo, LanguageCode, PresetKey, SessionDto } from '@/lib/types';

interface VaultHeaderProps {
  session: SessionDto | null;
  bootLoading: boolean;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  translating: boolean;
  onOpenVault: (trigger: HTMLButtonElement) => void;
  onOpenProgress: (trigger: HTMLButtonElement) => void;
  demoOpen: boolean;
  onToggleDemo: () => void;
  presets: DemoPresetInfo[];
  loadingPresetKey: PresetKey | null;
  activePresetKey: PresetKey | null;
  onSelectPreset: (key: PresetKey) => void;
  presetsError: string | null;
}

const PRESET_SUBTITLES: Record<PresetKey, string> = {
  pdf_first_step: 'Start a PDF · audio + 3 steps',
  genuine_excuse_downscale: 'Shrink today’s goal · accept a smaller task',
  valid_handwritten_unlock: 'Verify notebook notes · ₹20 unlocked',
  fake_recycled_rejected: 'Catch a reused photo · proof rejected',
};

export function VaultHeader({
  session,
  bootLoading,
  language,
  onChangeLanguage,
  translating,
  onOpenVault,
  onOpenProgress,
  demoOpen,
  onToggleDemo,
  presets,
  loadingPresetKey,
  activePresetKey,
  onSelectPreset,
  presetsError,
}: VaultHeaderProps) {
  const ready = !bootLoading && session !== null;
  const locked = session?.vaultLockedInr ?? 0;
  const unlocked = session?.vaultUnlockedInr ?? 0;
  const forfeited = session?.vaultForfeitedInr ?? 0;
  const streak = session?.currentStreak ?? 0;
  const deposit = Math.max(1, session?.depositInr ?? locked + unlocked + forfeited);
  const unlockedRatio = ready ? Math.min(1, unlocked / deposit) : 0;
  const forfeitedRatio = ready ? Math.min(1 - unlockedRatio, forfeited / deposit) : 0;

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      {/* Row 1: Wordmark + language on mobile row 1; Vault/Notes/Demo tidy on row 2 on <640px, single row on >=640px */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 py-2.5 md:px-6">
        <div className="flex items-baseline gap-2">
          <h1 className="font-display text-[22px] font-semibold leading-none tracking-tight text-[var(--accent-primary)]">
            PakkaKar
          </h1>
          {translating && (
            <span className="text-[12px] font-medium text-[var(--accent-primary)]">
              Translating…
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:order-2">
          <label className="relative flex items-center">
            <Globe className="pointer-events-none absolute left-2.5 h-4 w-4 text-[var(--ink-secondary)]" />
            <select
              aria-label="Preferred language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="min-h-[44px] max-w-[126px] cursor-pointer appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-8 pr-7 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)]"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.code === 'en-IN'
                    ? 'English'
                    : `${opt.nativeName} (${opt.englishName})`}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
          </label>
        </div>

        <div className="grid w-full grid-cols-3 gap-1.5 sm:order-1 sm:ml-auto sm:flex sm:w-auto sm:items-center">
          <button
            type="button"
            onClick={(e) => onOpenVault(e.currentTarget)}
            aria-label="Open Vault Ledger and Goals"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
          >
            <Vault className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Vault</span>
          </button>

          <button
            type="button"
            onClick={(e) => onOpenProgress(e.currentTarget)}
            aria-label="Open Progress Vault"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
          >
            <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={onToggleDemo}
            aria-expanded={demoOpen}
            aria-label="Toggle 60-second demo scenarios"
            className={`flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-3 text-[13px] font-medium transition-colors ${
              demoOpen
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Demo</span>
          </button>
        </div>
      </div>

      {/* Row 2: Simulated vault balance strip — Unlocked primary anchor */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 md:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <div>
              <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
                Unlocked
              </span>
              <span className="tabular-nums text-[24px] font-semibold leading-tight text-[var(--state-verified)]">
                {ready ? formatInr(unlocked) : '—'}
              </span>
            </div>
            <div className="flex flex-col text-[12px] text-[var(--ink-secondary)]">
              <span>Simulated vault</span>
              {ready && streak > 0 && (
                <span className="tabular-nums font-medium text-[var(--state-warn)]">
                  {streak}-day streak
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 text-[13px]">
            <div>
              <span className="block text-[11px] text-[var(--ink-muted)]">Locked</span>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {ready ? formatInr(locked) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[var(--ink-muted)]">Forfeited</span>
              <span
                className={`tabular-nums font-semibold ${
                  ready && forfeited > 0
                    ? 'text-[var(--state-danger)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {ready ? formatInr(forfeited) : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Thin segmented ledger track */}
        <div
          aria-hidden="true"
          className="relative mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[var(--border-hairline)]"
        >
          <div
            className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--state-verified)] transition-transform duration-200"
            style={{ transform: `scaleX(${unlockedRatio})` }}
          />
          {forfeitedRatio > 0 && (
            <div
              className="absolute inset-y-0 right-0 w-full origin-right bg-[var(--state-danger)] transition-transform duration-200"
              style={{ transform: `scaleX(${forfeitedRatio})` }}
            />
          )}
        </div>
      </div>

      {/* Collapsible Try Live Demo Showcase (2x2 at 390px, 4-across on desktop) */}
      {demoOpen && (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 md:px-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                Try Live Demo
              </span>
              <span className="block text-[11.5px] text-[var(--ink-muted)] sm:ml-2 sm:inline">
                Sample sessions · simulated amounts
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleDemo}
              aria-label="Hide demo scenarios"
              className="flex min-h-[36px] items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]"
            >
              <span>Hide</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>

          {presetsError ? (
            <p className="text-[12.5px] text-[var(--state-danger)]">{presetsError}</p>
          ) : presets.length === 0 ? (
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Loading sample sessions…
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 md:grid-cols-4">
              {presets.map((preset) => {
                const isBusy = loadingPresetKey === preset.key;
                const isActive = activePresetKey === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    title={preset.description}
                    disabled={loadingPresetKey !== null}
                    onClick={() => onSelectPreset(preset.key)}
                    className={`flex min-h-[52px] flex-col justify-between rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                      isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="text-[12.5px] font-semibold leading-snug">
                      {isBusy ? 'Loading…' : preset.title}
                    </span>
                    <span className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {PRESET_SUBTITLES[preset.key] ?? preset.description}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
