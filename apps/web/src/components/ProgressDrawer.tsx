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
    <div className="fixed inset-0 z-40 flex justify-end bg-[var(--backdrop)] backdrop-blur-[2px]">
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
        className="animate-drawer-in flex h-dvh w-full flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)] shadow-[var(--shadow-overlay)] md:max-w-[432px]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="font-display text-[21px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              {labels.progressTitle}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">{labels.progressSubtitle}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 py-3">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={labels.searchNotesPlaceholder}
              aria-label={labels.searchNotesPlaceholder}
              className="min-h-[44px] w-full rounded-xl bg-[var(--bg-surface)] py-2 pl-10 pr-3.5 text-[16px] text-[var(--ink-primary)] shadow-[var(--shadow-pill)] placeholder:text-[var(--ink-muted)] sm:text-[14px]"
            />
          </div>
        </div>

        <div className="quiet-scroll flex-1 space-y-3 overflow-y-auto px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--state-danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--state-danger)]">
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
            <div className="rounded-2xl bg-[var(--bg-surface)] px-5 py-8 text-center shadow-[var(--shadow-pill)]">
              <BookOpen className="mx-auto mb-2.5 h-6 w-6 text-[var(--ink-muted)]" />
              <p className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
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
                    className="rounded-2xl bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-pill)]"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <h3 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
                        {card.title}
                      </h3>
                      <span className="shrink-0 rounded-full bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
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
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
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
