'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, WifiOff, X } from 'lucide-react';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatStream, type PendingProgressState } from '@/components/ChatStream';
import { ProgressDrawer } from '@/components/ProgressDrawer';
import { VaultDrawer } from '@/components/VaultDrawer';
import { VaultHeader } from '@/components/VaultHeader';
import { api, ApiError } from '@/lib/api';
import {
  applyMessageTranslations,
  collectTranslatableStringsBySource,
  getFundedGoals,
  translationCacheKey,
  type ColdStartKind,
} from '@/lib/helpers';
import {
  EN_UI_LABELS,
  ensureUiLabels,
  getCachedUiLabels,
  type UiLabels,
} from '@/lib/i18n';
import {
  detectBrowserLanguage,
  getLanguageOption,
  isSupportedLanguage,
} from '@/lib/languages';
import type {
  ChatMessage,
  EnvelopeDto,
  GoalCategory,
  GoalDto,
  LanguageCode,
  ProcrastinationType,
  ProgressCardDto,
  ProofRequestCardPayload,
  SessionDto,
  VaultDto,
  VerificationResultCardPayload,
} from '@/lib/types';

const SESSION_STORAGE_KEY = 'pakkakar_session_id';
const LANG_STORAGE_KEY = 'pakkakar_preferred_language';

type CameraTarget =
  | { mode: 'new_proof'; goalId: string }
  | { mode: 'retake'; submissionId: string }
  | null;

async function translateMessagesBatch(
  messages: readonly ChatMessage[],
  targetLang: LanguageCode,
  cache: Map<string, string>
): Promise<ChatMessage[]> {
  const grouped = collectTranslatableStringsBySource(messages, targetLang);
  if (grouped.size === 0) {
    return messages.map((m) => (m.language === targetLang ? m : { ...m, language: targetLang }));
  }

  const jobs: Promise<void>[] = [];
  for (const [sourceLang, strings] of grouped.entries()) {
    const missing = strings.filter(
      (str) => !cache.has(translationCacheKey(sourceLang, targetLang, str))
    );
    for (let i = 0; i < missing.length; i += 25) {
      const chunk = missing.slice(i, i + 25);
      jobs.push(
        api
          .translate({
            texts: chunk,
            targetLanguage: targetLang,
            sourceLanguage: isSupportedLanguage(sourceLang) ? sourceLang : undefined,
          })
          .then((res) => {
            res.translations.forEach((translated, idx) => {
              const source = chunk[idx];
              if (source && translated) {
                cache.set(translationCacheKey(sourceLang, targetLang, source), translated);
                if (isSupportedLanguage(sourceLang)) {
                  cache.set(translationCacheKey(targetLang, sourceLang, translated), source);
                }
              }
            });
          })
      );
    }
  }

  await Promise.all(jobs);
  return messages.map((msg) =>
    msg.language === targetLang ? msg : applyMessageTranslations(msg, targetLang, cache)
  );
}

export function PakkaKarApp() {
  const [session, setSession] = useState<SessionDto | null>(null);
  const [goals, setGoals] = useState<GoalDto[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [vault, setVault] = useState<VaultDto | null>(null);

  const [language, setLanguage] = useState<LanguageCode>('hi-IN');
  const [labels, setLabels] = useState<UiLabels | null>(null);
  const [bootLang, setBootLang] = useState<LanguageCode | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [switchingToLang, setSwitchingToLang] = useState<LanguageCode | null>(null);
  const [switchError, setSwitchError] = useState(false);
  const msgCacheRef = useRef<Map<string, string>>(new Map());

  const [apiError, setApiError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [sendingChat, setSendingChat] = useState(false);
  const [pendingProgress, setPendingProgress] = useState<PendingProgressState | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const [vaultOpen, setVaultOpen] = useState(false);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const [progressOpen, setProgressOpen] = useState(false);
  const [progressCards, setProgressCards] = useState<ProgressCardDto[]>([]);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);

  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget>(null);
  const [prefillRequest, setPrefillRequest] = useState<{ text: string; seq: number } | null>(null);
  const drawerOpenerRef = useRef<HTMLButtonElement | null>(null);

  const [decidedEnvelopes, setDecidedEnvelopes] = useState<Map<string, boolean>>(new Map());
  const [recalibratedMessageIds, setRecalibratedMessageIds] = useState<Set<string>>(new Set());
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [spokenAudioUrls, setSpokenAudioUrls] = useState<Map<string, string>>(new Map());

  const activeGoals = useMemo(
    () => goals.filter((g) => g.status === 'active'),
    [goals]
  );

  const fundedGoals = useMemo(
    () => getFundedGoals(goals, vault?.envelopes ?? []),
    [goals, vault?.envelopes]
  );

  const proofBlockedHint = useMemo(() => {
    if (!labels) return null;
    if (fundedGoals.length > 0) return null;
    if (activeGoals.length > 0) return labels.settledHint;
    return labels.setGoalFirstHint;
  }, [activeGoals.length, fundedGoals.length, labels]);

  const envelopesById = useMemo(() => {
    const map = new Map<string, EnvelopeDto>();
    for (const env of vault?.envelopes ?? []) {
      map.set(env.id, env);
    }
    return map;
  }, [vault?.envelopes]);

  useEffect(() => {
    if (fundedGoals.length === 0) {
      setSelectedGoalId(null);
      return;
    }
    if (!selectedGoalId || !fundedGoals.some((fg) => fg.goal.id === selectedGoalId)) {
      setSelectedGoalId(fundedGoals[0].goal.id);
    }
  }, [fundedGoals, selectedGoalId]);

  const resolvedProofMessageIds = useMemo(() => {
    const resolved = new Set<string>();
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.cardType !== 'proof_request' || !msg.cardPayload) continue;
      const req = msg.cardPayload as ProofRequestCardPayload;
      for (let j = i + 1; j < messages.length; j++) {
        const later = messages[j];
        if (later.cardType === 'verification_result' && later.cardPayload) {
          const res = later.cardPayload as VerificationResultCardPayload;
          if (res.submissionId === req.submissionId) {
            resolved.add(msg.id);
            break;
          }
        }
        if (later.cardType === 'proof_request' && later.cardPayload) {
          const nextReq = later.cardPayload as ProofRequestCardPayload;
          if (nextReq.submissionId === req.submissionId) {
            resolved.add(msg.id);
            break;
          }
        }
      }
    }
    return resolved;
  }, [messages]);

  const syncDocumentLang = (lang: LanguageCode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'od-IN' ? 'or-IN' : lang;
    }
  };

  const refreshVault = useCallback(
    async (sessionId: string) => {
      setVaultLoading(true);
      setVaultError(null);
      try {
        const nextVault = await api.getVault(sessionId);
        setVault(nextVault);
        setSession(nextVault.session);
        setGoals(nextVault.goals);
      } catch (err) {
        setVaultError(err instanceof Error ? err.message : (labels?.errVaultRefresh ?? 'Error'));
      } finally {
        setVaultLoading(false);
      }
    },
    [labels?.errVaultRefresh]
  );

  const bootstrapSession = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    setApiError(null);

    const savedLangRaw = window.localStorage.getItem(LANG_STORAGE_KEY);
    const initialLang: LanguageCode = isSupportedLanguage(savedLangRaw)
      ? savedLangRaw
      : detectBrowserLanguage();

    setBootLang(initialLang);
    syncDocumentLang(initialLang);

    try {
      let sid = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (sid) {
        try {
          const [state, nextVault] = await Promise.all([
            api.getSessionState(sid),
            api.getVault(sid),
          ]);
          const sessionLang = isSupportedLanguage(state.session.preferredLanguage)
            ? state.session.preferredLanguage
            : initialLang;
          setBootLang(sessionLang);
          syncDocumentLang(sessionLang);

          const [resolvedLabels, localizedMsgs] = await Promise.all([
            ensureUiLabels(sessionLang, api.translate),
            translateMessagesBatch(state.messages, sessionLang, msgCacheRef.current),
          ]);

          setLanguage(sessionLang);
          setLabels(resolvedLabels);
          window.localStorage.setItem(LANG_STORAGE_KEY, sessionLang);
          setSession(state.session);
          setGoals(state.goals);
          setMessages(localizedMsgs);
          setVault(nextVault);
          return;
        } catch (err) {
          if (
            err instanceof ApiError &&
            (err.statusCode === 404 ||
              err.code === 'SESSION_NOT_FOUND' ||
              err.code === 'NOT_FOUND')
          ) {
            window.localStorage.removeItem(SESSION_STORAGE_KEY);
            sid = null;
          } else {
            throw err;
          }
        }
      }

      const [resolvedLabels, created] = await Promise.all([
        ensureUiLabels(initialLang, api.translate),
        api.createSession({ preferredLanguage: initialLang }),
      ]);
      window.localStorage.setItem(SESSION_STORAGE_KEY, created.id);
      const [state, nextVault] = await Promise.all([
        api.getSessionState(created.id),
        api.getVault(created.id),
      ]);

      setLanguage(initialLang);
      setLabels(resolvedLabels);
      window.localStorage.setItem(LANG_STORAGE_KEY, initialLang);
      setSession(state.session);
      setGoals(state.goals);
      setMessages(state.messages);
      setVault(nextVault);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  const executeLanguageSwitch = async (nextLang: LanguageCode) => {
    setSwitchingToLang(nextLang);
    setSwitchError(false);
    try {
      const [nextLabels, nextMessages, updatedSession] = await Promise.all([
        ensureUiLabels(nextLang, api.translate),
        translateMessagesBatch(messages, nextLang, msgCacheRef.current),
        session ? api.updateLanguage(session.id, nextLang) : Promise.resolve(null),
      ]);

      // Atomic swap only once labels, messages, and backend session language all succeed
      setLabels(nextLabels);
      setLanguage(nextLang);
      setMessages(nextMessages);
      if (updatedSession) setSession(updatedSession);
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      syncDocumentLang(nextLang);
      setSwitchingToLang(null);
    } catch {
      // Keep previous language UI intact underneath until user retries or cancels
      setSwitchError(true);
    }
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    if (nextLang === language || switchingToLang !== null) return;
    void executeLanguageSwitch(nextLang);
  };

  const withColdStart = useCallback(
    async <T,>(kind: ColdStartKind, work: () => Promise<T>): Promise<T> => {
      setPendingProgress({ kind, slow: false });
      const timer = window.setTimeout(() => {
        setPendingProgress((prev) => (prev && prev.kind === kind ? { kind, slow: true } : prev));
      }, 3500);

      try {
        return await work();
      } finally {
        window.clearTimeout(timer);
        setPendingProgress(null);
      }
    },
    []
  );

  const handleMutationError = useCallback(
    (err: unknown, fallback: string) => {
      setActionError(err instanceof Error ? err.message : fallback);
      if (err instanceof ApiError && err.statusCode === 409 && session) {
        void refreshVault(session.id);
      }
    },
    [refreshVault, session]
  );

  const handleSearchProgress = useCallback(
    async (query: string) => {
      if (!session) return;
      setProgressLoading(true);
      setProgressError(null);
      try {
        const res = await api.getProgress(session.id, query);
        setProgressCards(res.cards);
      } catch (err) {
        setProgressError(
          err instanceof Error ? err.message : (labels?.errProgressLoad ?? 'Error')
        );
      } finally {
        setProgressLoading(false);
      }
    },
    [labels?.errProgressLoad, session]
  );

  const handleSendText = async (text: string) => {
    if (!session) return;
    setActionError(null);
    setSendingChat(true);
    try {
      const res = await api.sendChat(session.id, text);
      setMessages((prev) => [...prev, res.userMessage, ...res.replies]);
      setSession(res.session);
      await refreshVault(session.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : (labels?.errMsgFailed ?? 'Error');
      setActionError(msg);
      throw err;
    } finally {
      setSendingChat(false);
    }
  };

  const handleTranscribeAudio = async (payload: {
    audioBase64: string;
    mimeType: string;
  }): Promise<string> => {
    if (!session) throw new Error('Session not ready');
    setActionError(null);
    const res = await withColdStart('voice', () =>
      api.transcribeVoice(session.id, {
        ...payload,
        language,
      })
    );
    return res.transcript;
  };

  const handleSubmitProofImage = async (
    goalId: string,
    payload: { imageBase64: string; mimeType: string }
  ) => {
    if (!session) return;
    if (!fundedGoals.some((fg) => fg.goal.id === goalId)) {
      setActionError(proofBlockedHint ?? labels?.settledHint ?? '');
      return;
    }
    setActionError(null);
    try {
      const res = await withColdStart('proof', () => api.submitProof(goalId, payload));
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err, labels?.errProofSubmit ?? 'Error');
    }
  };

  const handleSubmitPdfFirstStep = async (payload: {
    pdfBase64: string;
    mimeType: string;
    goalTitle?: string;
  }) => {
    if (!session) return;
    setActionError(null);
    try {
      const res = await withColdStart('first_step', () =>
        api.requestFirstStep(session.id, {
          pdfBase64: payload.pdfBase64,
          mimeType: payload.mimeType,
          goalTitle: payload.goalTitle,
          language,
        })
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      await refreshVault(session.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : (labels?.errPdfProcess ?? 'Error'));
    }
  };

  const handleRespondDownscale = async (envelopeId: string, accept: boolean) => {
    if (!session) return;
    setActionError(null);
    setBusyActionId(`downscale:${envelopeId}`);
    try {
      const res = await api.respondDownscale(session.id, { envelopeId, accept });
      setDecidedEnvelopes((prev) => {
        const next = new Map(prev);
        next.set(envelopeId, accept);
        return next;
      });
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      await refreshVault(session.id);
    } catch (err) {
      handleMutationError(err, labels?.errDownscale ?? 'Error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSubmitFollowup = async (
    submissionId: string,
    payload: { answerText?: string; audioBase64?: string; mimeType?: string }
  ) => {
    if (!session) return;
    setActionError(null);
    setBusyActionId(`proof:${submissionId}`);
    try {
      const res = await withColdStart('followup', () =>
        api.submitFollowup(submissionId, payload)
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err, labels?.errFollowup ?? 'Error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSubmitRetake = async (
    submissionId: string,
    payload: { imageBase64: string; mimeType: string }
  ) => {
    if (!session) return;
    setActionError(null);
    setBusyActionId(`proof:${submissionId}`);
    try {
      const res = await withColdStart('retake', () =>
        api.submitRetake(submissionId, payload)
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err, labels?.errRetake ?? 'Error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRecalibrate = async (
    messageId: string,
    action: 'shrink_goal' | 'update_diagnosis' | 'keep_going',
    options?: { newDailyBudgetInr?: number; procrastinationType?: ProcrastinationType }
  ) => {
    if (!session) return;
    setActionError(null);
    setBusyActionId(`recalibrate:${messageId}`);
    try {
      const res = await api.recalibrate(session.id, {
        action,
        newDailyBudgetInr: options?.newDailyBudgetInr,
        procrastinationType: options?.procrastinationType,
      });
      setRecalibratedMessageIds((prev) => {
        const next = new Set(prev);
        next.add(messageId);
        return next;
      });
      setMessages((prev) => [...prev, res.message]);
      setSession(res.session);
      await refreshVault(session.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : (labels?.errRecalibrate ?? 'Error'));
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSpeakMessage = async (msg: ChatMessage) => {
    if (!msg.text) return;
    setSpeakingMessageId(msg.id);
    try {
      const res = await api.speak({ text: msg.text, language });
      setSpokenAudioUrls((prev) => {
        const next = new Map(prev);
        next.set(msg.id, res.audioUrl);
        return next;
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : (labels?.errVoiceSpeak ?? 'Error'));
    } finally {
      setSpeakingMessageId(null);
    }
  };

  const handleCreateGoal = async (input: {
    title: string;
    category: GoalCategory;
    proofRule?: string;
  }) => {
    if (!session) return;
    const res = await api.createGoal(session.id, input);
    setSession(res.session);
    await refreshVault(session.id);
  };

  const handleOpenComposerCamera = () => {
    const targetGoalId =
      fundedGoals.find((fg) => fg.goal.id === selectedGoalId)?.goal.id ??
      fundedGoals[0]?.goal.id ??
      null;
    if (!targetGoalId) {
      setActionError(proofBlockedHint ?? labels?.settledHint ?? '');
      return;
    }
    setCameraTarget({ mode: 'new_proof', goalId: targetGoalId });
  };

  const handleCameraCapture = (payload: { imageBase64: string; mimeType: string }) => {
    const target = cameraTarget;
    if (!target) return;
    if (target.mode === 'new_proof') {
      void handleSubmitProofImage(target.goalId, payload);
    } else {
      void handleSubmitRetake(target.submissionId, payload);
    }
  };

  // Splash gate: never render half-English UI when non-English is selected
  if (bootLoading || !labels) {
    const splashNative = bootLang ? getLanguageOption(bootLang).nativeName : 'PakkaKar';
    return (
      <div className="flex min-h-dvh w-full justify-center bg-[var(--bg-desktop)]">
        <div className="flex h-dvh w-full flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-6 md:max-w-[760px] md:border-x md:border-[var(--border-hairline)]">
          <span className="font-display text-[26px] font-semibold text-[var(--accent-primary)]">
            {splashNative}
          </span>
          {bootError ? (
            <button
              type="button"
              onClick={() => void bootstrapSession()}
              aria-label={splashNative}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[var(--accent-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          ) : (
            <Loader2
              aria-label={splashNative}
              className="h-6 w-6 animate-spin text-[var(--accent-primary)]"
            />
          )}
        </div>
      </div>
    );
  }

  const activeLabels = labels ?? getCachedUiLabels('en-IN') ?? EN_UI_LABELS;

  return (
    <div className="flex min-h-dvh w-full justify-center bg-[var(--bg-desktop)]">
      <div className="relative flex h-dvh w-full flex-col bg-[var(--bg-canvas)] md:max-w-[760px] md:border-x md:border-[var(--border-hairline)]">
        <VaultHeader
          session={session}
          bootLoading={bootLoading}
          language={language}
          labels={activeLabels}
          onChangeLanguage={handleLanguageChange}
          switchingLanguage={switchingToLang !== null}
          onOpenVault={(trigger) => {
            drawerOpenerRef.current = trigger;
            setVaultOpen(true);
            if (session) void refreshVault(session.id);
          }}
          onOpenProgress={(trigger) => {
            drawerOpenerRef.current = trigger;
            setProgressOpen(true);
          }}
        />

        {apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-[var(--state-danger)]/25 bg-[var(--state-danger-bg)] px-4 py-2 text-[12.5px] text-[var(--state-danger)]"
          >
            <span className="flex items-center gap-1.5">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{apiError}</span>
            </span>
            <button
              type="button"
              onClick={() => void bootstrapSession()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--state-danger)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{activeLabels.retry}</span>
            </button>
          </div>
        )}

        {actionError && !apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-[var(--state-warn)]/25 bg-[var(--state-warn-bg)] px-4 py-2 text-[12.5px] text-[var(--state-warn)]"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label={activeLabels.cancel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <ChatStream
          messages={messages}
          language={language}
          labels={activeLabels}
          sendingChat={sendingChat}
          pendingProgress={pendingProgress}
          resolvedProofMessageIds={resolvedProofMessageIds}
          decidedEnvelopes={decidedEnvelopes}
          envelopesById={envelopesById}
          recalibratedMessageIds={recalibratedMessageIds}
          busyActionId={busyActionId}
          speakingMessageId={speakingMessageId}
          spokenAudioUrls={spokenAudioUrls}
          onSpeakMessage={(msg) => void handleSpeakMessage(msg)}
          onPrefillComposer={(text) =>
            setPrefillRequest((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }))
          }
          cardActions={{
            onRespondDownscale: handleRespondDownscale,
            onSubmitFollowup: handleSubmitFollowup,
            onSubmitRetake: handleSubmitRetake,
            onRecalibrate: handleRecalibrate,
            onOpenRetakeCamera: (submissionId) =>
              setCameraTarget({ mode: 'retake', submissionId }),
          }}
        />

        <ChatComposer
          disabled={!session || bootLoading || switchingToLang !== null}
          busy={sendingChat || pendingProgress !== null}
          labels={activeLabels}
          fundedGoals={fundedGoals}
          hasActiveGoals={activeGoals.length > 0}
          proofBlockedHint={proofBlockedHint}
          selectedGoalId={selectedGoalId}
          prefillRequest={prefillRequest}
          onSelectGoal={setSelectedGoalId}
          onSendText={handleSendText}
          onTranscribeAudio={handleTranscribeAudio}
          onSubmitProofImage={handleSubmitProofImage}
          onSubmitPdfFirstStep={handleSubmitPdfFirstStep}
          onOpenCamera={handleOpenComposerCamera}
        />

        {/* Atomic language-switch overlay: holds old language intact underneath until target is ready */}
        {switchingToLang !== null && (
          <div
            role="status"
            aria-busy={!switchError}
            aria-live="polite"
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)]/90 px-6 backdrop-blur-[2px]"
          >
            <span className="font-display text-[24px] font-semibold text-[var(--accent-primary)]">
              {getLanguageOption(switchingToLang).nativeName}
            </span>
            {switchError ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void executeLanguageSwitch(switchingToLang)}
                  aria-label={activeLabels.retry}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 text-white transition-colors hover:bg-[var(--accent-primary-hover)]"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSwitchingToLang(null);
                    setSwitchError(false);
                  }}
                  aria-label={activeLabels.cancel}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
            )}
          </div>
        )}
      </div>

      <VaultDrawer
        open={vaultOpen}
        locale={language}
        labels={activeLabels}
        onClose={() => {
          setVaultOpen(false);
          drawerOpenerRef.current?.focus();
        }}
        vault={vault}
        loading={vaultLoading}
        error={vaultError}
        onRefresh={() => {
          if (session) void refreshVault(session.id);
        }}
        onCreateGoal={handleCreateGoal}
      />

      <ProgressDrawer
        open={progressOpen}
        locale={language}
        labels={activeLabels}
        onClose={() => {
          setProgressOpen(false);
          drawerOpenerRef.current?.focus();
        }}
        cards={progressCards}
        loading={progressLoading}
        error={progressError}
        onSearch={handleSearchProgress}
      />

      <CameraCaptureModal
        open={cameraTarget !== null}
        labels={activeLabels}
        onClose={() => setCameraTarget(null)}
        onCapture={handleCameraCapture}
      />
    </div>
  );
}
