'use client';

import { useEffect, useRef } from 'react';
import { Monitor, Moon, Palette, Sun } from 'lucide-react';
import type { UiLabels } from '@/lib/i18n';
import type { ThemeBrightness, ThemeMood } from '@/lib/themes';

interface AppearancePopoverProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  mood: ThemeMood;
  brightness: ThemeBrightness;
  onChangeMood: (mood: ThemeMood) => void;
  onChangeBrightness: (brightness: ThemeBrightness) => void;
  labels: Pick<
    UiLabels,
    | 'appearanceBtn'
    | 'appearanceMood'
    | 'appearanceBrightness'
    | 'moodPassbook'
    | 'moodFocus'
    | 'moodLibrary'
    | 'brightnessSystem'
    | 'brightnessLight'
    | 'brightnessDark'
  >;
}

const MOOD_SWATCH: Record<ThemeMood, { paper: string; ink: string }> = {
  passbook: { paper: '#f6f4ef', ink: '#111c36' },
  focus: { paper: '#f3f2ee', ink: '#172e22' },
  library: { paper: '#f3e9dd', ink: '#2e1d14' },
};

export function AppearancePopover({
  open,
  onToggle,
  onClose,
  mood,
  brightness,
  onChangeMood,
  onChangeBrightness,
  labels,
}: AppearancePopoverProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    const handleClickOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  const moods: { id: ThemeMood; label: string }[] = [
    { id: 'passbook', label: labels.moodPassbook },
    { id: 'focus', label: labels.moodFocus },
    { id: 'library', label: labels.moodLibrary },
  ];

  const brightnessOptions: { id: ThemeBrightness; label: string; icon: typeof Monitor }[] = [
    { id: 'system', label: labels.brightnessSystem, icon: Monitor },
    { id: 'light', label: labels.brightnessLight, icon: Sun },
    { id: 'dark', label: labels.brightnessDark, icon: Moon },
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={labels.appearanceBtn}
        className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium transition-colors sm:px-2.5 ${
          open
            ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
        }`}
      >
        <Palette className="h-4 w-4 text-[var(--accent-primary)]" />
        <span className="hidden sm:inline">{labels.appearanceBtn}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={labels.appearanceBtn}
          className="animate-msg-enter absolute right-0 top-[calc(100%+8px)] z-40 w-[264px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 shadow-[var(--shadow-overlay)]"
        >
          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
              {labels.appearanceMood}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {moods.map((m) => {
                const active = mood === m.id;
                const sw = MOOD_SWATCH[m.id];
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeMood(m.id)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40'
                        : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-4 w-4 overflow-hidden rounded-full ring-1 ring-[var(--border-strong)]"
                    >
                      <span className="h-full w-1/2" style={{ backgroundColor: sw.paper }} />
                      <span className="h-full w-1/2" style={{ backgroundColor: sw.ink }} />
                    </span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3.5 border-t border-[var(--border-hairline)] pt-3">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
              {labels.appearanceBrightness}
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1">
              {brightnessOptions.map((opt) => {
                const active = brightness === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeBrightness(opt.id)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-[var(--shadow-pill)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
