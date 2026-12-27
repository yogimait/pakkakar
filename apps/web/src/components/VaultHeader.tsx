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
  activeGoalTitle?: string | null;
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
  activeGoalTitle,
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
    <header className="sticky top-0 z-20 shrink-0 bg-[var(--bg-canvas)]/88 backdrop-blur-md">
      {/* Row 1: Ultra-clean single toolbar — fits 390px on one row */}
      <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 lg:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <h1 className="shrink-0 leading-none">
            <BrandWordmark size="header" />
          </h1>

          {activeGoalTitle && (
            <>
              <span
                aria-hidden="true"
                className="hidden h-4 w-px shrink-0 bg-[var(--border-hairline)] lg:block"
              />
              <span className="hidden truncate text-[13.5px] font-medium text-[var(--ink-secondary)] lg:block lg:max-w-[340px] xl:max-w-[440px]">
                {activeGoalTitle}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0 sm:gap-1">
          {ready && (
            <button
              type="button"
              onClick={(e) => onOpenVault(e.currentTarget)}
              aria-label={`${labels.unlocked} ${formatInr(unlocked)}`}
              className="hidden min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--state-verified-bg)] px-3 text-[12.5px] font-semibold text-[var(--state-verified)] transition-opacity hover:opacity-85 xl:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--state-verified)]" aria-hidden="true" />
              <span className="tabular-nums">{formatInr(unlocked)}</span>
              {streak > 0 && (
                <span className="tabular-nums border-l border-[var(--state-verified)]/30 pl-1.5 text-[11px] font-medium">
                  {streak} {labels.dayStreak}
                </span>
              )}
            </button>
          )}

          <label className="relative flex items-center">
            <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--ink-muted)] sm:left-2.5" />
            <select
              aria-label={labels.preferredLanguage}
              value={language}
              disabled={switchingLanguage}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="min-h-[44px] max-w-[84px] cursor-pointer appearance-none rounded-xl bg-transparent pl-6 pr-5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] disabled:opacity-60 sm:max-w-[126px] sm:pl-7 sm:pr-6 sm:text-[13px]"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 h-3.5 w-3.5 text-[var(--ink-muted)] sm:right-1.5" />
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
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] sm:px-2.5"
          >
            <Vault className="h-4 w-4 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">{labels.vaultBtn}</span>
          </button>

          <button
            type="button"
            onClick={(e) => onOpenProgress(e.currentTarget)}
            aria-label={labels.progressTitle}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] sm:px-2.5"
          >
            <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">{labels.notesBtn}</span>
          </button>
        </div>
      </div>

      {/* Compact single-line balance strip strictly on viewports where side rails collapse */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-[var(--border-subtle)] px-3 py-1 text-[11.5px] sm:px-4 sm:py-1.5 sm:text-[12px] xl:hidden">
        <div className="flex items-center gap-2">
          <span className="text-[var(--ink-muted)]">{labels.unlocked}</span>
          <span className="tabular-nums text-[15px] font-semibold text-[var(--state-verified)]">
            {ready ? formatInr(unlocked) : '—'}
          </span>
          {ready && streak > 0 && (
            <span className="tabular-nums rounded-full bg-[var(--state-warn-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--state-warn)]">
              {streak} {labels.dayStreak}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[var(--ink-secondary)]">
          <span>
            {labels.locked}{' '}
            <strong className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {ready ? formatInr(locked) : '—'}
            </strong>
          </span>
          <span>
            {labels.forfeited}{' '}
            <strong
              className={`tabular-nums font-semibold ${
                ready && forfeited > 0
                  ? 'text-[var(--state-danger)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {ready ? formatInr(forfeited) : '—'}
            </strong>
          </span>
        </div>
      </div>

      {/* Razor-thin integrated ledger progress track along the bottom edge */}
      <div
        aria-hidden="true"
        className="relative h-[2px] w-full overflow-hidden bg-[var(--border-subtle)]"
      >
        <div
          className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--state-verified)] transition-transform duration-300"
          style={{ transform: `scaleX(${unlockedRatio})` }}
        />
        {forfeitedRatio > 0 && (
          <div
            className="absolute inset-y-0 right-0 w-full origin-right bg-[var(--state-danger)] transition-transform duration-300"
            style={{ transform: `scaleX(${forfeitedRatio})` }}
          />
        )}
      </div>
    </header>
  );
}
