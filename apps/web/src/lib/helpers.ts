import type {
  ChatMessage,
  DiagnosisCardPayload,
  DownscaleCardPayload,
  EnvelopeDto,
  FirstStepCardPayload,
  GoalDto,
  LanguageCode,
  ProcrastinationType,
  ProofRequestCardPayload,
  RecalibrateCardPayload,
  VerificationResultCardPayload,
} from './types';

export type ColdStartKind = 'proof' | 'retake' | 'followup' | 'first_step' | 'voice';

export const COLD_START_STEPS: Record<ColdStartKind, readonly string[]> = {
  proof: [
    'Checking image uniqueness...',
    'Reading handwritten notes...',
    'Cross-checking task details...',
    'Calculating Prism score...',
  ],
  retake: [
    'Checking fresh photo uniqueness...',
    'Verifying live scene authenticity...',
    'Calculating Prism verdict...',
  ],
  followup: [
    'Reviewing your explanation...',
    'Fusing verification signals...',
    'Calculating Prism verdict...',
  ],
  first_step: [
    'Reading PDF...',
    'Drafting micro-steps...',
    'Preparing audio brief...',
  ],
  voice: [
    'Uploading voice note...',
    'Transcribing with Saaras v4...',
  ],
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimeIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatDateIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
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

export function formatProcrastinationType(type: ProcrastinationType | null | undefined): string {
  switch (type) {
    case 'blank_page_freeze':
      return 'Blank-page freeze';
    case 'overwhelm':
      return 'Overwhelm';
    case 'distraction_loop':
      return 'Distraction loop';
    case 'perfectionism':
      return 'Perfectionism';
    default:
      return 'Pending diagnosis';
  }
}

export function extractBase64FromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export function validateUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): { ok: true; kind: 'image' | 'pdf'; mimeType: string } | { ok: false; error: string } {
  const mime = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();

  const isPdf = mime === 'application/pdf' || (!mime && lowerName.endsWith('.pdf'));
  if (isPdf) {
    if (file.size === 0) return { ok: false, error: 'Selected PDF is empty.' };
    if (file.size > MAX_PDF_BYTES) {
      return { ok: false, error: 'PDF exceeds 10 MB limit. Upload a smaller chapter or extract.' };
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
    if (file.size === 0) return { ok: false, error: 'Selected image is empty.' };
    if (file.size > MAX_IMAGE_BYTES) {
      return { ok: false, error: 'Image exceeds 8 MB limit. Please compress or retake.' };
    }
    return { ok: true, kind: 'image', mimeType: inferredImageMime };
  }

  return {
    ok: false,
    error: 'Unsupported file. Upload a JPG, PNG, WebP photo or a PDF document.',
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

export function translationCacheKey(lang: LanguageCode, text: string): string {
  return `${lang}::${text}`;
}

export function collectTranslatableStrings(messages: ChatMessage[]): string[] {
  const unique = new Set<string>();
  const add = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (trimmed) unique.add(trimmed);
  };

  for (const message of messages) {
    if (message.role !== 'assistant') continue;
    add(message.text);
    if (!message.cardType || !message.cardPayload) continue;

    switch (message.cardType) {
      case 'diagnosis': {
        const p = message.cardPayload as DiagnosisCardPayload;
        add(p.title);
        add(p.summary);
        add(p.dailyBehavior);
        break;
      }
      case 'first_step': {
        const p = message.cardPayload as FirstStepCardPayload;
        add(p.goalTitle);
        add(p.extractedSummary);
        add(p.briefScript);
        p.steps.forEach((s) => add(s.title));
        break;
      }
      case 'downscale': {
        const p = message.cardPayload as DownscaleCardPayload;
        add(p.originalGoal);
        add(p.miniGoal);
        add(p.reason);
        break;
      }
      case 'proof_request': {
        const p = message.cardPayload as ProofRequestCardPayload;
        add(p.question);
        add(p.instruction);
        break;
      }
      case 'verification_result': {
        const p = message.cardPayload as VerificationResultCardPayload;
        add(p.title);
        add(p.reason);
        p.steps.forEach((s) => {
          add(s.label);
          add(s.detail);
        });
        break;
      }
      case 'recalibrate': {
        const p = message.cardPayload as RecalibrateCardPayload;
        add(p.title);
        add(p.message);
        p.options.forEach((o) => {
          add(o.label);
          add(o.description);
        });
        break;
      }
    }
  }

  return Array.from(unique);
}

export function applyTranslations(
  message: ChatMessage,
  lang: LanguageCode,
  cache: ReadonlyMap<string, string>
): ChatMessage {
  if (lang === 'en-IN' || message.role !== 'assistant') return message;

  const tr = (text: string): string => {
    const trimmed = text.trim();
    if (!trimmed) return text;
    return cache.get(translationCacheKey(lang, trimmed)) ?? text;
  };

  let translatedPayload = message.cardPayload;
  if (message.cardType && message.cardPayload) {
    switch (message.cardType) {
      case 'diagnosis': {
        const p = message.cardPayload as DiagnosisCardPayload;
        translatedPayload = {
          ...p,
          title: tr(p.title),
          summary: tr(p.summary),
          dailyBehavior: tr(p.dailyBehavior),
        };
        break;
      }
      case 'first_step': {
        const p = message.cardPayload as FirstStepCardPayload;
        translatedPayload = {
          ...p,
          goalTitle: tr(p.goalTitle),
          extractedSummary: tr(p.extractedSummary),
          briefScript: tr(p.briefScript),
          steps: p.steps.map((s) => ({ ...s, title: tr(s.title) })),
        };
        break;
      }
      case 'downscale': {
        const p = message.cardPayload as DownscaleCardPayload;
        translatedPayload = {
          ...p,
          originalGoal: tr(p.originalGoal),
          miniGoal: tr(p.miniGoal),
          reason: tr(p.reason),
        };
        break;
      }
      case 'proof_request': {
        const p = message.cardPayload as ProofRequestCardPayload;
        translatedPayload = {
          ...p,
          question: tr(p.question),
          instruction: tr(p.instruction),
        };
        break;
      }
      case 'verification_result': {
        const p = message.cardPayload as VerificationResultCardPayload;
        translatedPayload = {
          ...p,
          title: tr(p.title),
          reason: tr(p.reason),
          steps: p.steps.map((s) => ({
            ...s,
            label: tr(s.label),
            detail: tr(s.detail),
          })),
        };
        break;
      }
      case 'recalibrate': {
        const p = message.cardPayload as RecalibrateCardPayload;
        translatedPayload = {
          ...p,
          title: tr(p.title),
          message: tr(p.message),
          options: p.options.map((o) => ({
            ...o,
            label: tr(o.label),
            description: tr(o.description),
          })),
        };
        break;
      }
    }
  }

  return {
    ...message,
    text: tr(message.text),
    cardPayload: translatedPayload,
  };
}
