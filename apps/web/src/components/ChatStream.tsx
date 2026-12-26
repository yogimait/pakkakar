'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, CheckCheck, Volume2 } from 'lucide-react';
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
  isDemoSession: boolean;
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
  onPrefillComposer: (text: string) => void;
  cardActions: CardActionHandlers;
}

const STARTER_EXAMPLES = ['Read 10 pages', 'Clear my desk'];

export function ChatStream({
  messages,
  isDemoSession,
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
  onPrefillComposer,
  cardActions,
}: ChatStreamProps) {
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const [hasUnseenBelow, setHasUnseenBelow] = useState(false);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 120;
    nearBottomRef.current = near;
    if (near) setHasUnseenBelow(false);
  };

  useEffect(() => {
    if (nearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setHasUnseenBelow(false);
    } else if (messages.length > 0) {
      setHasUnseenBelow(true);
    }
  }, [messages.length, sendingChat, pendingProgress?.kind]);

  const jumpToBottom = () => {
    nearBottomRef.current = true;
    setHasUnseenBelow(false);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  let latestVerificationMsgId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].cardType === 'verification_result') {
      latestVerificationMsgId = messages[i].id;
      break;
    }
  }

  const msgLang = language === 'od-IN' ? 'or-IN' : language;

  const pendingLabel = pendingProgress
    ? COLD_START_STEPS[pendingProgress.kind][pendingProgress.stepIndex] ?? 'Still working…'
    : 'Thinking…';

  return (
    <div className="relative flex-1 overflow-hidden">
      <main
        ref={scrollContainerRef}
        onScroll={handleScroll}
        aria-live="polite"
        aria-label="Accountability chat"
        className="h-full space-y-3 overflow-y-auto px-4 py-4 md:px-7"
      >
        {bootLoading ? (
          <div className="max-w-[64ch] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-[14px] text-[var(--ink-secondary)]">
            Opening your PakkaKar session…
          </div>
        ) : messages.length === 0 && !pendingProgress ? (
          <section className="mx-auto max-w-[64ch] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-[28px] font-semibold leading-[1.2] text-[var(--ink-primary)] md:text-[32px]">
              What&apos;s one thing you want to finish today?
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
              Type or record one daily goal against your ₹200 simulated deposit, attach a PDF to
              kickstart the first step, or try a sample session above.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTER_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => onPrefillComposer(example)}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2 text-[14px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                >
                  <span>{example}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--accent-primary)]" />
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {messages.map((rawMsg, index) => {
          const msg = applyTranslations(rawMsg, language, translationCache);
          const isUser = msg.role === 'user';
          const prevRole = index > 0 ? messages[index - 1].role : null;
          const nextRole = index < messages.length - 1 ? messages[index + 1].role : null;
          const isFirstInGroup = prevRole !== msg.role;
          const isLastInGroup = nextRole !== msg.role;
          const effectiveAudioUrl = msg.audioUrl ?? spokenAudioUrls.get(msg.id) ?? null;

          return (
            <div
              key={msg.id}
              className={`animate-msg-enter flex flex-col ${isUser ? 'items-end' : 'items-start'} ${
                isFirstInGroup && index > 0 ? 'pt-1.5' : ''
              }`}
            >
              <div
                lang={!isUser ? msgLang : undefined}
                className={`max-w-[92%] md:max-w-[64ch] rounded-[14px] px-4 py-3 ${
                  isUser
                    ? 'rounded-tr-sm border border-[var(--border-user-bubble)] bg-[var(--bg-user-bubble)] text-[var(--ink-primary)]'
                    : 'rounded-tl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                }`}
              >
                {!isUser && isFirstInGroup && (
                  <span className="mb-1 block text-[12px] font-semibold text-[var(--accent-primary)]">
                    PakkaKar
                  </span>
                )}

                {msg.text && (
                  <p className="whitespace-pre-wrap text-[15px] leading-[1.58] text-[var(--ink-primary)]">
                    {msg.text}
                  </p>
                )}

                {!isUser && effectiveAudioUrl && msg.cardType !== 'first_step' && (
                  <AudioPlayer audioUrl={effectiveAudioUrl} label="Play reply" />
                )}

                {!isUser && (
                  <MessageCard
                    message={msg}
                    isLatestVerification={msg.id === latestVerificationMsgId}
                    isDemoSession={isDemoSession}
                    resolvedProofMessageIds={resolvedProofMessageIds}
                    decidedEnvelopes={decidedEnvelopes}
                    envelopesById={envelopesById}
                    recalibratedMessageIds={recalibratedMessageIds}
                    busyActionId={busyActionId}
                    actions={cardActions}
                  />
                )}

                {!isUser && msg.text && !effectiveAudioUrl && (
                  <div className="mt-2">
                    <button
                      type="button"
                      disabled={speakingMessageId === msg.id}
                      onClick={() => onSpeakMessage(msg)}
                      aria-label="Listen to assistant message"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)] disabled:opacity-60"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{speakingMessageId === msg.id ? 'Loading…' : 'Listen'}</span>
                    </button>
                  </div>
                )}
              </div>

              {isLastInGroup && (
                <div className="mt-1 flex items-center gap-1 px-1 text-[11.5px] text-[var(--ink-muted)]">
                  <time dateTime={msg.createdAt} className="tabular-nums">
                    {formatTimeIst(msg.createdAt)}
                  </time>
                  {isUser && <CheckCheck className="h-3.5 w-3.5 text-[var(--state-verified)]" />}
                </div>
              )}
            </div>
          );
        })}

        {(sendingChat || pendingProgress) && (
          <div
            aria-live="polite"
            aria-busy="true"
            className="animate-msg-enter flex justify-start"
          >
            <div className="rounded-[14px] rounded-tl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-[14px] text-[var(--ink-secondary)]">
              <span className="animate-pulse-soft font-medium">{pendingLabel}</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {hasUnseenBelow && (
        <button
          type="button"
          onClick={jumpToBottom}
          className="absolute bottom-3 left-1/2 flex min-h-[40px] -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--accent-primary)] shadow-[var(--shadow-overlay)]"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          <span>New message</span>
        </button>
      )}
    </div>
  );
}
