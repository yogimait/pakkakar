'use client';

import { useState } from 'react';
import { BookOpen, ChevronDown, Globe, Vault } from 'lucide-react';
import { AppearancePopover } from '@/components/AppearancePopover';
import { BrandWordmark } from '@/components/Bahi';
import { formatInr } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES } from '@/lib/languages';
import type { ThemeBrightness, ThemeMood } from '@/lib/themes';
import type { LanguageCode, SessionDto } from '@/lib/types';

interface VaultHeaderProps {
  session: SessionDto | null;
  bootLoading: boolean;
  language: LanguageCode;
  labels: UiLabels;
  mood: ThemeMood;
  brightness: ThemeBrightness;
  onChangeMood: (mood: ThemeMood) => void;
  onChangeBrightness: (brightness: ThemeBrightness) => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  switchingLanguage: boolean;
  onOpenVault: (trigger: HTMLButtonElement) => void;
  onOpenProgress: (trigger: HTMLButtonElement) => void;
}

export function VaultHeader({
  session,
  bootLoading,
  language,
  labels,
  mood,
  brightness,
  onChangeMood,
  onChangeBrightness,
  onChangeLanguage,
  switchingLanguage,
  onOpenVault,
  onOpenProgress,
}: VaultHeaderProps) {
  const [appearanceOpen, setAppearanceOpen] = useState(false);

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
      <div className="mx-auto w-full max-w-[1280px]">
        {/* Row 1: Brand lockup + Language, Theme, Vault, Notes */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 md:px-6">
          <h1 className="shrink-0 leading-none">
            <BrandWordmark size="header" />
          </h1>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2.5 h-4 w-4 text-[var(--ink-secondary)]" />
              <select
                aria-label={labels.preferredLanguage}
                value={language}
                disabled={switchingLanguage}
                onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
                className="min-h-[44px] max-w-[114px] cursor-pointer appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-8 pr-6 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] disabled:opacity-60 sm:max-w-[132px]"
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
            </label>

            <AppearancePopover
              open={appearanceOpen}
              onToggle={() => setAppearanceOpen((prev) => !prev)}
              onClose={() => setAppearanceOpen(false)}
              mood={mood}
              brightness={brightness}
              onChangeMood={onChangeMood}
              onChangeBrightness={onChangeBrightness}
              labels={labels}
            />

            <button
              type="button"
              onClick={(e) => onOpenVault(e.currentTarget)}
              aria-label={labels.vaultTitle}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] sm:px-3"
            >
              <Vault className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{labels.vaultBtn}</span>
            </button>

            <button
              type="button"
              onClick={(e) => onOpenProgress(e.currentTarget)}
              aria-label={labels.progressTitle}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] sm:px-3"
            >
              <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{labels.notesBtn}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Simulated vault balance strip */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 md:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
            <div className="flex items-baseline gap-2.5">
              <div>
                <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
                  {labels.unlocked}
                </span>
                <span className="tabular-nums text-[24px] font-semibold leading-tight text-[var(--state-verified)]">
                  {ready ? formatInr(unlocked) : '—'}
                </span>
              </div>
              <div className="flex flex-col text-[12px] text-[var(--ink-secondary)]">
                <span>{labels.simulatedVault}</span>
                {ready && streak > 0 && (
                  <span className="tabular-nums font-medium text-[var(--state-warn)]">
                    {streak} {labels.dayStreak}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 text-[13px]">
              <div>
                <span className="block text-[11px] text-[var(--ink-muted)]">{labels.locked}</span>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {ready ? formatInr(locked) : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[var(--ink-muted)]">{labels.forfeited}</span>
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
      </div>
    </header>
  );
}
