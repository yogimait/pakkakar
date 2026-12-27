'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, CheckCheck, Volume2 } from 'lucide-react';
import { AudioPlayer } from '@/components/AudioPlayer';
import { Bahi } from '@/components/Bahi';
import { MessageCard, type CardActionHandlers } from '@/components/cards/MessageCard';
import {
  formatTimeIst,
  getPendingLabelKey,
  type ColdStartKind,
} from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { ThemeMood } from '@/lib/themes';
import type { ChatMessage, EnvelopeDto, LanguageCode } from '@/lib/types';

export interface PendingProgressState {
  kind: ColdStartKind;
  slow: boolean;
}

interface ChatStreamProps {
  messages: ChatMessage[];
  language: LanguageCode;
  mood: ThemeMood;
  labels: UiLabels;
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
  onAudioPlayingChange: (playing: boolean) => void;
  onPrefillComposer: (text: string) => void;
  onSendSuggestion: (text: string) => void;
  cardActions: CardActionHandlers;
}

export function ChatStream({
  messages,
  language,
  mood,
  labels,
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
  onAudioPlayingChange,
  onPrefillComposer,
  onSendSuggestion,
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
  let latestAssistantMsgId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (!latestVerificationMsgId && messages[i].cardType === 'verification_result') {
      latestVerificationMsgId = messages[i].id;
    }
    if (!latestAssistantMsgId && messages[i].role === 'assistant') {
      latestAssistantMsgId = messages[i].id;
    }
    if (latestVerificationMsgId && latestAssistantMsgId) break;
  }

  const msgLangAttr = language === 'od-IN' ? 'or-IN' : language;

  const pendingLabel = pendingProgress
    ? pendingProgress.slow
      ? labels.stillWorking
      : labels[getPendingLabelKey(pendingProgress.kind)]
    : labels.bahiWaiting;

  const starterExamples = [labels.exampleRead, labels.exampleClean];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Subtle top edge scroll fade */}
      <div
        aria-hidden="true"
        className="stream-fade-top pointer-events-none absolute inset-x-0 top-0 z-10 h-6"
      />

      <main
        ref={scrollContainerRef}
        onScroll={handleScroll}
        aria-live="polite"
        aria-label="PakkaKar"
        className="quiet-scroll h-full overflow-y-auto px-3.5 pt-5 pb-6 sm:px-5 xl:px-4"
      >
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3">
          {messages.length === 0 && !pendingProgress && !sendingChat ? (
            <section className="mx-auto flex w-full max-w-[520px] flex-col items-stretch py-2 sm:py-6 xl:items-start xl:py-6 xl:text-left">
              {/* Mobile / tablet signature dark jewel Bhai spotlight */}
              <div className="mission-hero-surface rounded-[24px] p-6 text-center xl:hidden">
                <div className="mb-5 flex justify-center">
                  <Bahi state="greeting" size={76} interactive showAura onDark />
                </div>

                <h2 className="font-display mx-auto max-w-[18ch] text-[25px] font-semibold leading-[1.16] tracking-[-0.02em] text-[var(--hero-ink)] sm:text-[30px]">
                  {labels.emptyHeading}
                </h2>

                <p className="mx-auto mt-2.5 max-w-[40ch] text-[14px] leading-[1.58] text-[var(--hero-muted)]">
                  {labels.emptyBody}
                </p>

                <div className="mt-5 flex w-full flex-col gap-2">
                  {starterExamples.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => onPrefillComposer(example)}
                      className="group flex min-h-[44px] items-center justify-between gap-2.5 rounded-xl bg-[var(--hero-cta-bg)] px-4 py-2 text-left text-[13.5px] font-semibold text-[var(--hero-cta-ink)] transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <span>{example}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  ))}
                  {mood !== 'focus' && (
                    <button
                      type="button"
                      onClick={() => onPrefillComposer(labels.askBahiPromptStart)}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--hero-border)] bg-[var(--hero-surface)] px-4 py-2 text-[13.5px] font-medium text-[var(--hero-ink)] transition-colors hover:bg-white/15 lg:hidden"
                    >
                      <span>{labels.askBahiPromptStart}</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="hidden max-w-[40ch] text-[13px] leading-[1.58] text-[var(--ink-muted)] xl:block">
                {labels.emptyBody}
              </p>
            </section>
          ) : null}

          {messages.map((msg, index) => {
            const isUser = msg.role === 'user';
            const prevRole = index > 0 ? messages[index - 1].role : null;
            const nextRole = index < messages.length - 1 ? messages[index + 1].role : null;
            const isFirstInGroup = prevRole !== msg.role;
            const isLastInGroup = nextRole !== msg.role;
            const hasCard = Boolean(msg.cardType && msg.cardPayload);
            const effectiveAudioUrl = msg.audioUrl ?? spokenAudioUrls.get(msg.id) ?? null;
            const suggestions = Array.isArray(msg.suggestions) ? msg.suggestions : [];
            const showSuggestions =
              !isUser &&
              msg.id === latestAssistantMsgId &&
              index === messages.length - 1 &&
              suggestions.length > 0 &&
              !sendingChat &&
              !pendingProgress;

            return (
              <div
                key={msg.id}
                className={`animate-msg-enter flex flex-col ${isUser ? 'items-end' : 'items-start'} ${
                  isFirstInGroup && index > 0 ? 'pt-2.5' : ''
                }`}
              >
                {!isUser && isFirstInGroup && (
                  <span
                    aria-label="PakkaKar"
                    className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[12px] font-semibold tracking-tight text-[var(--ink-secondary)]"
                  >
                    <Bahi state="idle" size={16} />
                    <span>
                      Pakka<span lang="hi" className="text-[var(--accent-primary)]">कर</span>
                    </span>
                  </span>
                )}

                <div
                  lang={!isUser ? msgLangAttr : undefined}
                  className={
                    isUser
                      ? 'max-w-[88%] rounded-[20px] rounded-br-[6px] border border-[var(--border-user-bubble)] bg-[var(--bg-user-bubble)] px-4 py-2.5 text-[var(--ink-primary)] md:max-w-[54ch]'
                      : hasCard
                        ? 'w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 text-[var(--ink-primary)] shadow-[var(--shadow-card)] sm:p-5'
                        : 'max-w-[94%] px-0.5 py-0.5 text-[var(--ink-primary)] md:max-w-[64ch]'
                  }
                >
                  {msg.text && (
                    <p
                      className={`whitespace-pre-wrap text-[15px] leading-[1.64] text-[var(--ink-primary)] ${
                        hasCard ? 'text-[var(--ink-secondary)]' : ''
                      }`}
                    >
                      {msg.text}
                    </p>
                  )}

                  {!isUser && effectiveAudioUrl && msg.cardType !== 'first_step' && (
                    <AudioPlayer
                      audioUrl={effectiveAudioUrl}
                      label={labels.playReply}
                      unavailableLabel={labels.audioUnavailable}
                      onPlayingChange={onAudioPlayingChange}
                    />
                  )}

                  {!isUser && (
                    <MessageCard
                      message={msg}
                      labels={labels}
                      isLatestVerification={msg.id === latestVerificationMsgId}
                      resolvedProofMessageIds={resolvedProofMessageIds}
                      decidedEnvelopes={decidedEnvelopes}
                      envelopesById={envelopesById}
                      recalibratedMessageIds={recalibratedMessageIds}
                      busyActionId={busyActionId}
                      actions={cardActions}
                    />
                  )}

                  {!isUser && msg.text && !effectiveAudioUrl && (
                    <div className={hasCard ? 'mt-3 pt-2 border-t border-[var(--border-subtle)]' : 'mt-1.5'}>
                      <button
                        type="button"
                        disabled={speakingMessageId === msg.id}
                        onClick={() => onSpeakMessage(msg)}
                        aria-label={labels.listen}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] disabled:opacity-60"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{speakingMessageId === msg.id ? labels.loadingAudio : labels.listen}</span>
                      </button>
                    </div>
                  )}
                </div>

                {showSuggestions && (
                  <div
                    role="group"
                    aria-label={labels.suggestionsAria}
                    className="mt-2.5 flex max-w-[94%] flex-wrap gap-2 md:max-w-[64ch]"
                  >
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={sendingChat || pendingProgress !== null}
                        onClick={() => onSendSuggestion(suggestion)}
                        className="flex min-h-[44px] items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}

                {isLastInGroup && (
                  <div className="mt-1 flex items-center gap-1 px-1 text-[11px] text-[var(--ink-muted)]">
                    <time dateTime={msg.createdAt} className="tabular-nums">
                      {formatTimeIst(msg.createdAt, language)}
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
              className="animate-msg-enter flex justify-start pt-1"
            >
              <div className="relative flex items-center gap-2.5 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3 text-[13.5px] text-[var(--ink-secondary)] shadow-[var(--shadow-pill)]">
                {/* Subtle traveling agentic shimmer beam */}
                <span
                  aria-hidden="true"
                  className="animate-shimmer pointer-events-none absolute inset-x-0 top-0 h-[2px] w-1/2 bg-gradient-to-r from-transparent via-[var(--accent-primary)] to-transparent opacity-70"
                />
                <Bahi state="thinking" size={24} />
                <span className="animate-pulse-soft font-medium">{pendingLabel}</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} className="h-2 shrink-0" />
        </div>
      </main>

      {/* Subtle bottom edge scroll fade above floating composer */}
      <div
        aria-hidden="true"
        className="stream-fade-bottom pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6"
      />

      {hasUnseenBelow && (
        <button
          type="button"
          onClick={jumpToBottom}
          className="absolute bottom-5 left-1/2 z-20 flex min-h-[44px] -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--accent-primary)] shadow-[var(--shadow-overlay)] transition-transform hover:-translate-y-0.5"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          <span>{labels.newMessage}</span>
        </button>
      )}
    </div>
  );
}
