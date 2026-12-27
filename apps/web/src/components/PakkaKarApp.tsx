'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, Clock, FolderKanban, RefreshCw, WifiOff, X } from 'lucide-react';
import { Bahi, BrandWordmark, type BahiState } from '@/components/Bahi';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';
import { ChatComposer } from '@/components/ChatComposer';
import { ChatStream, type PendingProgressState } from '@/components/ChatStream';
import { ExecutionDrawer, ExecutionPane } from '@/components/ExecutionPane';
import { ProgressDrawer } from '@/components/ProgressDrawer';
import { VaultDrawer } from '@/components/VaultDrawer';
import { VaultHeader } from '@/components/VaultHeader';
import { WorkspaceDrawer, WorkspaceSidebar } from '@/components/WorkspaceSidebar';
import { api, ApiError } from '@/lib/api';
import {
  applyMessageTranslations,
  buildFallbackWallet,
  collectTranslatableStringsBySource,
  formatCountdown,
  formatInr,
  getFundedGoals,
  getOrCreateOwnerId,
  getPendingLabelKey,
  localizeAppError,
  needsLocaleTranslation,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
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
  ChecklistItemDto,
  EnvelopeDto,
  GoalDto,
  LanguageCode,
  ProcrastinationType,
  ProgressCardDto,
  ProofRequestCardPayload,
  SessionDto,
  VaultDto,
  VerificationResultCardPayload,
  WalletDto,
  WorkspaceSummary,
  WorkspacesResponse,
} from '@/lib/types';

const EMPTY_WALLET: WalletDto = {
  allocatedInr: 0,
  lockedInr: 0,
  unlockedInr: 0,
  forfeitedInr: 0,
};

function buildFallbackWorkspaceSummary(
  session: SessionDto,
  goals: readonly GoalDto[],
  checklist: readonly ChecklistItemDto[],
  fundedAmount: number | null,
  fundedStatus: string | null,
  cutoffAt: string | null
): WorkspaceSummary {
  const done = checklist.filter((item) => item.status === 'verified').length;
  return {
    id: session.id,
    title: goals[0]?.title ?? session.name ?? '',
    category: goals[0]?.category ?? null,
    status: session.onboardingComplete ? 'active' : 'onboarding',
    preferredLanguage: session.preferredLanguage,
    allocatedInr: session.depositInr,
    dailyStakeInr: session.dailyBudgetInr,
    vaultLockedInr: session.vaultLockedInr,
    vaultUnlockedInr: session.vaultUnlockedInr,
    vaultForfeitedInr: session.vaultForfeitedInr,
    currentStreak: session.currentStreak,
    onboardingComplete: session.onboardingComplete,
    practicalityScore: session.practicalityScore ?? null,
    planSummary: session.planSummary ?? null,
    todayChecklistDone: done,
    todayChecklistTotal: checklist.length,
    todayEnvelopeAmountInr: fundedAmount,
    todayEnvelopeStatus: fundedStatus,
    nextCutoffAt: cutoffAt ?? session.cutoffAt ?? '',
    updatedAt: session.createdAt,
  };
}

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

async function localizeEntityStrings(
  targetLang: LanguageCode,
  cache: Map<string, string>,
  data: {
    goals: GoalDto[];
    vault: VaultDto;
    checklist: ChecklistItemDto[];
    workspaces: WorkspaceSummary[];
    progressCards?: ProgressCardDto[] | null;
  }
) {
  const candidates = new Set<string>();
  const consider = (text: string | null | undefined) => {
    if (text && needsLocaleTranslation(text, targetLang)) {
      candidates.add(text.trim());
    }
  };
  for (const g of data.goals) consider(g.title);
  for (const g of data.vault.goals) consider(g.title);
  for (const env of data.vault.envelopes) consider(env.miniGoal);
  for (const item of data.checklist) {
    consider(item.title);
    consider(item.proofRequirement);
  }
  for (const ws of data.workspaces) consider(ws.title);
  for (const p of data.progressCards ?? []) {
    consider(p.title);
    consider(p.extractedText);
  }

  const missing = Array.from(candidates).filter(
    (str) => !cache.has(translationCacheKey('auto', targetLang, str))
  );
  for (let i = 0; i < missing.length; i += 15) {
    const chunk = missing.slice(i, i + 15);
    const res = await withTransientRetry(() =>
      api.translate({ texts: chunk, targetLanguage: targetLang })
    );
    res.translations.forEach((translated, idx) => {
      const src = chunk[idx];
      if (src && translated) {
        cache.set(translationCacheKey('auto', targetLang, src), translated);
      }
    });
  }

  const resolve = (text: string): string => {
    const trimmed = text.trim();
    if (!needsLocaleTranslation(trimmed, targetLang)) return text;
    return cache.get(translationCacheKey('auto', targetLang, trimmed)) ?? text;
  };
  const resolveOpt = (text: string | null): string | null =>
    text === null ? null : resolve(text);

  return {
    goals: data.goals.map((g) => ({ ...g, title: resolve(g.title) })),
    vault: {
      ...data.vault,
      goals: data.vault.goals.map((g) => ({ ...g, title: resolve(g.title) })),
      envelopes: data.vault.envelopes.map((e) => ({
        ...e,
        miniGoal: resolveOpt(e.miniGoal),
      })),
    },
    checklist: data.checklist.map((item) => ({
      ...item,
      title: resolve(item.title),
      proofRequirement: resolve(item.proofRequirement),
    })),
    workspaces: data.workspaces.map((ws) => ({
      ...ws,
      title: resolve(ws.title),
    })),
    progressCards: data.progressCards?.map((p) => ({
      ...p,
      title: resolve(p.title),
      extractedText: resolve(p.extractedText),
    })),
  };
}

export function PakkaKarApp() {
  const [session, setSession] = useState<SessionDto | null>(null);
  const [goals, setGoals] = useState<GoalDto[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [vault, setVault] = useState<VaultDto | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItemDto[]>([]);
  const [cutoffAt, setCutoffAt] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [wallet, setWallet] = useState<WalletDto>(EMPTY_WALLET);
  const ownerIdRef = useRef<string>('');
  const workspaceReqSeqRef = useRef(0);
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [switchingWorkspaceId, setSwitchingWorkspaceId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [workspaceDrawerOpen, setWorkspaceDrawerOpen] = useState(false);
  const [executionDrawerOpen, setExecutionDrawerOpen] = useState(false);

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

  // Live 1s countdown tick once workspace is active
  useEffect(() => {
    if (bootLoading || !session) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bootLoading, session]);

  const activeGoals = useMemo(() => goals.filter((g) => g.status === 'active'), [goals]);

  const fundedGoals = useMemo(
    () => getFundedGoals(goals, vault?.envelopes ?? []),
    [goals, vault?.envelopes]
  );

  const activeTarget = fundedGoals[0] ?? null;

  const proofBlockedHint = useMemo(() => {
    if (!labels) return null;
    if (!session?.onboardingComplete) return labels.setGoalFirstHint;
    if (fundedGoals.length > 0) return null;
    if (activeGoals.length > 0) return labels.settledHint;
    return labels.setGoalFirstHint;
  }, [activeGoals.length, fundedGoals.length, labels, session?.onboardingComplete]);

  const envelopesById = useMemo(() => {
    const map = new Map<string, EnvelopeDto>();
    for (const env of vault?.envelopes ?? []) {
      map.set(env.id, env);
    }
    return map;
  }, [vault?.envelopes]);

  const displayedWorkspaces = useMemo(() => {
    if (workspaces.length > 0) return workspaces;
    if (!session) return [];
    return [
      buildFallbackWorkspaceSummary(
        session,
        goals,
        checklist,
        activeTarget?.envelope.amountInr ?? null,
        activeTarget?.envelope.status ?? null,
        cutoffAt
      ),
    ];
  }, [activeTarget, checklist, cutoffAt, goals, session, workspaces]);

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
          if (
            res.submissionId === req.submissionId ||
            (res.envelopeId === req.envelopeId && res.verdict === 'verified')
          ) {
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
        const currentOwner = ownerIdRef.current || getOrCreateOwnerId();
        const [nextVault, nextState, nextChecklist, nextWorkspaces] = await Promise.all([
          api.getVault(sessionId),
          api.getSessionState(sessionId).catch(() => null),
          api.getChecklist(sessionId).catch(() => null),
          api.listWorkspaces(currentOwner).catch(() => null),
        ]);
        setVault(nextVault);
        setSession(nextState?.session ?? nextVault.session);
        setGoals(nextVault.goals.length > 0 ? nextVault.goals : nextState?.goals ?? []);
        const resolvedChecklist = nextChecklist?.items ?? nextState?.checklist;
        if (resolvedChecklist) setChecklist(resolvedChecklist);
        const nextCutoff =
          nextChecklist?.cutoffAt ?? nextState?.cutoffAt ?? nextVault.session.cutoffAt;
        if (nextCutoff) setCutoffAt(nextCutoff);
        if (nextWorkspaces) {
          setWorkspaces(nextWorkspaces.workspaces);
          setWallet(nextWorkspaces.wallet);
        } else {
          setWallet(buildFallbackWallet(nextState?.session ?? nextVault.session));
        }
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
          } else if (payload.verdict === 'held' || payload.verdict === 'clarify') {
            setBahiOutcome({
              id: outcomeKey,
              state: 'concerned',
              copy: payload.verdict === 'held' ? l.rewardHeld : l.bahiRejectedShort,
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

  const seedHandledOutcomes = (loadedMessages: readonly ChatMessage[]) => {
    const next = new Set<string>();
    for (const msg of loadedMessages) {
      if (msg.cardType === 'verification_result' && msg.cardPayload) {
        const p = msg.cardPayload as VerificationResultCardPayload;
        next.add(`verify:${p.submissionId}:${p.verdict}`);
      } else if (msg.cardType === 'downscale') {
        next.add(`downscale:${msg.id}`);
      }
    }
    handledOutcomeIdsRef.current = next;
  };

  const resetWorkspaceEphemeralState = () => {
    setDecidedEnvelopes(new Map());
    setRecalibratedMessageIds(new Set());
    setSpokenAudioUrls(new Map());
    setBahiOutcome(null);
    setActionError(null);
    setApiError(null);
    setProgressCards([]);
  };

  const loadWorkspacePayload = useCallback(
    async (targetSid: string, ownerId: string) => {
      const [state, nextVault, checklistRes] = await Promise.all([
        api.getSessionState(targetSid),
        api.getVault(targetSid),
        api.getChecklist(targetSid).catch(() => null),
      ]);

      let workspacesRes: WorkspacesResponse | null = null;
      if (!state.session.ownerId) {
        try {
          workspacesRes = await api.claimWorkspace({ sessionId: targetSid, ownerId });
        } catch {
          workspacesRes = null;
        }
      } else if (state.session.ownerId === ownerId) {
        workspacesRes = await api.listWorkspaces(ownerId).catch(() => null);
      }

      return {
        state,
        nextVault,
        checklist: checklistRes?.items ?? state.checklist ?? [],
        cutoffAt: checklistRes?.cutoffAt ?? state.cutoffAt ?? state.session.cutoffAt ?? null,
        workspacesRes,
      };
    },
    []
  );

  const bootstrapSession = useCallback(async () => {
    setBootLoading(true);
    setBootError(false);
    setApiError(null);

    const ownerId = getOrCreateOwnerId();
    ownerIdRef.current = ownerId;

    const savedLangRaw = safeStorageGet(LANG_STORAGE_KEY);
    const initialLang: LanguageCode = isSupportedLanguage(savedLangRaw)
      ? savedLangRaw
      : detectBrowserLanguage();

    setBootLang(initialLang);
    syncDocumentLang(initialLang);

    try {
      let sid = safeStorageGet(SESSION_STORAGE_KEY);
      if (sid) {
        try {
          const loaded = await loadWorkspacePayload(sid, ownerId);
          const sessionLang = isSupportedLanguage(loaded.state.session.preferredLanguage)
            ? loaded.state.session.preferredLanguage
            : initialLang;
          setBootLang(sessionLang);
          syncDocumentLang(sessionLang);

          const [resolvedLabels, localizedMsgs] = await Promise.all([
            ensureUiLabels(sessionLang, api.translateUi),
            translateMessagesBatch(loaded.state.messages, sessionLang, msgCacheRef.current),
          ]);

          seedHandledOutcomes(localizedMsgs);
          setLanguage(sessionLang);
          setLabels(resolvedLabels);
          safeStorageSet(LANG_STORAGE_KEY, sessionLang);
          setSession(loaded.state.session);
          setGoals(
            loaded.nextVault.goals.length > 0 ? loaded.nextVault.goals : loaded.state.goals
          );
          setMessages(localizedMsgs);
          setVault(loaded.nextVault);
          setChecklist(loaded.checklist);
          setCutoffAt(loaded.cutoffAt);
          if (loaded.workspacesRes) {
            setWorkspaces(loaded.workspacesRes.workspaces);
            setWallet(loaded.workspacesRes.wallet);
          } else {
            setWorkspaces([]);
            setWallet(buildFallbackWallet(loaded.state.session));
          }
          return;
        } catch (err) {
          if (
            err instanceof ApiError &&
            (err.statusCode === 404 ||
              err.code === 'SESSION_NOT_FOUND' ||
              err.code === 'NOT_FOUND')
          ) {
            safeStorageRemove(SESSION_STORAGE_KEY);
            sid = null;
          } else {
            throw err;
          }
        }
      }

      const existing = await api.listWorkspaces(ownerId);
      if (existing.workspaces.length > 0) {
        const firstId = existing.workspaces[0].id;
        safeStorageSet(SESSION_STORAGE_KEY, firstId);
        const [state, nextVault, checklistRes] = await Promise.all([
          api.getSessionState(firstId),
          api.getVault(firstId),
          api.getChecklist(firstId).catch(() => null),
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

        seedHandledOutcomes(localizedMsgs);
        setLanguage(sessionLang);
        setLabels(resolvedLabels);
        safeStorageSet(LANG_STORAGE_KEY, sessionLang);
        setSession(state.session);
        setGoals(nextVault.goals.length > 0 ? nextVault.goals : state.goals);
        setMessages(localizedMsgs);
        setVault(nextVault);
        setChecklist(checklistRes?.items ?? state.checklist ?? []);
        setCutoffAt(checklistRes?.cutoffAt ?? state.cutoffAt ?? state.session.cutoffAt ?? null);
        setWorkspaces(existing.workspaces);
        setWallet(existing.wallet);
        return;
      }

      const [resolvedLabels, created] = await Promise.all([
        ensureUiLabels(initialLang, api.translateUi),
        api.createSession({ preferredLanguage: initialLang, ownerId }),
      ]);
      safeStorageSet(SESSION_STORAGE_KEY, created.id);
      const [state, nextVault, refreshedWorkspaces, checklistRes] = await Promise.all([
        api.getSessionState(created.id),
        api.getVault(created.id),
        api.listWorkspaces(ownerId),
        api.getChecklist(created.id).catch(() => null),
      ]);

      seedHandledOutcomes(state.messages);
      setLanguage(initialLang);
      setLabels(resolvedLabels);
      safeStorageSet(LANG_STORAGE_KEY, initialLang);
      setSession(state.session);
      setGoals(nextVault.goals.length > 0 ? nextVault.goals : state.goals);
      setMessages(state.messages);
      setVault(nextVault);
      setChecklist(checklistRes?.items ?? state.checklist ?? []);
      setCutoffAt(checklistRes?.cutoffAt ?? state.cutoffAt ?? state.session.cutoffAt ?? null);
      setWorkspaces(refreshedWorkspaces.workspaces);
      setWallet(refreshedWorkspaces.wallet);
    } catch {
      setBootError(true);
    } finally {
      setBootLoading(false);
    }
  }, [loadWorkspacePayload]);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  const executeLanguageSwitch = async (nextLang: LanguageCode) => {
    setSwitchingToLang(nextLang);
    setSwitchError(false);
    try {
      const [nextLabels, nextMessages] = await Promise.all([
        ensureUiLabels(nextLang, api.translateUi),
        translateMessagesBatch(messages, nextLang, msgCacheRef.current),
      ]);

      if (session) {
        const currentOwner = ownerIdRef.current || getOrCreateOwnerId();
        const updatedSession = await api.updateLanguage(session.id, nextLang);
        const [nextState, nextVault, nextChecklist, nextWorkspaces, nextProgress] =
          await Promise.all([
            api.getSessionState(session.id),
            api.getVault(session.id),
            api.getChecklist(session.id).catch(() => null),
            api.listWorkspaces(currentOwner).catch(() => null),
            api.getProgress(session.id, '').catch(() => null),
          ]);

        const rawGoals = nextVault.goals.length > 0 ? nextVault.goals : nextState.goals;
        const rawChecklist = nextChecklist?.items ?? nextState.checklist ?? [];
        const localizedEntities = await localizeEntityStrings(nextLang, msgCacheRef.current, {
          goals: rawGoals,
          vault: nextVault,
          checklist: rawChecklist,
          workspaces: nextWorkspaces?.workspaces ?? [],
          progressCards: nextProgress?.cards ?? null,
        });

        // Atomic swap only once translations and refreshed translated server entities all succeed
        setLabels(nextLabels);
        setLanguage(nextLang);
        setMessages(nextMessages);
        setSession(nextState.session ?? updatedSession);
        setGoals(localizedEntities.goals);
        setVault(localizedEntities.vault);
        setChecklist(localizedEntities.checklist);
        setCutoffAt(
          nextChecklist?.cutoffAt ??
            nextState.cutoffAt ??
            nextState.session.cutoffAt ??
            null
        );
        if (nextWorkspaces) {
          setWorkspaces(localizedEntities.workspaces);
          setWallet(nextWorkspaces.wallet);
        }
        if (localizedEntities.progressCards) setProgressCards(localizedEntities.progressCards);
      } else {
        setLabels(nextLabels);
        setLanguage(nextLang);
        setMessages(nextMessages);
      }

      safeStorageSet(LANG_STORAGE_KEY, nextLang);
      syncDocumentLang(nextLang);
      setSwitchingToLang(null);
      setActionError(null);
    } catch {
      // Keep previous language UI intact underneath until user retries or cancels
      setSwitchError(true);
    }
  };

  const handleSelectWorkspace = async (workspaceId: string) => {
    if (workspaceId === session?.id || switchingWorkspaceId || creatingWorkspace) return;
    const reqId = ++workspaceReqSeqRef.current;
    const ownerId = ownerIdRef.current || getOrCreateOwnerId();
    setSwitchingWorkspaceId(workspaceId);
    setActionError(null);
    try {
      const [state, nextVault, checklistRes, workspacesRes] = await Promise.all([
        api.getSessionState(workspaceId),
        api.getVault(workspaceId),
        api.getChecklist(workspaceId).catch(() => null),
        api.listWorkspaces(ownerId).catch(() => null),
      ]);
      const targetLang = isSupportedLanguage(state.session.preferredLanguage)
        ? state.session.preferredLanguage
        : language;
      const [resolvedLabels, localizedMsgs] = await Promise.all([
        ensureUiLabels(targetLang, api.translateUi),
        translateMessagesBatch(state.messages, targetLang, msgCacheRef.current),
      ]);

      if (workspaceReqSeqRef.current !== reqId) return;

      resetWorkspaceEphemeralState();
      seedHandledOutcomes(localizedMsgs);
      safeStorageSet(SESSION_STORAGE_KEY, workspaceId);
      safeStorageSet(LANG_STORAGE_KEY, targetLang);
      syncDocumentLang(targetLang);
      setLanguage(targetLang);
      setLabels(resolvedLabels);
      setSession(state.session);
      setGoals(nextVault.goals.length > 0 ? nextVault.goals : state.goals);
      setMessages(localizedMsgs);
      setVault(nextVault);
      setChecklist(checklistRes?.items ?? state.checklist ?? []);
      setCutoffAt(checklistRes?.cutoffAt ?? state.cutoffAt ?? state.session.cutoffAt ?? null);
      if (workspacesRes) {
        setWorkspaces(workspacesRes.workspaces);
        setWallet(workspacesRes.wallet);
      }
    } catch (err) {
      if (workspaceReqSeqRef.current === reqId) {
        setActionError(formatErr(err));
      }
    } finally {
      if (workspaceReqSeqRef.current === reqId) {
        setSwitchingWorkspaceId(null);
      }
    }
  };

  const handleCreateWorkspace = async () => {
    if (creatingWorkspace || switchingWorkspaceId) return;
    const reqId = ++workspaceReqSeqRef.current;
    const ownerId = ownerIdRef.current || getOrCreateOwnerId();
    setCreatingWorkspace(true);
    setActionError(null);
    try {
      const created = await api.createSession({ preferredLanguage: language, ownerId });
      const [state, nextVault, workspacesRes, checklistRes] = await Promise.all([
        api.getSessionState(created.id),
        api.getVault(created.id),
        api.listWorkspaces(ownerId),
        api.getChecklist(created.id).catch(() => null),
      ]);

      if (workspaceReqSeqRef.current !== reqId) return;

      resetWorkspaceEphemeralState();
      seedHandledOutcomes(state.messages);
      safeStorageSet(SESSION_STORAGE_KEY, created.id);
      setSession(state.session);
      setGoals(nextVault.goals.length > 0 ? nextVault.goals : state.goals);
      setMessages(state.messages);
      setVault(nextVault);
      setChecklist(checklistRes?.items ?? state.checklist ?? []);
      setCutoffAt(checklistRes?.cutoffAt ?? state.cutoffAt ?? state.session.cutoffAt ?? null);
      setWorkspaces(workspacesRes.workspaces);
      setWallet(workspacesRes.wallet);
    } catch (err) {
      if (workspaceReqSeqRef.current === reqId) {
        setActionError(formatErr(err));
      }
    } finally {
      if (workspaceReqSeqRef.current === reqId) {
        setCreatingWorkspace(false);
      }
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

  const handleOpenComposerCamera = () => {
    const goalId = activeTarget?.goal.id ?? null;
    if (!goalId) {
      setActionError(proofBlockedHint ?? labels?.settledHint ?? '');
      return;
    }
    setCameraTarget({ mode: 'new_proof', goalId });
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
          className="flex w-full max-w-[360px] flex-col items-center px-6 py-8 text-center"
        >
          <span className="rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11.5px] font-medium text-[var(--ink-secondary)] shadow-[var(--shadow-pill)]">
            {splashNative}
          </span>

          <div className="mt-7">
            <Bahi state={bootError ? 'sleepy' : 'waking'} size={96} showAura interactive={!bootError} />
          </div>

          <h1 className="mt-5 leading-none">
            <BrandWordmark size="loader" />
          </h1>

          {statusCopy && (
            <p className="mt-2.5 max-w-[28ch] text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
              {statusCopy}
            </p>
          )}

          {bootError && (
            <button
              type="button"
              onClick={() => void bootstrapSession()}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-primary-hover)]"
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
  const activeWorkspaceTitle =
    activeGoals[0]?.title ??
    displayedWorkspaces.find((w) => w.id === session?.id)?.title ??
    activeLabels.newGoalSession;
  const checklistDone = checklist.filter((item) => item.status === 'verified').length;
  const checklistTotal = checklist.length;
  const mobileCountdown = formatCountdown(cutoffAt ?? session?.cutoffAt, nowMs);

  const sidebarSharedProps = {
    bahiState,
    statusLine: bahiStatusLine,
    hasActiveGoal: activeGoals.length > 0,
    hasFundedGoal: fundedGoals.length > 0,
    mood,
    labels: activeLabels,
    wallet,
    workspaces: displayedWorkspaces,
    activeWorkspaceId: session?.id ?? null,
    creatingWorkspace,
    switchingWorkspaceId,
    nowMs,
    onFillPrompt: fillComposer,
    onSelectWorkspace: (workspaceId: string) => void handleSelectWorkspace(workspaceId),
    onCreateWorkspace: () => void handleCreateWorkspace(),
  };

  const executionSharedProps = {
    session,
    activeGoals,
    fundedGoals,
    checklist,
    envelopes: vault?.envelopes ?? [],
    bahiState,
    cutoffAt,
    nowMs,
    proofBlockedHint,
    labels: activeLabels,
    onTriggerProof: () => setProofTriggerSeq((s) => s + 1),
    onFillPrompt: fillComposer,
    onOpenVault: (trigger: HTMLButtonElement) => {
      drawerOpenerRef.current = trigger;
      setVaultOpen(true);
      if (session) void refreshVault(session.id);
    },
    onOpenNotes: (trigger: HTMLButtonElement) => {
      drawerOpenerRef.current = trigger;
      setProgressOpen(true);
    },
  };

  return (
    <div className="relative flex h-dvh w-full flex-col bg-[var(--bg-canvas)]">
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
        activeGoalTitle={activeGoals[0]?.title ?? null}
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

      <div className="relative flex min-h-0 w-full flex-1">
        {/* LEFT: Commitment Portfolio Rail (aside #1) */}
        <WorkspaceSidebar {...sidebarSharedProps} />

        {/* CENTER: Bento Mission Control Board (aside #2 — Hero Stage on Desktop!) */}
        <ExecutionPane {...executionSharedProps} />

        {/* RIGHT: Docked Bhai Coach Co-pilot (Full-width on mobile/tablet, docked rail on xl+) */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg-rail)] xl:w-[376px] xl:flex-none xl:border-l xl:border-[var(--border-hairline)] 2xl:w-[408px]">
          {/* Slim Coach bar on xl+ desktop */}
          <div className="hidden shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 xl:flex">
            <div className="flex items-center gap-2">
              <Bahi state={bahiState} size={20} />
              <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
                {activeLabels.bahiName}
              </span>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  sendingChat || pendingProgress
                    ? 'bg-[var(--accent-primary)] animate-pulse-soft'
                    : 'bg-[var(--state-verified)]'
                }`}
              />
            </div>
            <span className="truncate text-[11.5px] text-[var(--ink-muted)] max-w-[180px]">
              {activeLabels.askBahiBtn}
            </span>
          </div>

          {/* Mobile / tablet quick triggers for Goal Sessions & Bento Mission Board */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 sm:px-4 xl:hidden">
            <button
              type="button"
              onClick={(e) => {
                drawerOpenerRef.current = e.currentTarget;
                setWorkspaceDrawerOpen(true);
              }}
              aria-label={activeLabels.goalSessions}
              className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 text-left text-[12.5px] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--bg-elevated)] lg:hidden"
            >
              <FolderKanban className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <span className="truncate">{activeWorkspaceTitle}</span>
              <span className="tabular-nums shrink-0 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]">
                {displayedWorkspaces.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                drawerOpenerRef.current = e.currentTarget;
                setExecutionDrawerOpen(true);
              }}
              aria-label={activeLabels.todaysChecklist}
              className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 text-[12.5px] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--bg-elevated)] xl:hidden"
            >
              <CheckSquare className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <span className="tabular-nums">
                {checklistTotal > 0 ? `${checklistDone}/${checklistTotal}` : activeLabels.todaysChecklist}
              </span>
              {mobileCountdown && (
                <span className="font-mono-tabular hidden items-center gap-1 text-[11px] text-[var(--ink-muted)] sm:inline-flex">
                  <Clock className="h-3 w-3" />
                  <span>{mobileCountdown}</span>
                </span>
              )}
            </button>
          </div>

          {apiError && (
            <div
              role="alert"
              className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-[var(--state-danger)]/25 bg-[var(--state-danger-bg)] px-4 py-2.5 text-[13px] text-[var(--state-danger)] sm:mx-4"
            >
              <span className="flex items-center gap-2">
                <Bahi state="sleepy" size={24} />
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </span>
              <button
                type="button"
                onClick={() => void bootstrapSession()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-1 text-[12px] font-semibold text-[var(--state-danger)] shadow-[var(--shadow-pill)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{activeLabels.retry}</span>
              </button>
            </div>
          )}

          {actionError && !apiError && (
            <div
              role="alert"
              className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-[var(--state-warn)]/25 bg-[var(--state-warn-bg)] px-4 py-2.5 text-[13px] text-[var(--state-warn)] sm:mx-4"
            >
              <span className="flex items-center gap-2">
                <Bahi state="sleepy" size={22} />
                <span>{actionError}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label={activeLabels.cancel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]/50"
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
              onPrefillText: fillComposer,
              onRecordingChange: setCardRecording,
              onAudioPlayingChange: setAudioPlaying,
            }}
          />

          <ChatComposer
            disabled={!session || bootLoading || switchingToLang !== null}
            busy={sendingChat || pendingProgress !== null}
            language={language}
            labels={activeLabels}
            activeTarget={activeTarget}
            hasActiveGoals={activeGoals.length > 0}
            proofBlockedHint={proofBlockedHint}
            prefillRequest={prefillRequest}
            proofTriggerSeq={proofTriggerSeq}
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
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)]/92 px-6 text-center backdrop-blur-sm"
            >
              <Bahi state={switchError ? 'sleepy' : 'waking'} size={80} showAura />
              <span className="font-display text-[24px] font-semibold tracking-[-0.015em] text-[var(--accent-primary)]">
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
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void executeLanguageSwitch(switchingToLang)}
                    aria-label={activeLabels.retry}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-[13.5px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-primary-hover)]"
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
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[var(--bg-elevated)] px-4 text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <WorkspaceDrawer
        open={workspaceDrawerOpen}
        onClose={() => {
          setWorkspaceDrawerOpen(false);
          drawerOpenerRef.current?.focus();
        }}
        {...sidebarSharedProps}
      />

      <ExecutionDrawer
        open={executionDrawerOpen}
        onClose={() => {
          setExecutionDrawerOpen(false);
          drawerOpenerRef.current?.focus();
        }}
        {...executionSharedProps}
      />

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
        onNewWorkspace={() => void handleCreateWorkspace()}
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
