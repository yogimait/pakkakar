'use client';

import { BookOpen, ChevronDown, ChevronUp, Flame, Globe, Lock, Sparkles, Unlock, Vault, XCircle } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@/lib/languages';
import { formatInr } from '@/lib/helpers';
import type { DemoPresetInfo, LanguageCode, PresetKey, SessionDto } from '@/lib/types';

interface VaultHeaderProps {
  session: SessionDto | null;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  translating: boolean;
  onOpenVault: () => void;
  onOpenProgress: () => void;
  demoOpen: boolean;
  onToggleDemo: () => void;
  presets: DemoPresetInfo[];
  loadingPresetKey: PresetKey | null;
  activePresetKey: PresetKey | null;
  onSelectPreset: (key: PresetKey) => void;
  presetsError: string | null;
}

export function VaultHeader({
  session,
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
  const locked = session?.vaultLockedInr ?? 0;
  const unlocked = session?.vaultUnlockedInr ?? 0;
  const forfeited = session?.vaultForfeitedInr ?? 0;
  const streak = session?.currentStreak ?? 0;

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h1 className="text-[16px] font-bold tracking-tight text-[var(--ink-primary)]">
              PakkaKar
            </h1>
            {translating && (
              <span className="text-[11px] font-medium text-[var(--accent-primary)]">
                Translating...
              </span>
            )}
          </div>
          <p className="truncate text-[11.5px] text-[var(--ink-muted)]">
            Daily micro-stake accountability
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <label className="relative flex items-center">
            <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            <select
              aria-label="Preferred language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="h-8 max-w-[108px] cursor-pointer appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-7 pr-5 text-[12px] font-medium text-[var(--ink-primary)]"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-[var(--ink-muted)]" />
          </label>

          <button
            type="button"
            onClick={onOpenVault}
            aria-label="Open Vault Ledger and Goals"
            className="flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Vault className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Vault</span>
          </button>

          <button
            type="button"
            onClick={onOpenProgress}
            aria-label="Open Progress Vault"
            className="flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Notes</span>
          </button>
        </div>
      </div>

      {/* Vault balance strip */}
      <div className="grid grid-cols-4 divide-x divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1 py-1.5">
        <div className="flex flex-col items-center px-1.5 py-0.5">
          <span className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <Lock className="h-3 w-3" />
            Locked
          </span>
          <span className="tabular-nums text-[14px] font-bold text-[var(--ink-primary)]">
            {formatInr(locked)}
          </span>
        </div>

        <div className="flex flex-col items-center px-1.5 py-0.5">
          <span className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <Unlock className="h-3 w-3 text-[var(--state-verified)]" />
            Unlocked
          </span>
          <span className="tabular-nums text-[14px] font-bold text-[var(--state-verified)]">
            {formatInr(unlocked)}
          </span>
        </div>

        <div className="flex flex-col items-center px-1.5 py-0.5">
          <span className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <XCircle className="h-3 w-3 text-[var(--state-danger)]" />
            Forfeited
          </span>
          <span
            className={`tabular-nums text-[14px] font-bold ${
              forfeited > 0 ? 'text-[var(--state-danger)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {formatInr(forfeited)}
          </span>
        </div>

        <div className="flex flex-col items-center px-1.5 py-0.5">
          <span className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <Flame className="h-3 w-3 text-[var(--state-warn)]" />
            Streak
          </span>
          <span className="tabular-nums text-[14px] font-bold text-[var(--accent-primary)]">
            {streak}d
          </span>
        </div>
      </div>

      {/* Try Live Demo strip */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleDemo}
            aria-expanded={demoOpen}
            className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Try Live Demo</span>
            {demoOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="text-[11px] text-[var(--ink-muted)]">
            Zero-login scenarios
          </span>
        </div>

        {demoOpen && (
          <div className="mt-1.5">
            {presetsError ? (
              <p className="text-[11.5px] text-[var(--state-danger)]">{presetsError}</p>
            ) : presets.length === 0 ? (
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                Loading demo scenarios...
              </p>
            ) : (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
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
                      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors disabled:opacity-60 ${
                        isActive
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {isBusy ? 'Loading...' : preset.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
