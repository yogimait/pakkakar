'use client';

import { useEffect, useRef } from 'react';
import { Check, Loader2, Volume2 } from 'lucide-react';
import { AudioPlayer } from '@/components/AudioPlayer';
import { MessageCard, type CardActionHandlers } from '@/components/cards/MessageCard';
import {
  applyTranslations,
  COLD_START_STEPS,
  formatTimeIst,
  type ColdStartKind,
} from '@/lib/helpers';
import type { ChatMessage, EnvelopeDto, LanguageCode } from '@/lib/types';

export interface PendingProgressState {
  kind: ColdStartKind;
  stepIndex: number;
}

interface ChatStreamProps {
  messages: ChatMessage[];
  language: LanguageCode;
  translationCache: ReadonlyMap<string, string>;
  bootLoading: boolean;
  sendingChat: boolean;
  pendingProgress: PendingProgressState | null;
  resolvedProofMessageIds: ReadonlySet<string>;
  decidedEnvelopes: ReadonlyMap<string, boolean>;
  envelopesById: ReadonlyMap<string, EnvelopeDto>;
  recalibratedMessageIds: ReadonlySet<string>;
  busyActionId: string | null;
  speakingMessageId: string | null;
  spokenAudioUrls: ReadonlyMap<string, string>;
  onSpeakMessage: (message: ChatMessage) => void;
  onSendStarter: (text: string) => void;
  cardActions: CardActionHandlers;
}

const STARTER_PROMPTS = [
  'I want to read 10 pages every day',
  'I am stuck on my study PDF, help me start',
  'Kal exam hai, 10 pages feel too heavy today',
];

export function ChatStream({
  messages,
  language,
  translationCache,
  bootLoading,
  sendingChat,
  pendingProgress,
  resolvedProofMessageIds,
  decidedEnvelopes,
  envelopesById,
  recalibratedMessageIds,
  busyActionId,
  speakingMessageId,
  spokenAudioUrls,
  onSpeakMessage,
  onSendStarter,
  cardActions,
}: ChatStreamProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, pendingProgress, sendingChat]);

  return (
    <main
      aria-live="polite"
      aria-label="Accountability chat"
      className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5"
    >
      {bootLoading ? (
        <div className="space-y-3 pt-4">
          <div className="max-w-[82%] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-[13.5px] text-[var(--ink-secondary)]">
            Setting up your accountability vault...
          </div>
        </div>
      ) : messages.length === 0 && !pendingProgress ? (
        <div className="mt-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">
            Start your first daily commitment
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
            Tell PakkaKar what you have been putting off, upload a PDF to kickstart the first 15%,
            or pick a scenario in Try Live Demo above.
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendStarter(prompt)}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-[12.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {messages.map((rawMsg) => {
        const msg = applyTranslations(rawMsg, language, translationCache);
        const isUser = msg.role === 'user';
        const effectiveAudioUrl = msg.audioUrl ?? spokenAudioUrls.get(msg.id) ?? null;

        return (
          <div
            key={msg.id}
            className={`animate-msg-enter flex ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                isUser
                  ? 'rounded-br-sm border border-[#cfe0d7] bg-[var(--bg-user-bubble)] text-[var(--ink-primary)]'
                  : 'rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(24,22,19,0.04)]'
              }`}
            >
              {msg.text && (
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed">
                  {msg.text}
                </p>
              )}

              {!isUser && effectiveAudioUrl && msg.cardType !== 'first_step' && (
                <AudioPlayer audioUrl={effectiveAudioUrl} label="Voice reply" />
              )}

              {!isUser && (
                <MessageCard
                  message={msg}
                  resolvedProofMessageIds={resolvedProofMessageIds}
                  decidedEnvelopes={decidedEnvelopes}
                  envelopesById={envelopesById}
                  recalibratedMessageIds={recalibratedMessageIds}
                  busyActionId={busyActionId}
                  actions={cardActions}
                />
              )}

              <div className="mt-1.5 flex items-center justify-between gap-3">
                <span className="tabular-nums text-[10.5px] text-[var(--ink-muted)]">
                  {formatTimeIst(msg.createdAt)}
                </span>

                {!isUser && msg.text && !effectiveAudioUrl && (
                  <button
                    type="button"
                    disabled={speakingMessageId === msg.id}
                    onClick={() => onSpeakMessage(msg)}
                    aria-label="Listen to assistant message"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)] disabled:opacity-60"
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>{speakingMessageId === msg.id ? 'Loading...' : 'Listen'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {sendingChat && !pendingProgress && (
        <div className="animate-msg-enter flex justify-start">
          <div className="rounded-2xl rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[13px] text-[var(--ink-secondary)]">
            <span className="animate-pulse-soft">Thinking...</span>
          </div>
        </div>
      )}

      {pendingProgress && (
        <div
          aria-live="polite"
          className="animate-msg-enter flex justify-start"
        >
          <div className="w-full max-w-[88%] rounded-2xl rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-[0_1px_2px_rgba(24,22,19,0.04)]">
            <p className="mb-2 text-[12px] font-semibold text-[var(--accent-primary)]">
              Running Sarvam verification &amp; coaching pipeline
            </p>
            <ul className="space-y-1.5">
              {COLD_START_STEPS[pendingProgress.kind].map((label, idx) => {
                const done = idx < pendingProgress.stepIndex;
                const current = idx === pendingProgress.stepIndex;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-2 text-[12.5px] ${
                      done
                        ? 'text-[var(--state-verified)]'
                        : current
                          ? 'font-medium text-[var(--ink-primary)]'
                          : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {done ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : current ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-primary)]" />
                    ) : (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" />
                    )}
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </main>
  );
}
