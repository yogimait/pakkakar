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
        className={`flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors ${
          open
            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
        }`}
      >
        <Palette className="h-4 w-4 text-[var(--accent-primary)]" />
        <span className="hidden sm:inline">{labels.appearanceBtn}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={labels.appearanceBtn}
          className="animate-msg-enter absolute right-0 top-[calc(100%+6px)] z-40 w-[252px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-overlay)]"
        >
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
              {labels.appearanceMood}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {moods.map((m) => {
                const active = mood === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeMood(m.id)}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2 text-[12.5px] font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 border-t border-[var(--border-hairline)] pt-2.5">
            <p className="mb-1.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
              {labels.appearanceBrightness}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {brightnessOptions.map((opt) => {
                const active = brightness === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeBrightness(opt.id)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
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
