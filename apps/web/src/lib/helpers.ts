import { ApiError } from './api';
import type { UiLabelKey, UiLabels } from './i18n';
import type {
  CardPayload,
  ChatMessage,
  EnvelopeDto,
  GoalDto,
  LanguageCode,
  ProcrastinationType,
  SessionDto,
  WalletDto,
} from './types';

export type ColdStartKind = 'proof' | 'retake' | 'followup' | 'first_step' | 'voice';

export function getPendingLabelKey(kind: ColdStartKind): UiLabelKey {
  switch (kind) {
    case 'proof':
      return 'pendingProof';
    case 'retake':
      return 'pendingRetake';
    case 'followup':
      return 'pendingFollowup';
    case 'first_step':
      return 'pendingFirstStep';
    case 'voice':
      return 'pendingVoice';
  }
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const SKIP_CARD_KEYS = new Set([
  'id',
  'sessionId',
  'goalId',
  'envelopeId',
  'submissionId',
  'proofId',
  'audioUrl',
  'cardType',
  'mode',
  'key',
  'status',
  'verdict',
  'procrastinationType',
  'category',
  'type',
  'ref',
  'hash',
  'entryHash',
  'prevHash',
  'language',
  'createdAt',
  'dateIst',
  'cutoffAt',
  'nextCutoffAt',
  'updatedAt',
  'ownerId',
]);

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimeIst(iso: string, locale = 'en-IN'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const fmtLocale = locale === 'od-IN' ? 'or-IN' : locale;
  return new Intl.DateTimeFormat(fmtLocale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatDateIst(iso: string, locale = 'en-IN'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const fmtLocale = locale === 'od-IN' ? 'or-IN' : locale;
  return new Intl.DateTimeFormat(fmtLocale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

/** Matches backend 03:00 AM IST business-day cutoff. */
export function istDateKey(at: Date = new Date()): string {
  const shifted = new Date(at.getTime() + (330 - 180) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

const OWNER_STORAGE_KEY = 'pakkakar_owner_id';
let fallbackOwnerId: string | null = null;

function generateUuidV4Fallback(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `owner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateOwnerId(): string {
  const existing = safeStorageGet(OWNER_STORAGE_KEY)?.trim();
  if (existing && existing.length >= 8) {
    fallbackOwnerId = existing;
    return existing;
  }
  if (!fallbackOwnerId) {
    fallbackOwnerId = generateUuidV4Fallback();
  }
  safeStorageSet(OWNER_STORAGE_KEY, fallbackOwnerId);
  return fallbackOwnerId;
}

export function buildFallbackWallet(session: SessionDto | null): WalletDto {
  if (!session) {
    return { allocatedInr: 0, lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 };
  }
  return {
    allocatedInr:
      session.depositInr ??
      session.vaultLockedInr + session.vaultUnlockedInr + session.vaultForfeitedInr,
    lockedInr: session.vaultLockedInr,
    unlockedInr: session.vaultUnlockedInr,
    forfeitedInr: session.vaultForfeitedInr,
  };
}

export function formatCountdown(
  targetIso: string | null | undefined,
  nowMs: number = Date.now()
): string | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) return null;
  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(remainingSec / 3600);
  const minutes = Math.floor((remainingSec % 3600) / 60);
  const seconds = remainingSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function needsLocaleTranslation(
  text: string | null | undefined,
  targetLang: LanguageCode
): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (targetLang === 'en-IN') {
    return /[\u0900-\u0DFF]/.test(trimmed);
  }
  return /[A-Za-z]/.test(trimmed) && !/[\u0900-\u0DFF]/.test(trimmed);
}

export interface FundedGoalOption {
  goal: GoalDto;
  envelope: EnvelopeDto;
}

export function getFundedGoals(
  goals: readonly GoalDto[],
  envelopes: readonly EnvelopeDto[],
  at: Date = new Date()
): FundedGoalOption[] {
  const today = istDateKey(at);
  const todayLockedByGoal = new Map<string, EnvelopeDto>();
  for (const env of envelopes) {
    if (
      env.kind === 'daily' &&
      env.status === 'locked' &&
      env.amountInr > 0 &&
      env.dateIst === today &&
      env.goalId
    ) {
      todayLockedByGoal.set(env.goalId, env);
    }
  }
  const funded: FundedGoalOption[] = [];
  for (const goal of goals) {
    if (goal.status !== 'active') continue;
    const envelope = todayLockedByGoal.get(goal.id);
    if (envelope) funded.push({ goal, envelope });
  }
  return funded;
}

export function formatProcrastinationType(
  type: ProcrastinationType | null | undefined,
  labels?: Pick<
    UiLabels,
    | 'patternBlankPage'
    | 'patternOverwhelm'
    | 'patternDistraction'
    | 'patternPerfectionism'
    | 'patternPending'
  >
): string {
  switch (type) {
    case 'blank_page_freeze':
      return labels?.patternBlankPage ?? 'Blank-page freeze';
    case 'overwhelm':
      return labels?.patternOverwhelm ?? 'Overwhelm';
    case 'distraction_loop':
      return labels?.patternDistraction ?? 'Distraction loop';
    case 'perfectionism':
      return labels?.patternPerfectionism ?? 'Perfectionism';
    default:
      return labels?.patternPending ?? 'Pending diagnosis';
  }
}

export function extractBase64FromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export function validateUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>
):
  | { ok: true; kind: 'image' | 'pdf'; mimeType: string }
  | { ok: false; error: string; errorKey: UiLabelKey } {
  const mime = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();

  const isPdf = mime === 'application/pdf' || (!mime && lowerName.endsWith('.pdf'));
  if (isPdf) {
    if (file.size === 0) {
      return { ok: false, error: 'Selected PDF is empty.', errorKey: 'errFileEmptyPdf' };
    }
    if (file.size > MAX_PDF_BYTES) {
      return {
        ok: false,
        error: 'PDF exceeds 10 MB limit. Upload a smaller chapter or extract.',
        errorKey: 'errPdfTooBig',
      };
    }
    return { ok: true, kind: 'pdf', mimeType: 'application/pdf' };
  }

  const inferredImageMime =
    ALLOWED_IMAGE_TYPES.has(mime)
      ? mime
      : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
        ? 'image/jpeg'
        : lowerName.endsWith('.png')
          ? 'image/png'
          : lowerName.endsWith('.webp')
            ? 'image/webp'
            : null;

  if (inferredImageMime) {
    if (file.size === 0) {
      return { ok: false, error: 'Selected image is empty.', errorKey: 'errImageEmpty' };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        error: 'Image exceeds 8 MB limit. Please compress or retake.',
        errorKey: 'errImageTooBig',
      };
    }
    return { ok: true, kind: 'image', mimeType: inferredImageMime };
  }

  return {
    ok: false,
    error: 'Unsupported file. Upload a JPG, PNG, WebP photo or a PDF document.',
    errorKey: 'errUnsupportedFile',
  };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to encode file as base64.'));
        return;
      }
      resolve(extractBase64FromDataUrl(reader.result));
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read error.'));
    reader.readAsDataURL(blob);
  });
}

export function isTranslatableCardString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (text.length < 2) return false;
  if (/^(https?:\/\/|\/api\/)/i.test(text)) return false;
  if (/^[a-f0-9]{16,}$/i.test(text)) return false;
  if (/^[a-z0-9_-]+$/i.test(text) && !/[A-Z]/.test(text) && !text.includes(' ')) return false;
  if (/^[\d\s%.,:+-]+$/.test(text)) return false;
  if (/^PK-[A-Z0-9]+$/i.test(text)) return false;
  return true;
}

function collectPayloadStrings(value: unknown, key: string | null, out: Set<string>): void {
  if (typeof value === 'string') {
    if ((!key || !SKIP_CARD_KEYS.has(key)) && isTranslatableCardString(value)) {
      const trimmed = value.trim();
      if (trimmed.length <= 1000) out.add(trimmed);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectPayloadStrings(item, key, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      collectPayloadStrings(child, childKey, out);
    }
  }
}

function applyPayloadStrings(
  value: unknown,
  key: string | null,
  sourceLang: string,
  targetLang: LanguageCode,
  cache: ReadonlyMap<string, string>
): unknown {
  if (typeof value === 'string') {
    if ((!key || !SKIP_CARD_KEYS.has(key)) && isTranslatableCardString(value)) {
      const trimmed = value.trim();
      return cache.get(translationCacheKey(sourceLang, targetLang, trimmed)) ?? value;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => applyPayloadStrings(item, key, sourceLang, targetLang, cache));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      out[childKey] = applyPayloadStrings(child, childKey, sourceLang, targetLang, cache);
    }
    return out;
  }
  return value;
}

export function translationCacheKey(
  sourceLang: string,
  targetLang: LanguageCode,
  text: string
): string {
  return `${sourceLang}::${targetLang}::${text}`;
}

export function collectTranslatableStringsBySource(
  messages: readonly ChatMessage[],
  targetLang: LanguageCode
): Map<string, string[]> {
  const grouped = new Map<string, Set<string>>();

  for (const message of messages) {
    const sourceLang = message.language || 'en-IN';
    if (sourceLang === targetLang) continue;

    let set = grouped.get(sourceLang);
    if (!set) {
      set = new Set<string>();
      grouped.set(sourceLang, set);
    }

    if (isTranslatableCardString(message.text)) {
      const trimmed = message.text.trim();
      if (trimmed.length <= 1000) set.add(trimmed);
    }
    if (message.cardPayload) {
      collectPayloadStrings(message.cardPayload, null, set);
    }
    if (Array.isArray(message.suggestions)) {
      for (const s of message.suggestions) {
        if (isTranslatableCardString(s)) {
          const trimmed = s.trim();
          if (trimmed.length <= 1000) set.add(trimmed);
        }
      }
    }
  }

  const out = new Map<string, string[]>();
  for (const [src, set] of grouped.entries()) {
    if (set.size > 0) out.set(src, Array.from(set));
  }
  return out;
}

export function applyMessageTranslations(
  message: ChatMessage,
  targetLang: LanguageCode,
  cache: ReadonlyMap<string, string>
): ChatMessage {
  const sourceLang = message.language || 'en-IN';
  if (sourceLang === targetLang) return message;

  const trimmedText = message.text.trim();
  const translatedText = isTranslatableCardString(message.text)
    ? cache.get(translationCacheKey(sourceLang, targetLang, trimmedText)) ?? message.text
    : message.text;

  const translatedPayload = message.cardPayload
    ? (applyPayloadStrings(
        message.cardPayload,
        null,
        sourceLang,
        targetLang,
        cache
      ) as CardPayload)
    : null;

  const translatedSuggestions = Array.isArray(message.suggestions)
    ? message.suggestions.map((s) =>
        isTranslatableCardString(s)
          ? cache.get(translationCacheKey(sourceLang, targetLang, s.trim())) ?? s
          : s
      )
    : undefined;

  return {
    ...message,
    language: targetLang,
    text: translatedText,
    cardPayload: translatedPayload,
    ...(translatedSuggestions ? { suggestions: translatedSuggestions } : {}),
  };
}

export function localizeAppError(
  err: unknown,
  language: LanguageCode,
  labels: Pick<
    UiLabels,
    | 'errConnectApi'
    | 'errValidation'
    | 'errNotFound'
    | 'errInvalidState'
    | 'errDuplicate'
    | 'errRateLimited'
    | 'errAiUnavailable'
    | 'errInternal'
  >
): string {
  if (err instanceof ApiError) {
    const cleanEnglishMsg =
      language === 'en-IN' &&
      err.message &&
      !/unreadable|unexpected server response|failed to fetch/i.test(err.message);

    switch (err.code) {
      case 'VALIDATION_FAILED':
        return cleanEnglishMsg ? err.message : labels.errValidation;
      case 'NOT_FOUND':
      case 'SESSION_NOT_FOUND':
      case 'GOAL_NOT_FOUND':
      case 'PROOF_NOT_FOUND':
      case 'ENVELOPE_NOT_FOUND':
        return labels.errNotFound;
      case 'INVALID_STATE':
        return cleanEnglishMsg ? err.message : labels.errInvalidState;
      case 'DUPLICATE_RESOURCE':
        return labels.errDuplicate;
      case 'RATE_LIMITED':
        return labels.errRateLimited;
      case 'SARVAM_UNAVAILABLE':
      case 'PROVIDER_UNAVAILABLE':
        return labels.errAiUnavailable;
      case 'NETWORK_UNAVAILABLE':
        return labels.errConnectApi;
      default:
        return labels.errInternal;
    }
  }
  return labels.errConnectApi;
}

export async function withTransientRetry<T>(
  work: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await work();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const status =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : 0;
      const retryable = status === 429 || status === 502 || status === 503 || status === 504;
      if (!retryable || /exhausted/i.test(msg) || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error('Request failed.');
}

export function safeStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access or quota failures
  }
}

export function safeStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access failures
  }
}

export function trapDialogTabFocus(
  dialogEl: HTMLElement | null,
  event: KeyboardEvent
): void {
  if (event.key !== 'Tab' || !dialogEl) return;
  const focusables = Array.from(
    dialogEl.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);

  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (event.shiftKey) {
    if (!active || active === first || !dialogEl.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (!active || active === last || !dialogEl.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}
