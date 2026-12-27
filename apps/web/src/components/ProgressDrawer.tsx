'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { formatDateIst, formatTimeIst, trapDialogTabFocus } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { ProgressCardDto } from '@/lib/types';

interface ProgressDrawerProps {
  open: boolean;
  locale: string;
  labels: UiLabels;
  onClose: () => void;
  cards: ProgressCardDto[];
  loading: boolean;
  error: string | null;
  onSearch: (query: string) => void;
}

export function ProgressDrawer({
  open,
  locale,
  labels,
  onClose,
  cards,
  loading,
  error,
  onSearch,
}: ProgressDrawerProps) {
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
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

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      onSearchRef.current(query.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[var(--backdrop)]">
      <button
        type="button"
        tabIndex={-1}
        aria-label={labels.cancel}
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={labels.progressTitle}
        className="animate-drawer-in flex h-dvh w-full flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-overlay)] md:max-w-[420px]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div>
            <h2 className="font-display text-[19px] font-semibold text-[var(--ink-primary)]">
              {labels.progressTitle}
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)]">{labels.progressSubtitle}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={labels.searchNotesPlaceholder}
              aria-label={labels.searchNotesPlaceholder}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--state-danger)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => onSearch(query.trim())}
                className="min-h-[36px] font-semibold underline"
              >
                {labels.retry}
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-[13.5px] text-[var(--ink-muted)]">{labels.searchingNotes}</p>
          ) : cards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-center">
              <BookOpen className="mx-auto mb-2 h-6 w-6 text-[var(--ink-muted)]" />
              <p className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
                {query.trim() ? labels.noMatchingNotes : labels.noNotesYet}
              </p>
              <p className="mt-1 text-[13px] text-[var(--ink-muted)]">{labels.notesEmptyCopy}</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {cards.map((card) => {
                const expanded = expandedIds.has(card.id);
                const longText = card.extractedText.length > 140;
                const noteLang = card.language === 'od-IN' ? 'or-IN' : card.language;
                return (
                  <li
                    key={card.id}
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                      <h3 className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)]">
                        {card.title}
                      </h3>
                      <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-secondary)]">
                        {card.language}
                      </span>
                    </div>
                    <p
                      lang={noteLang}
                      className={`mt-2.5 whitespace-pre-wrap text-[13.5px] leading-[1.6] text-[var(--ink-secondary)] ${
                        expanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {card.extractedText}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
                      <span className="tabular-nums">
                        {formatDateIst(card.createdAt, locale)} {formatTimeIst(card.createdAt, locale)}
                      </span>
                      {longText && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(card.id)}
                          className="min-h-[36px] font-semibold text-[var(--accent-primary)] hover:underline"
                        >
                          {expanded ? labels.showLess : labels.readFullNote}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
