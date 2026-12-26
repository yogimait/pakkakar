'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatStream, type PendingProgressState } from '@/components/ChatStream';
import { ProgressDrawer } from '@/components/ProgressDrawer';
import { VaultDrawer } from '@/components/VaultDrawer';
import { VaultHeader } from '@/components/VaultHeader';
import { api, ApiError } from '@/lib/api';
import {
  COLD_START_STEPS,
  collectTranslatableStrings,
  getFundedGoals,
  translationCacheKey,
  type ColdStartKind,
} from '@/lib/helpers';
import { detectBrowserLanguage, isSupportedLanguage } from '@/lib/languages';
import type {
  ChatMessage,
  DemoPresetInfo,
  EnvelopeDto,
  GoalCategory,
  GoalDto,
  LanguageCode,
  PresetKey,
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

export function PakkaKarApp() {
  const [session, setSession] = useState<SessionDto | null>(null);
  const [goals, setGoals] = useState<GoalDto[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [vault, setVault] = useState<VaultDto | null>(null);

  const [language, setLanguage] = useState<LanguageCode>('hi-IN');
  const [translating, setTranslating] = useState(false);
  const [, setTranslationTick] = useState(0);
  const translationCacheRef = useRef<Map<string, string>>(new Map());

  const [bootLoading, setBootLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [sendingChat, setSendingChat] = useState(false);
  const [pendingProgress, setPendingProgress] = useState<PendingProgressState | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const [presets, setPresets] = useState<DemoPresetInfo[]>([]);
  const [presetsError, setPresetsError] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(true);
  const [loadingPresetKey, setLoadingPresetKey] = useState<PresetKey | null>(null);
  const [activePresetKey, setActivePresetKey] = useState<PresetKey | null>(null);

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
    if (fundedGoals.length > 0) return null;
    if (activeGoals.length > 0) {
      return "Today's envelope is settled. No funded goal left today.";
    }
    return 'Set an active daily goal first to submit proof.';
  }, [activeGoals.length, fundedGoals.length]);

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

  // Mark proof_request cards as resolved whenever a later verification_result (or follow-up retake) exists for the same submissionId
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

  const refreshVault = useCallback(async (sessionId: string) => {
    setVaultLoading(true);
    setVaultError(null);
    try {
      const nextVault = await api.getVault(sessionId);
      setVault(nextVault);
      setSession(nextVault.session);
      setGoals(nextVault.goals);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Unable to refresh vault.');
    } finally {
      setVaultLoading(false);
    }
  }, []);

  const bootstrapSession = useCallback(async () => {
    setBootLoading(true);
    setApiError(null);

    const savedLangRaw = window.localStorage.getItem(LANG_STORAGE_KEY);
    const initialLang: LanguageCode = isSupportedLanguage(savedLangRaw)
      ? savedLangRaw
      : detectBrowserLanguage();
    setLanguage(initialLang);

    const presetsPromise = api
      .getDemoPresets()
      .then((res) => {
        setPresets(res.presets);
        setPresetsError(null);
      })
      .catch((err) => {
        setPresetsError(err instanceof Error ? err.message : 'Demo presets unavailable.');
      });

    try {
      let sid = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (sid) {
        try {
          const [state, nextVault] = await Promise.all([
            api.getSessionState(sid),
            api.getVault(sid),
          ]);
          setSession(state.session);
          setGoals(state.goals);
          setMessages(state.messages);
          setVault(nextVault);
          if (!isSupportedLanguage(savedLangRaw) && isSupportedLanguage(state.session.preferredLanguage)) {
            setLanguage(state.session.preferredLanguage);
          }
          await presetsPromise;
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

      const created = await api.createSession({ preferredLanguage: initialLang });
      window.localStorage.setItem(SESSION_STORAGE_KEY, created.id);
      const [state, nextVault] = await Promise.all([
        api.getSessionState(created.id),
        api.getVault(created.id),
      ]);
      setSession(state.session);
      setGoals(state.goals);
      setMessages(state.messages);
      setVault(nextVault);
      await presetsPromise;
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to PakkaKar API.'
      );
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  // Non-blocking translation effect when language !== 'en-IN'
  useEffect(() => {
    if (language === 'en-IN' || messages.length === 0) {
      setTranslating(false);
      return;
    }

    const allStrings = collectTranslatableStrings(messages);
    const missing = allStrings.filter(
      (text) =>
        text.length <= 1000 &&
        !translationCacheRef.current.has(translationCacheKey(language, text))
    );
    if (missing.length === 0) {
      setTranslating(false);
      return;
    }

    let cancelled = false;
    setTranslating(true);

    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += 50) {
      chunks.push(missing.slice(i, i + 50));
    }

    Promise.all(
      chunks.map((chunk) =>
        api
          .translate({
            texts: chunk,
            targetLanguage: language,
            sourceLanguage: 'en-IN',
          })
          .then((res) => {
            if (cancelled) return;
            res.translations.forEach((translated, idx) => {
              const source = chunk[idx];
              if (source && translated) {
                translationCacheRef.current.set(
                  translationCacheKey(language, source),
                  translated
                );
              }
            });
          })
      )
    )
      .then(() => {
        if (!cancelled) setTranslationTick((n) => n + 1);
      })
      .catch(() => {
        // Non-blocking fallback: keep original text on translation failure
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [language, messages]);

  const withColdStart = useCallback(
    async <T,>(kind: ColdStartKind, work: () => Promise<T>): Promise<T> => {
      const steps = COLD_START_STEPS[kind];
      setPendingProgress({ kind, stepIndex: 0 });
      const timer = window.setInterval(() => {
        setPendingProgress((prev) => {
          if (!prev || prev.kind !== kind) return prev;
          const nextIdx = Math.min(prev.stepIndex + 1, steps.length - 1);
          return { kind, stepIndex: nextIdx };
        });
      }, 1350);

      try {
        return await work();
      } finally {
        window.clearInterval(timer);
        setPendingProgress(null);
      }
    },
    []
  );

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextLang === 'od-IN' ? 'or-IN' : nextLang;
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language === 'od-IN' ? 'or-IN' : language;
    }
  }, [language]);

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
          err instanceof Error ? err.message : 'Could not load Progress Vault.'
        );
      } finally {
        setProgressLoading(false);
      }
    },
    [session]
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
      const msg = err instanceof Error ? err.message : 'Could not send message.';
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
    if (!session) throw new Error('Session not ready yet.');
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
      setActionError(proofBlockedHint ?? "Today's envelope is settled. No funded goal left today.");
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
      handleMutationError(err, 'Proof submission failed.');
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
      setActionError(err instanceof Error ? err.message : 'Could not process PDF.');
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
      handleMutationError(err, 'Could not update downscale.');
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
      handleMutationError(err, 'Follow-up check failed.');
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
      handleMutationError(err, 'Retake upload failed.');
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
      setActionError(err instanceof Error ? err.message : 'Recalibration failed.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSelectPreset = async (key: PresetKey) => {
    setActionError(null);
    setLoadingPresetKey(key);
    try {
      const loaded = await api.loadDemoPreset(key);
      window.localStorage.setItem(SESSION_STORAGE_KEY, loaded.session.id);
      setSession(loaded.session);
      setMessages(loaded.messages);
      setVault(loaded.vault);
      setGoals(loaded.vault.goals);
      setActivePresetKey(key);
      setDecidedEnvelopes(new Map());
      setRecalibratedMessageIds(new Set());
      setSpokenAudioUrls(new Map());
      setDemoOpen(false);
      setVaultOpen(false);
      setProgressOpen(false);
      void api
        .getProgress(loaded.session.id, '')
        .then((res) => setProgressCards(res.cards))
        .catch(() => setProgressCards([]));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load demo scenario.');
    } finally {
      setLoadingPresetKey(null);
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
      setActionError(err instanceof Error ? err.message : 'Voice playback unavailable.');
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
      setActionError(proofBlockedHint ?? "Today's envelope is settled. No funded goal left today.");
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

  return (
    <div className="flex min-h-dvh w-full justify-center bg-[var(--bg-desktop)]">
      <div className="relative flex h-dvh w-full flex-col bg-[var(--bg-canvas)] md:max-w-[760px] md:border-x md:border-[var(--border-hairline)]">
        <VaultHeader
          session={session}
          bootLoading={bootLoading}
          language={language}
          onChangeLanguage={handleLanguageChange}
          translating={translating}
          onOpenVault={(trigger) => {
            drawerOpenerRef.current = trigger;
            setVaultOpen(true);
            if (session) void refreshVault(session.id);
          }}
          onOpenProgress={(trigger) => {
            drawerOpenerRef.current = trigger;
            setProgressOpen(true);
          }}
          demoOpen={demoOpen}
          onToggleDemo={() => setDemoOpen((prev) => !prev)}
          presets={presets}
          loadingPresetKey={loadingPresetKey}
          activePresetKey={activePresetKey}
          onSelectPreset={(key) => void handleSelectPreset(key)}
          presetsError={presetsError}
        />

        {apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-[var(--state-danger)]/25 bg-[var(--state-danger-bg)] px-3.5 py-2 text-[12px] text-[var(--state-danger)]"
          >
            <span className="flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>{apiError}</span>
            </span>
            <button
              type="button"
              onClick={() => void bootstrapSession()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-1 text-[11.5px] font-semibold text-[var(--state-danger)]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {actionError && !apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-[var(--state-warn)]/25 bg-[var(--state-warn-bg)] px-3.5 py-1.5 text-[12px] text-[var(--state-warn)]"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <ChatStream
          messages={messages}
          isDemoSession={activePresetKey !== null}
          language={language}
          translationCache={translationCacheRef.current}
          bootLoading={bootLoading}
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
          disabled={!session || bootLoading}
          busy={sendingChat || pendingProgress !== null}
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
      </div>

      <VaultDrawer
        open={vaultOpen}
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
        onClose={() => setCameraTarget(null)}
        onCapture={handleCameraCapture}
      />
    </div>
  );
}
