'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { Bahi, BrandWordmark, type BahiState } from '@/components/Bahi';
import { BahiRail } from '@/components/BahiRail';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatStream, type PendingProgressState } from '@/components/ChatStream';
import { ContextRail } from '@/components/ContextRail';
import { ProgressDrawer } from '@/components/ProgressDrawer';
import { VaultDrawer } from '@/components/VaultDrawer';
import { VaultHeader } from '@/components/VaultHeader';
import { api, ApiError } from '@/lib/api';
import {
  applyMessageTranslations,
  collectTranslatableStringsBySource,
  formatInr,
  getFundedGoals,
  getPendingLabelKey,
  localizeAppError,
  translationCacheKey,
  withTransientRetry,
  type ColdStartKind,
} from '@/lib/helpers';
import {
  EN_UI_LABELS,
  ensureUiLabels,
  getBootCriticalStrings,
  type UiLabels,
} from '@/lib/i18n';
import {
  detectBrowserLanguage,
  getLanguageOption,
  isSupportedLanguage,
} from '@/lib/languages';
import {
  applyThemeToDocument,
  persistThemePreferences,
  readStoredThemePreferences,
  type ThemeBrightness,
  type ThemeMood,
} from '@/lib/themes';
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

type BahiOutcomeBanner = {
  id: string;
  state: 'celebrating' | 'rejected' | 'concerned';
  copy: string;
} | null;

async function translateMessagesBatch(
  messages: readonly ChatMessage[],
  targetLang: LanguageCode,
  cache: Map<string, string>
): Promise<ChatMessage[]> {
  const grouped = collectTranslatableStringsBySource(messages, targetLang);
  if (grouped.size === 0) {
    return messages.map((m) => (m.language === targetLang ? m : { ...m, language: targetLang }));
  }

  for (const [sourceLang, strings] of grouped.entries()) {
    const missing = strings.filter(
      (str) => !cache.has(translationCacheKey(sourceLang, targetLang, str))
    );
    for (let i = 0; i < missing.length; i += 15) {
      const chunk = missing.slice(i, i + 15);
      const res = await withTransientRetry(() =>
        api.translate({
          texts: chunk,
          targetLanguage: targetLang,
          sourceLanguage: isSupportedLanguage(sourceLang) ? sourceLang : undefined,
        })
      );
      res.translations.forEach((translated, idx) => {
        const source = chunk[idx];
        if (source && translated) {
          cache.set(translationCacheKey(sourceLang, targetLang, source), translated);
          if (isSupportedLanguage(sourceLang)) {
            cache.set(translationCacheKey(targetLang, sourceLang, translated), source);
          }
        }
      });
    }
  }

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
  const [bootSlow, setBootSlow] = useState(false);
  const [bootError, setBootError] = useState(false);

  const [mood, setMood] = useState<ThemeMood>('passbook');
  const [brightness, setBrightness] = useState<ThemeBrightness>('system');

  const [switchingToLang, setSwitchingToLang] = useState<LanguageCode | null>(null);
  const [switchError, setSwitchError] = useState(false);
  const msgCacheRef = useRef<Map<string, string>>(new Map());

  const [apiError, setApiError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [sendingChat, setSendingChat] = useState(false);
  const [pendingProgress, setPendingProgress] = useState<PendingProgressState | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [composerRecording, setComposerRecording] = useState(false);
  const [cardRecording, setCardRecording] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [bahiOutcome, setBahiOutcome] = useState<BahiOutcomeBanner>(null);
  const handledOutcomeIdsRef = useRef<Set<string>>(new Set());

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
  const [proofTriggerSeq, setProofTriggerSeq] = useState(0);
  const drawerOpenerRef = useRef<HTMLButtonElement | null>(null);

  const [decidedEnvelopes, setDecidedEnvelopes] = useState<Map<string, boolean>>(new Map());
  const [recalibratedMessageIds, setRecalibratedMessageIds] = useState<Set<string>>(new Set());
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [spokenAudioUrls, setSpokenAudioUrls] = useState<Map<string, string>>(new Map());

  const themeRef = useRef<{ mood: ThemeMood; brightness: ThemeBrightness }>({
    mood: 'passbook',
    brightness: 'system',
  });

  // Sync theme mood + brightness from storage and listen to system preference
  useEffect(() => {
    const stored = readStoredThemePreferences();
    themeRef.current = stored;
    setMood(stored.mood);
    setBrightness(stored.brightness);
    applyThemeToDocument(stored.mood, stored.brightness);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (brightness === 'system') {
        applyThemeToDocument(mood, 'system');
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [mood, brightness]);

  const handleChangeMood = (nextMood: ThemeMood) => {
    themeRef.current = { ...themeRef.current, mood: nextMood };
    setMood(nextMood);
    applyThemeToDocument(nextMood, themeRef.current.brightness);
    persistThemePreferences(nextMood, themeRef.current.brightness);
  };

  const handleChangeBrightness = (nextBrightness: ThemeBrightness) => {
    themeRef.current = { ...themeRef.current, brightness: nextBrightness };
    setBrightness(nextBrightness);
    applyThemeToDocument(themeRef.current.mood, nextBrightness);
    persistThemePreferences(themeRef.current.mood, nextBrightness);
  };

  // Switch splash copy once after ~8s without fake stages
  useEffect(() => {
    if (!(bootLoading || switchingToLang !== null) || bootError || switchError) {
      setBootSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setBootSlow(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [bootLoading, switchingToLang, bootError, switchError]);

  // Clear one-shot outcome banner gently after display
  useEffect(() => {
    if (!bahiOutcome) return;
    const timer = window.setTimeout(() => {
      setBahiOutcome(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [bahiOutcome]);

  const activeGoals = useMemo(() => goals.filter((g) => g.status === 'active'), [goals]);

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

  const formatErr = useCallback(
    (err: unknown) =>
      localizeAppError(err, language, labels ?? EN_UI_LABELS),
    [language, labels]
  );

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
        setVaultError(formatErr(err));
      } finally {
        setVaultLoading(false);
      }
    },
    [formatErr]
  );

  const triggerOutcomeFromReplies = useCallback(
    (replies: ChatMessage[], currentLabels: UiLabels | null) => {
      const l = currentLabels ?? EN_UI_LABELS;
      for (let i = replies.length - 1; i >= 0; i--) {
        const msg = replies[i];
        if (msg.cardType === 'verification_result' && msg.cardPayload) {
          const payload = msg.cardPayload as VerificationResultCardPayload;
          const outcomeKey = `verify:${payload.submissionId}:${payload.verdict}`;
          if (handledOutcomeIdsRef.current.has(outcomeKey)) return;
          handledOutcomeIdsRef.current.add(outcomeKey);
          if (payload.verdict === 'verified') {
            setBahiOutcome({
              id: outcomeKey,
              state: 'celebrating',
              copy: `${l.bahiVerifiedShort}${payload.unlockedInr > 0 ? ` ${formatInr(payload.unlockedInr)}` : ''}`,
            });
          } else {
            setBahiOutcome({
              id: outcomeKey,
              state: 'rejected',
              copy: l.bahiRejectedShort,
            });
          }
          return;
        }
        if (msg.cardType === 'downscale') {
          const outcomeKey = `downscale:${msg.id}`;
          if (handledOutcomeIdsRef.current.has(outcomeKey)) return;
          handledOutcomeIdsRef.current.add(outcomeKey);
          setBahiOutcome({
            id: outcomeKey,
            state: 'concerned',
            copy: l.bahiOverload,
          });
          return;
        }
      }
    },
    []
  );

  const bootstrapSession = useCallback(async () => {
    setBootLoading(true);
    setBootError(false);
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
            ensureUiLabels(sessionLang, api.translateUi),
            translateMessagesBatch(state.messages, sessionLang, msgCacheRef.current),
          ]);

          for (const msg of localizedMsgs) {
            if (msg.cardType === 'verification_result' && msg.cardPayload) {
              const p = msg.cardPayload as VerificationResultCardPayload;
              handledOutcomeIdsRef.current.add(`verify:${p.submissionId}:${p.verdict}`);
            } else if (msg.cardType === 'downscale') {
              handledOutcomeIdsRef.current.add(`downscale:${msg.id}`);
            }
          }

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
        ensureUiLabels(initialLang, api.translateUi),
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
    } catch {
      setBootError(true);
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
        ensureUiLabels(nextLang, api.translateUi),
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
      setActionError(null);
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
    (err: unknown) => {
      setActionError(formatErr(err));
      if (err instanceof ApiError && err.statusCode === 409 && session) {
        void refreshVault(session.id);
      }
    },
    [formatErr, refreshVault, session]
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
        setProgressError(formatErr(err));
      } finally {
        setProgressLoading(false);
      }
    },
    [formatErr, session]
  );

  useEffect(() => {
    if (progressOpen && session) {
      void handleSearchProgress('');
    }
  }, [progressOpen, session, handleSearchProgress]);

  const handleSendText = async (text: string) => {
    if (!session) return;
    setActionError(null);
    setBahiOutcome(null);
    setSendingChat(true);
    try {
      const res = await api.sendChat(session.id, text);
      setMessages((prev) => [...prev, res.userMessage, ...res.replies]);
      setSession(res.session);
      triggerOutcomeFromReplies(res.replies, labels);
      await refreshVault(session.id);
    } catch (err) {
      setActionError(formatErr(err));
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
    setBahiOutcome(null);
    try {
      const res = await withColdStart('proof', () => api.submitProof(goalId, payload));
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      triggerOutcomeFromReplies(res.messages, labels);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err);
    }
  };

  const handleSubmitPdfFirstStep = async (payload: {
    pdfBase64: string;
    mimeType: string;
    goalTitle?: string;
  }) => {
    if (!session) return;
    setActionError(null);
    setBahiOutcome(null);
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
      setActionError(formatErr(err));
    }
  };

  const handleRespondDownscale = async (envelopeId: string, accept: boolean) => {
    if (!session) return;
    setActionError(null);
    setBahiOutcome(null);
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
      handleMutationError(err);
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
    setBahiOutcome(null);
    setBusyActionId(`proof:${submissionId}`);
    try {
      const res = await withColdStart('followup', () =>
        api.submitFollowup(submissionId, payload)
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      triggerOutcomeFromReplies(res.messages, labels);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err);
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
    setBahiOutcome(null);
    setBusyActionId(`proof:${submissionId}`);
    try {
      const res = await withColdStart('retake', () =>
        api.submitRetake(submissionId, payload)
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setSession(res.session);
      triggerOutcomeFromReplies(res.messages, labels);
      await refreshVault(session.id);
      if (res.messages.some((m) => m.cardType === 'verification_result')) {
        void handleSearchProgress('');
      }
    } catch (err) {
      handleMutationError(err);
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
      setActionError(formatErr(err));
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
      setActionError(formatErr(err));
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

  const fillComposer = (text: string) => {
    setPrefillRequest((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }));
  };

  // Derive single deterministic Bahi state + status copy
  const activeRecording = composerRecording || cardRecording;
  const activeLabels = labels ?? EN_UI_LABELS;

  let bahiState: BahiState = 'idle';
  let bahiStatusLine = activeLabels.bahiReady;

  if (bootLoading || switchingToLang !== null) {
    bahiState = bootError || switchError ? 'sleepy' : 'waking';
    bahiStatusLine =
      bootError || switchError
        ? activeLabels.bahiReconnect
        : bootSlow
          ? activeLabels.wakingSlow
          : activeLabels.wakingPassbook;
  } else if (bootError || apiError || actionError) {
    bahiState = 'sleepy';
    bahiStatusLine = actionError ?? apiError ?? activeLabels.bahiReconnect;
  } else if (activeRecording) {
    bahiState = 'listening';
    bahiStatusLine = activeLabels.bahiListening;
  } else if (audioPlaying) {
    bahiState = 'speaking';
    bahiStatusLine = activeLabels.bahiSpeaking;
  } else if (sendingChat || pendingProgress !== null) {
    bahiState = 'thinking';
    bahiStatusLine = pendingProgress
      ? pendingProgress.slow
        ? activeLabels.stillWorking
        : activeLabels[getPendingLabelKey(pendingProgress.kind)]
      : activeLabels.bahiWaiting;
  } else if (bahiOutcome) {
    bahiState = bahiOutcome.state;
    bahiStatusLine = bahiOutcome.copy;
  } else if (messages[messages.length - 1]?.cardType === 'first_step') {
    bahiState = 'encouraging';
    bahiStatusLine = activeLabels.bahiNudge;
  } else if (messages.length === 0) {
    bahiState = 'greeting';
    bahiStatusLine = activeLabels.emptyHeading;
  }

  // "Opening the Passbook" Splash gate — never renders half-English UI
  if (bootLoading || !labels) {
    const targetBootLang = bootLang ?? language;
    const splashNative = getLanguageOption(targetBootLang).nativeName;
    const bootStrings = getBootCriticalStrings(targetBootLang);
    const statusCopy = bootError
      ? bootStrings?.bahiReconnect
      : bootSlow
        ? bootStrings?.wakingSlow
        : bootStrings?.wakingPassbook;

    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[var(--bg-canvas)] px-5 py-8">
        <div
          role="status"
          aria-live="polite"
          aria-busy={!bootError}
          className="flex w-full max-w-[360px] flex-col items-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-8 text-center shadow-[var(--shadow-overlay)]"
        >
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 text-[12px] font-medium text-[var(--ink-secondary)]">
            {splashNative}
          </span>

          <div className="mt-5">
            <Bahi state={bootError ? 'sleepy' : 'waking'} size={88} />
          </div>

          <h1 className="mt-4 leading-none">
            <BrandWordmark size="loader" />
          </h1>

          {statusCopy && (
            <p className="mt-2 max-w-[28ch] text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
              {statusCopy}
            </p>
          )}

          {bootError && (
            <button
              type="button"
              onClick={() => void bootstrapSession()}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>{bootStrings?.retry ?? splashNative}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const switchStrings = switchingToLang ? getBootCriticalStrings(switchingToLang) : null;
  const compactPrimaryGoal = fundedGoals[0]?.goal ?? activeGoals[0] ?? null;
  const compactPrimaryEnv = fundedGoals[0]?.envelope ?? null;

  return (
    <div className="relative flex h-dvh w-full flex-col bg-[var(--bg-canvas)]">
      {/* Soft desktop gutter fades — no boxed borders */}
      <div
        aria-hidden="true"
        className="agentic-gutter-fade-left pointer-events-none fixed inset-y-0 left-0 hidden w-[72px] xl:block"
      />
      <div
        aria-hidden="true"
        className="agentic-gutter-fade-right pointer-events-none fixed inset-y-0 right-0 hidden w-[72px] xl:block"
      />

      <VaultHeader
        session={session}
        bootLoading={bootLoading}
        language={language}
        labels={activeLabels}
        mood={mood}
        brightness={brightness}
        onChangeMood={handleChangeMood}
        onChangeBrightness={handleChangeBrightness}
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

      <div className="relative mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 gap-6 px-0 sm:px-3 md:px-6 xl:gap-8">
        <BahiRail
          bahiState={bahiState}
          statusLine={bahiStatusLine}
          hasActiveGoal={activeGoals.length > 0}
          hasFundedGoal={fundedGoals.length > 0}
          mood={mood}
          labels={activeLabels}
          onFillPrompt={fillComposer}
        />

        {/* Center seamless chat reading column */}
        <div className="relative mx-auto flex min-h-0 w-full max-w-[704px] flex-1 flex-col">
          {/* Tablet / medium desktop (900-1199px) folded goal bar */}
          {compactPrimaryGoal && (
            <div className="hidden items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] lg:flex xl:hidden">
              <span className="truncate font-medium text-[var(--ink-primary)]">
                {compactPrimaryGoal.title}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {compactPrimaryEnv ? (
                  <button
                    type="button"
                    onClick={() => setProofTriggerSeq((s) => s + 1)}
                    className="tabular-nums min-h-[36px] rounded-lg bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-primary-hover)]"
                  >
                    {activeLabels.contextSubmitProof} · {formatInr(compactPrimaryEnv.amountInr)}
                  </button>
                ) : (
                  <span className="text-[var(--ink-muted)]">{activeLabels.noStakeToday}</span>
                )}
              </div>
            </div>
          )}

          {apiError && (
            <div
              role="alert"
              className="mx-2 mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-4 py-2.5 text-[13px] text-[var(--state-danger)]"
            >
              <span className="flex items-center gap-2">
                <Bahi state="sleepy" size={24} />
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </span>
              <button
                type="button"
                onClick={() => void bootstrapSession()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-3 py-1 text-[12px] font-semibold text-[var(--state-danger)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{activeLabels.retry}</span>
              </button>
            </div>
          )}

          {actionError && !apiError && (
            <div
              role="alert"
              className="mx-2 mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-warn)]/30 bg-[var(--state-warn-bg)] px-4 py-2.5 text-[13px] text-[var(--state-warn)]"
            >
              <span className="flex items-center gap-2">
                <Bahi state="sleepy" size={22} />
                <span>{actionError}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label={activeLabels.cancel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <ChatStream
            messages={messages}
            language={language}
            mood={mood}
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
            onSpeakMessage={handleSpeakMessage}
            onAudioPlayingChange={setAudioPlaying}
            onPrefillComposer={fillComposer}
            onSendSuggestion={(text) => {
              void handleSendText(text).catch(() => {});
            }}
            cardActions={{
              onRespondDownscale: handleRespondDownscale,
              onSubmitFollowup: handleSubmitFollowup,
              onSubmitRetake: handleSubmitRetake,
              onRecalibrate: handleRecalibrate,
              onOpenRetakeCamera: (submissionId) =>
                setCameraTarget({ mode: 'retake', submissionId }),
              onRecordingChange: setCardRecording,
              onAudioPlayingChange: setAudioPlaying,
            }}
          />

          <ChatComposer
            disabled={!session || bootLoading || switchingToLang !== null}
            busy={sendingChat || pendingProgress !== null}
            language={language}
            labels={activeLabels}
            fundedGoals={fundedGoals}
            hasActiveGoals={activeGoals.length > 0}
            proofBlockedHint={proofBlockedHint}
            selectedGoalId={selectedGoalId}
            prefillRequest={prefillRequest}
            proofTriggerSeq={proofTriggerSeq}
            onSelectGoal={setSelectedGoalId}
            onSendText={handleSendText}
            onTranscribeAudio={handleTranscribeAudio}
            onSubmitProofImage={handleSubmitProofImage}
            onSubmitPdfFirstStep={handleSubmitPdfFirstStep}
            onOpenCamera={handleOpenComposerCamera}
            onRecordingChange={setComposerRecording}
          />

          {/* Atomic language-switch overlay: holds old language intact underneath */}
          {switchingToLang !== null && (
            <div
              role="status"
              aria-busy={!switchError}
              aria-live="polite"
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)]/92 px-6 text-center backdrop-blur-[2px]"
            >
              <Bahi state={switchError ? 'sleepy' : 'waking'} size={76} />
              <span className="font-display text-[22px] font-semibold text-[var(--accent-primary)]">
                {getLanguageOption(switchingToLang).nativeName}
              </span>
              <p className="max-w-[28ch] text-[13.5px] text-[var(--ink-secondary)]">
                {switchError
                  ? switchStrings?.bahiReconnect ?? activeLabels.bahiReconnect
                  : bootSlow
                    ? switchStrings?.wakingSlow ?? activeLabels.wakingSlow
                    : switchStrings?.wakingPassbook ?? activeLabels.wakingPassbook}
              </p>
              {switchError && (
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void executeLanguageSwitch(switchingToLang)}
                    aria-label={activeLabels.retry}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-[13.5px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)]"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>{switchStrings?.retry ?? activeLabels.retry}</span>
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
              )}
            </div>
          )}
        </div>

        <ContextRail
          session={session}
          activeGoals={activeGoals}
          fundedGoals={fundedGoals}
          labels={activeLabels}
          onTriggerProof={() => setProofTriggerSeq((s) => s + 1)}
          onTriggerStartChat={() => fillComposer(activeLabels.askBahiPromptGoal)}
          onOpenVault={(trigger) => {
            drawerOpenerRef.current = trigger;
            setVaultOpen(true);
            if (session) void refreshVault(session.id);
          }}
          onOpenNotes={(trigger) => {
            drawerOpenerRef.current = trigger;
            setProgressOpen(true);
          }}
        />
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
