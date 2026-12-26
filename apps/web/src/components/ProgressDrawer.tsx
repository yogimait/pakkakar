'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { formatDateIst, formatTimeIst } from '@/lib/helpers';
import type { ProgressCardDto } from '@/lib/types';

interface ProgressDrawerProps {
  open: boolean;
  onClose: () => void;
  cards: ProgressCardDto[];
  loading: boolean;
  error: string | null;
  onSearch: (query: string) => void;
}

export function ProgressDrawer({
  open,
  onClose,
  cards,
  loading,
  error,
  onSearch,
}: ProgressDrawerProps) {
  const [query, setQuery] = useState('');
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30">
      <button
        type="button"
        aria-label="Close progress drawer backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Progress Vault"
        className="animate-drawer-in flex h-dvh w-full max-w-[440px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">
              Progress Vault
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Verified handwritten notes &amp; study captures
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Progress Vault drawer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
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
              placeholder="Search verified summaries..."
              aria-label="Search Progress Vault"
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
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
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-[13px] text-[var(--ink-muted)]">Searching notes...</p>
          ) : cards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-center">
              <BookOpen className="mx-auto mb-2 h-6 w-6 text-[var(--ink-muted)]" />
              <p className="text-[13px] font-medium text-[var(--ink-primary)]">
                {query.trim() ? 'No matching notes found' : 'Your Progress Vault is empty'}
              </p>
              <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                Verified notebook photos and book highlights are saved here automatically.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {cards.map((card) => (
                <li
                  key={card.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                      {card.title}
                    </h3>
                    <span className="shrink-0 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                      {card.language}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                    {card.extractedText}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
                    <span>{formatDateIst(card.createdAt)}</span>
                    <span>{formatTimeIst(card.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
