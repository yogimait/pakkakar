'use client';

import { useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { Bahi, type BahiState } from '@/components/Bahi';
import type { UiLabels } from '@/lib/i18n';
import type { ThemeMood } from '@/lib/themes';

interface BahiRailProps {
  bahiState: BahiState;
  statusLine: string;
  hasActiveGoal: boolean;
  hasFundedGoal: boolean;
  mood: ThemeMood;
  labels: UiLabels;
  onFillPrompt: (text: string) => void;
}

export function BahiRail({
  bahiState,
  statusLine,
  hasActiveGoal,
  hasFundedGoal,
  mood,
  labels,
  onFillPrompt,
}: BahiRailProps) {
  const [askOpen, setAskOpen] = useState(false);

  const prompts = hasActiveGoal
    ? [
        labels.askBahiPromptStart,
        ...(hasFundedGoal ? [labels.askBahiPromptShrink, labels.askBahiPromptProof] : []),
      ]
    : [labels.askBahiPromptGoal, labels.exampleRead, labels.exampleClean];

  return (
    <aside className="hidden lg:flex lg:w-[216px] lg:shrink-0 lg:flex-col lg:gap-3 lg:overflow-y-auto lg:pt-4 lg:pb-4">
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setAskOpen((prev) => !prev)}
            aria-expanded={askOpen}
            aria-label={labels.askBahiBtn}
            className="group flex h-[96px] w-[96px] items-center justify-center rounded-2xl bg-[var(--bg-canvas)] transition-transform duration-150 hover:-rotate-[3deg] focus-visible:-rotate-[3deg]"
          >
            <Bahi state={bahiState} size={80} />
          </button>

          <h2 className="font-display mt-3 text-[18px] font-semibold text-[var(--ink-primary)]">
            {labels.bahiName}
          </h2>
          <p
            aria-live="polite"
            className="mt-1 min-h-[38px] text-[13px] leading-snug text-[var(--ink-secondary)]"
          >
            {statusLine}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAskOpen((prev) => !prev)}
          aria-expanded={askOpen}
          className="mt-3 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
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
                }}
                className="flex min-h-[44px] w-full items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-left text-[12.5px] leading-snug text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {mood !== 'focus' && !askOpen && (
          <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
            {labels.bahiNudge}
          </p>
        )}
      </div>
    </aside>
  );
}
