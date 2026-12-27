import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppException } from '../common/errors/app.exception';
import { parseJsonObject } from './json';
import {
  mockAnalyzeMessage,
  mockAnalyzeOnboarding,
  mockClef,
  mockDocumentText,
  mockFirstStep,
  mockFollowupQuestion,
  mockOverloadCheck,
  mockPrismVerdict,
  mockToneWav,
  mockTranscribe,
} from './sarvam.mock';
import {
  ChatIntent,
  ClefResult,
  DiagnosisResult,
  FirstStepPlan,
  GoalExtraction,
  MessageAnalysis,
  MessageAnalysisInput,
  OnboardingTurnResult,
  OverloadResult,
  PrismInput,
  PrismVerdictResult,
  TranscribeResult,
  TtsResult,
} from './sarvam.types';

type ChatMessageInput = { role: 'system' | 'user' | 'assistant'; content: string };

const CHAT_MODEL = 'sarvam-105b-conversations';
const PRISM_MODEL = 'sarvam-prism';
const CLEF_MODEL = 'clef';
const STT_MODEL = 'saaras:v4';
const TTS_MODEL = 'bulbul:v4-flash';
const TRANSLATE_MODEL = 'mayura:v1';
const GOAL_CATEGORIES = ['reading', 'cleaning', 'fitness', 'study', 'custom'];
const PROCRASTINATION_TYPES = ['blank_page_freeze', 'overwhelm', 'distraction_loop', 'perfectionism'];
const CHAT_INTENTS: ChatIntent[] = ['excuse', 'stuck', 'goal_change', 'general', 'proof_help', 'gibberish', 'off_topic'];

const LANGUAGE_NAMES: Record<string, string> = {
  'hi-IN': 'Hindi in Devanagari script',
  'mr-IN': 'Marathi in Devanagari script',
  'ta-IN': 'Tamil in Tamil script',
  'te-IN': 'Telugu in Telugu script',
  'bn-IN': 'Bengali in Bengali script',
  'gu-IN': 'Gujarati in Gujarati script',
  'kn-IN': 'Kannada in Kannada script',
  'ml-IN': 'Malayalam in Malayalam script',
  'pa-IN': 'Punjabi in Gurmukhi script',
  'od-IN': 'Odia in Odia script',
  'en-IN': 'English',
};

export function languageRule(language: string): string {
  if (language === 'en-IN') return 'Write every user-facing string in clear simple English.';
  const name = LANGUAGE_NAMES[language] ?? 'the selected Indian language';
  const languageName = name.split(' in ')[0];
  return `Write EVERY user-facing string strictly in ${name}. Do not write English sentences or romanized text (only brand name PakkaKar, JSON keys, enum values and numbers may stay as-is). Use natural everyday ${languageName}.`;
}

function normalizeSuggestions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length >= 1 && item.length <= 48)
    .slice(0, 3);
}

function isParseFailure(error: unknown): boolean {
  return error instanceof AppException && Boolean(error.details && 'parse' in error.details);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function shrinkGoalSuggestion(text: string, goalTitle: string): string {
  const numbers = `${text} ${goalTitle}`.match(/(\d+)\s*(page|pages|chapter|chapters|sum|sums|problem|problems)/i);
  if (!numbers) return `Do only the first 10 minutes of "${goalTitle}" today.`;
  const count = Number(numbers[1]);
  const unit = numbers[2].toLowerCase();
  const label = unit.startsWith('chapter')
    ? 'chapters'
    : unit.startsWith('sum')
      ? 'sums'
      : unit.startsWith('problem')
        ? 'problems'
        : 'pages';
  const reduced = count >= 8 ? 2 : Math.max(1, Math.floor(count / 2));
  return `Do only ${reduced} ${label} of "${goalTitle}" today.`;
}

function extensionForMime(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('ogg') || mime.includes('opus')) return 'ogg';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('aac')) return 'aac';
  if (mime.includes('flac')) return 'flac';
  if (mime.includes('aiff')) return 'aiff';
  if (mime.includes('amr')) return 'amr';
  if (mime.includes('wma')) return 'wma';
  return 'bin';
}

function collectTextBlocks(value: unknown, out: string[]): void {
  if (Array.isArray(value)) {
    const allBlocks = value.length > 0 && value.every(
      (item) => item && typeof item === 'object' && typeof (item as Record<string, unknown>).text === 'string',
    );
    const items = allBlocks
      ? [...value].sort(
          (a, b) =>
            Number((a as Record<string, unknown>).reading_order ?? 0) -
            Number((b as Record<string, unknown>).reading_order ?? 0),
        )
      : value;
    for (const item of items) collectTextBlocks(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.text === 'string' && record.text.trim()) out.push(record.text.trim());
    for (const [key, child] of Object.entries(record)) {
      if (key === 'text') continue;
      if (child && typeof child === 'object') collectTextBlocks(child, out);
    }
  }
}

/**
 * Single seam for every Sarvam AI call.
 * `SARVAM_PROVIDER=mock` is an explicit test mode only. Every other value (default `live`)
 * uses real Sarvam calls and never silently falls back to mock output on failure.
 */
@Injectable()
export class SarvamService {
  private readonly logger = new Logger(SarvamService.name);
  private readonly providerMode: 'live' | 'mock';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly storageDir: string;
  private readonly ttsSpeaker: string;
  private readonly translationCache = new Map<string, string>();
  private readonly uiLabelCache = new Map<string, Map<string, string>>();

  constructor(private readonly config: ConfigService) {
    const configured = (this.config.get<string>('SARVAM_PROVIDER') ?? 'live').trim().toLowerCase();
    this.providerMode = configured === 'mock' ? 'mock' : 'live';
    this.apiKey = (this.config.get<string>('SARVAM_API_KEY') ?? '').trim();
    this.baseUrl = (this.config.get<string>('SARVAM_BASE_URL') ?? 'https://api.sarvam.ai').replace(/\/+$/, '');
    this.storageDir = resolve(process.cwd(), this.config.get<string>('STORAGE_DIR') ?? 'storage');
    this.ttsSpeaker = this.config.get<string>('SARVAM_TTS_SPEAKER') ?? 'shubh_enhi_ads';
  }

  isLive(): boolean {
    return this.providerMode === 'live';
  }

  providerLabel(): 'live' | 'mock' {
    return this.providerMode;
  }

  hasApiKey(): boolean {
    return this.apiKey.length > 0;
  }

  private liveHeaders(): Record<string, string> {
    if (!this.apiKey) {
      throw new AppException('SARVAM_UNAVAILABLE', 'Sarvam API key is not configured. Add SARVAM_API_KEY to .env.');
    }
    return { 'api-subscription-key': this.apiKey };
  }

  private async liveFetch(
    path: string,
    init: { method?: string; json?: unknown; form?: FormData; retries?: number } = {},
  ): Promise<Response> {
    const headers = this.liveHeaders();
    let body: BodyInit | undefined;
    if (init.form) {
      body = init.form;
    } else if (init.json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(init.json);
    }
    const url = `${this.baseUrl}${path}`;
    const maxAttempts = 1 + (init.retries ?? 2);
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const response = await fetch(url, {
          method: init.method ?? (body ? 'POST' : 'GET'),
          headers,
          body,
          signal: AbortSignal.timeout(60_000),
        });
        if (response.ok) return response;
        const status = response.status;
        const rawBody = await response.text().catch(() => '');
        const transient = status === 429 || status === 502 || status === 503 || status === 504;
        if (transient && attempt < maxAttempts - 1) {
          lastError = new AppException('SARVAM_UNAVAILABLE', `Sarvam AI is busy (${status}). Retrying failed.`, { status });
          await new Promise((resolveDelay) => setTimeout(resolveDelay, 700 * (attempt + 1)));
          continue;
        }
        let message = `Sarvam AI request failed (${status}).`;
        if (status === 402) message = 'Sarvam credits are exhausted. Top up credits and try again.';
        else if (status === 401 || status === 403) message = 'Sarvam API key was rejected. Check SARVAM_API_KEY.';
        else if (status === 429) message = 'Sarvam rate limit hit. Try again shortly.';
        else if (status === 400 || status === 422) message = 'Sarvam rejected the request payload.';
        this.logger.warn(`${init.method ?? (body ? 'POST' : 'GET')} ${path} -> ${status}`);
        throw new AppException('SARVAM_UNAVAILABLE', message, { status, upstream: rawBody.slice(0, 300) });
      } catch (error) {
        if (error instanceof AppException) throw error;
        lastError = error;
        if (attempt < maxAttempts - 1) {
          await new Promise((resolveDelay) => setTimeout(resolveDelay, 700 * (attempt + 1)));
          continue;
        }
      }
    }
    this.logger.error(`Sarvam request failed after retries: ${path}: ${String(lastError)}`);
    throw new AppException('SARVAM_UNAVAILABLE', 'Could not reach Sarvam AI. Check network and retry.');
  }

  private async liveJson<T>(
    path: string,
    init: { method?: string; json?: unknown; form?: FormData; retries?: number } = {},
  ): Promise<T> {
    const response = await this.liveFetch(path, init);
    return (await response.json()) as T;
  }

  private async chatJson<T>(system: string, user: string, maxTokens = 700): Promise<T> {
    let lastParseError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const result = await this.liveJson<{ choices?: { message?: { content?: string } }[] }>('/v2/chat/completions', {
        json: {
          model: CHAT_MODEL,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ] satisfies ChatMessageInput[],
          temperature: 0.2,
          max_tokens: maxTokens,
        },
      });
      const content = result.choices?.[0]?.message?.content ?? '';
      try {
        return parseJsonObject<T>(content);
      } catch (error) {
        lastParseError = error;
        this.logger.warn(`105B JSON parse failed (attempt ${attempt + 1}): ${String(error)}`);
      }
    }
    throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.', {
      parse: String(lastParseError),
    });
  }

  private async liveChatText(system: string, user: string, maxTokens = 400): Promise<string> {
    const result = await this.liveJson<{ choices?: { message?: { content?: string } }[] }>('/v2/chat/completions', {
      json: {
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ] satisfies ChatMessageInput[],
        temperature: 0.3,
        max_tokens: maxTokens,
      },
    });
    return (result.choices?.[0]?.message?.content ?? '').trim();
  }

  private normalizeGoal(raw: Partial<GoalExtraction> | null | undefined): GoalExtraction | null {
    if (!raw || typeof raw.title !== 'string' || !raw.title.trim()) return null;
    const category = raw.category && GOAL_CATEGORIES.includes(raw.category) ? raw.category : 'custom';
    return {
      title: raw.title.trim().slice(0, 120),
      category: category as GoalExtraction['category'],
      proofRule: (raw.proofRule ?? '').trim() || 'A fresh photo or short voice note showing the finished work.',
    };
  }

  private normalizeDiagnosis(raw: Partial<DiagnosisResult> | null | undefined): DiagnosisResult | null {
    if (!raw || typeof raw.procrastinationType !== 'string' || !PROCRASTINATION_TYPES.includes(raw.procrastinationType)) {
      return null;
    }
    if (!raw.title || !raw.summary || !raw.dailyBehavior) return null;
    return {
      procrastinationType: raw.procrastinationType as DiagnosisResult['procrastinationType'],
      title: String(raw.title),
      summary: String(raw.summary),
      dailyBehavior: String(raw.dailyBehavior),
      confidence: typeof raw.confidence === 'number' ? clamp01(raw.confidence) : 0.8,
    };
  }

  async analyzeOnboarding(turns: string[], language: string, turnNumber: number): Promise<OnboardingTurnResult> {
    if (!this.isLive()) return mockAnalyzeOnboarding(turns, turnNumber);
    const system = `You are PakkaKar, a warm anti-procrastination accountability coach for Indian students and young professionals.
${languageRule(language)}
Return strict JSON only, ONE object, no text outside JSON: {"meaningful":boolean,"reply":string,"suggestions":string[],"goal":{"title":string,"category":"reading|cleaning|fitness|study|custom","proofRule":string}|null,"diagnosis":{"procrastinationType":"blank_page_freeze|overwhelm|distraction_loop|perfectionism","title":string,"summary":string,"dailyBehavior":string,"confidence":number}|null}.
Rules:
- suggestions: 2 short quick-reply options the user might tap next (max 28 chars each, in the required language).
- If the latest user message is gibberish, random characters, has no understandable words, is off-topic small talk, or contains no useful goal/blocker information: set meaningful=false, write ONE short friendly clarifying question in the required language asking for one daily goal, and set goal=null, diagnosis=null.
- If meaningful and turnNumber is 1 or 2: meaningful=true; reply with ONE short context-aware question in the required language (acknowledge what they said in their own words, then ask next onboarding question: their goal/deadline or what stops them from starting); diagnosis=null; goal can be extracted when clear.
- If meaningful and turnNumber is 3 or more: meaningful=true; reply must be a short encouraging confirmation sentence in the required language; goal MUST be a concrete extracted goal from their messages; diagnosis MUST be complete with one of the four procrastinationType values, a short title, summary and dailyBehavior in the required language.`;
    const userPrompt = `turnNumber: ${turnNumber}\nConversation user messages so far (oldest to newest):\n${turns.map((turn, index) => `${index + 1}. ${turn}`).join('\n').slice(-3000)}`;
    let parsed: Partial<OnboardingTurnResult>;
    try {
      parsed = await this.chatJson<Partial<OnboardingTurnResult>>(system, userPrompt, 900);
    } catch (error) {
      if (!isParseFailure(error)) throw error;
      this.logger.warn('analyzeOnboarding JSON failed twice; using plain-text clarifying fallback');
      const fallback = await this.liveChatText(
        `You are PakkaKar, a friendly accountability coach. ${languageRule(language)} Reply with ONE short friendly question asking for one daily goal or what stops them from starting. Do not diagnose, do not invent a goal.`,
        `User messages:\n${turns.slice(-4).join('\n')}`,
        160,
      );
      return {
        meaningful: false,
        reply: fallback || 'Tell me one goal you want to finish today.',
        suggestions: [],
        goal: null,
        diagnosis: null,
      };
    }
    const reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const suggestions = normalizeSuggestions(parsed.suggestions);
    if (typeof parsed.meaningful !== 'boolean' || !reply) {
      throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.');
    }
    if (!parsed.meaningful) {
      return { meaningful: false, reply, suggestions, goal: null, diagnosis: null };
    }
    const goal = this.normalizeGoal(parsed.goal);
    const diagnosis = turnNumber >= 3 ? this.normalizeDiagnosis(parsed.diagnosis) : null;
    if (turnNumber >= 3 && (!goal || !diagnosis)) {
      throw new AppException('SARVAM_UNAVAILABLE', 'The AI could not complete the diagnosis. Please send your last message again.');
    }
    return { meaningful: true, reply, suggestions, goal, diagnosis };
  }

  async analyzeMessage(input: MessageAnalysisInput): Promise<MessageAnalysis> {
    if (!this.isLive()) return mockAnalyzeMessage(input);
    const system = `You are PakkaKar, a warm practical anti-procrastination accountability coach for Indian users. You know this user's current goal, procrastination pattern and streak context — personalize your reply naturally, reference their goal or pattern when helpful, and gently push them toward one tiny next action.
${languageRule(input.language)}
Return strict JSON only, ONE object, no text outside JSON: {"intent":"excuse|stuck|goal_change|general|proof_help|gibberish|off_topic","meaningful":boolean,"reply":string,"suggestions":string[],"reason":string|null,"miniGoal":string|null,"newGoal":{"title":string,"category":"reading|cleaning|fitness|study|custom","proofRule":string}|null}.
Rules:
- suggestions: 2 short quick-reply options the user might tap next (max 28 chars each, in the required language), relevant to this turn (e.g. "I'm stuck", "Kal exam hai", "How do I send proof?").
- Gibberish, random characters, meaningless text or unrelated chatter: intent="gibberish" or "off_topic", meaningful=false, reply is ONE short friendly clarifying question in the required language asking about their goal. reason=null, miniGoal=null, newGoal=null.
- User gives an excuse for not doing the goal today (genuine overload like exam/illness/travel/emergency OR avoidance like laziness/boredom/"baad me"/reels): intent="excuse", meaningful=true, reply is ONE short empathetic line in the required language, reason explains briefly in the required language, miniGoal is a smaller version of the current goal (e.g. 10 pages -> 2 pages) in the required language.
- User feels stuck, bored, overwhelmed about starting, or asks how to start: intent="stuck", meaningful=true, reply is ONE encouraging line in the required language pointing to the first micro-step. reason/miniGoal/newGoal=null.
- User asks to change or add a goal: intent="goal_change", meaningful=true, newGoal is the extracted goal in the required language, reply confirms it in the required language.
- Normal message / asks about proof / sends proof note text / asks about their goals or progress: intent="general" or "proof_help", meaningful=true, reply is 1-2 short sentences in the required language with the next concrete action or a clear answer from the session context. If the user asks about "my goals", "my progress", "what should I do today" or similar, ALWAYS answer directly using the provided active goal, diagnosis, streak and balances — never ask "which goal?" when an active goal is provided.`;
    const context = `User's active goal (authoritative, use it directly): ${input.goalTitle ?? 'none yet'}\nProcrastination pattern: ${input.diagnosisType ?? 'unknown'}\nStreak: ${input.streak ?? 0} day(s); vault unlocked ₹${input.unlockedInr ?? 0}; vault locked ₹${input.lockedInr ?? 0} (daily envelope reward up to ₹20)\nRecent conversation:\n${input.history.slice(-6).map((item) => `${item.role}: ${item.text}`).join('\n').slice(-2500)}\nNewest user message: ${input.userText}`;
    let parsed: Partial<MessageAnalysis>;
    try {
      parsed = await this.chatJson<Partial<MessageAnalysis>>(system, context, 850);
    } catch (error) {
      if (!isParseFailure(error)) throw error;
      this.logger.warn('analyzeMessage JSON failed twice; using plain-text reply fallback');
      const reply = await this.liveChatText(
        `You are PakkaKar, a warm practical anti-procrastination accountability coach. ${languageRule(input.language)} Reply in 1-2 short sentences. If the user message is unclear, ask a short clarifying question about their goal. Otherwise give a helpful answer or next tiny action. Never invent a diagnosis or change goals.`,
        `Current goal: ${input.goalTitle ?? 'none'}\nNewest user message: ${input.userText}`,
        180,
      );
      if (!reply) throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.');
      return { intent: 'general', meaningful: true, reply, suggestions: [], reason: null, miniGoal: null, newGoal: null };
    }
    const reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const suggestions = normalizeSuggestions(parsed.suggestions);
    if (!parsed.intent || !CHAT_INTENTS.includes(parsed.intent as ChatIntent) || typeof parsed.meaningful !== 'boolean' || !reply) {
      throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.');
    }
    return {
      intent: parsed.intent as ChatIntent,
      meaningful: parsed.meaningful,
      reply,
      suggestions,
      reason: typeof parsed.reason === 'string' ? parsed.reason.trim() : null,
      miniGoal: typeof parsed.miniGoal === 'string' ? parsed.miniGoal.trim() : null,
      newGoal: this.normalizeGoal(parsed.newGoal),
    };
  }

  async overloadCheck(text: string, goalTitle: string): Promise<OverloadResult> {
    if (!this.isLive()) return mockOverloadCheck(text, goalTitle);
    const answers = await this.liveJson<{ answers?: Record<string, { noul?: number }> }>('/v2/systemone', {
      json: {
        model: PRISM_MODEL,
        state: { userMessage: text, goalTitle },
        questions: {
          genuine_overload: {
            type: 'noul',
            instructions: 'Is the user facing genuine overload (illness, exam, travel, emergency, real life pressure) rather than avoidance?',
            criteria: {
              true: 'There is a real constraint or emergency (exam tomorrow, illness, travel, family pressure).',
              false: 'The message is avoidance, excuse-making, or reluctance without a real constraint.',
            },
          },
        },
      },
    });
    const probability = clamp01(answers.answers?.genuine_overload?.noul ?? 0);
    const genuine = probability >= 0.6;
    return {
      verdict: genuine ? 'genuine_overload' : 'avoidance',
      score: probability,
      miniGoal: shrinkGoalSuggestion(text, goalTitle),
      reason: genuine ? 'Genuine overload' : 'Avoidance',
    };
  }

  async firstStep(sourceText: string, goalTitle: string, language: string): Promise<FirstStepPlan> {
    if (!this.isLive()) return mockFirstStep(sourceText, goalTitle);
    const parsed = await this.chatJson<Partial<FirstStepPlan>>(
      `You are PakkaKar's First-Step agent. Turn the given study/work material into a 45-second spoken starter brief and three micro-steps taking 5-10 minutes each.
${languageRule(language)}
Return strict JSON only: {"summary":string,"briefScript":string (90-140 words, conversational spoken style), "steps":[{"title":string,"minutes":number}]} exactly 3 steps.`,
      `Goal: ${goalTitle}\nMaterial:\n${sourceText.slice(0, 6000)}`,
      900,
    );
    const fallback = mockFirstStep(sourceText, goalTitle);
    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter((step) => step && typeof step.title === 'string')
          .slice(0, 3)
          .map((step) => ({ title: step.title, minutes: Math.max(1, Math.min(30, Math.round(Number(step.minutes) || 10))) }))
      : fallback.steps;
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
    const briefScript = typeof parsed.briefScript === 'string' ? parsed.briefScript.trim() : '';
    if (!summary || !briefScript || steps.length !== 3) {
      throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.');
    }
    return { summary, briefScript, steps };
  }

  async generateFollowup(ocrText: string, goalTitle: string, language: string): Promise<string> {
    if (!this.isLive()) return mockFollowupQuestion(ocrText);
    const system = `You are a verification agent. ${languageRule(language)}
Write ONE short follow-up question (max 20 words) that checks the user truly understood the extracted proof content. Ground it in the exact content. Return only the question text, no quotes, no extra explanation.`;
    const answer = await this.liveChatText(system, `Goal: ${goalTitle}\nExtracted content:\n${ocrText.slice(0, 1500)}`, 160);
    if (!answer) {
      throw new AppException('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response. Please try again.');
    }
    return answer.replace(/^["']|["']$/g, '');
  }

  async clefCheck(jpegDataUri: string, taskContext: string, mode: 'proof' | 'retake'): Promise<ClefResult> {
    if (!this.isLive()) return mockClef();
    const answers = await this.liveJson<{ answers?: Record<string, { noul?: number }> }>('/v2/systemone', {
      json: {
        model: CLEF_MODEL,
        state: {
          task: taskContext,
          check: mode === 'retake'
            ? 'Liveness retake: must be a fresh live photo of the same task scene, with the user holding up two fingers visible in frame.'
            : 'Proof photo for the stated task.',
        },
        images: [jpegDataUri],
        questions: {
          relevant: {
            type: 'noul',
            instructions: 'Does this image show real work related to the stated task?',
            criteria: {
              true: 'The image visibly shows the stated task or its result (notes, book page, clean desk, gym environment).',
              false: 'The image is unrelated, blank, a generic stock photo, or does not show the task.',
            },
          },
          authentic: {
            type: 'noul',
            instructions: 'Is this a genuine live photo taken by the user rather than a screenshot, downloaded image, or obviously staged fake?',
            criteria: {
              true: 'Natural camera photo with consistent lighting and real surroundings.',
              false: 'Screenshot, stock image, screen photo, or manipulated image.',
            },
          },
        },
      },
    });
    return {
      relevance: clamp01(answers.answers?.relevant?.noul ?? 0),
      authenticity: clamp01(answers.answers?.authentic?.noul ?? 0),
      raw: answers,
    };
  }

  async prismVerdict(input: PrismInput): Promise<PrismVerdictResult> {
    if (!this.isLive()) return mockPrismVerdict(input);
    const answers = await this.liveJson<{ answers?: Record<string, { noul?: number }> }>('/v2/systemone', {
      json: {
        model: PRISM_MODEL,
        state: {
          task: input.goalTitle,
          proofRule: input.proofRule,
          extractedText: input.extractedText.slice(0, 1800),
          followupQuestion: input.followupQuestion,
          followupAnswer: input.followupAnswer,
          clefRelevance: input.clef.relevance,
          clefAuthenticity: input.clef.authenticity,
          isRetake: input.isRetake,
          retryCount: input.retakeCount,
          retakeClefRelevance: input.retakeClef?.relevance ?? null,
          retakeClefAuthenticity: input.retakeClef?.authenticity ?? null,
        },
        questions: {
          genuine: {
            type: 'noul',
            instructions: input.isRetake
              ? 'Is this proof genuine and sufficient evidence that the user completed the stated task today, AND does the fresh retake photo pass the liveness check (same scene clearly visible, user holding up two fingers)?'
              : 'Is this proof genuine and sufficient evidence that the user actually completed the stated task today?',
            criteria: {
              true: input.isRetake
                ? 'Photo matches the task, extracted text shows real work, follow-up answer references the content, and the fresh retake photo shows the same scene with two fingers visible.'
                : 'Photo matches the task, extracted text shows real work, and the follow-up answer correctly references the content.',
              false: input.isRetake
                ? 'Retake photo is unrelated, low quality, does not show the same scene or two fingers, work is missing, or the follow-up answer is evasive or wrong.'
                : 'Photo is unrelated or fake, work is missing, or the follow-up answer is evasive, wrong, or copied without understanding.',
            },
          },
        },
      },
    });
    const probability = clamp01(answers.answers?.genuine?.noul ?? 0);
    const score = Math.round(probability * 100);
    return {
      score,
      reasoning: `Prism calibrated verdict probability ${(probability * 100).toFixed(0)}%.`,
      raw: answers,
    };
  }

  async documentParse(buffer: Buffer, mimeType: string, language: string): Promise<{ text: string }> {
    if (!this.isLive()) return { text: mockDocumentText(mimeType) };
    const form = new FormData();
    const filename = `proof.${extensionForMime(mimeType)}`;
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);
    const isPdf = mimeType.includes('pdf');
    form.append('output_format', isPdf ? 'md' : 'json');
    form.append('content_type', isPdf ? 'printed' : 'handwritten');
    form.append('language', language || 'en-IN');
    // Job creation is not retried: a lost response could otherwise create duplicate paid jobs.
    const deadline = Date.now() + 75_000;
    const job = await this.liveJson<{ job_id?: string; id?: string }>('/doc-ai/v1/job/parse', { form, retries: 0 });
    const jobId = job.job_id ?? job.id;
    if (!jobId) throw new AppException('SARVAM_UNAVAILABLE', 'Document AI did not return a job id.');
    const terminal = ['completed', 'partially_completed', 'failed', 'rejected'];
    while (Date.now() < deadline) {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, Math.min(1500, Math.max(200, deadline - Date.now()))));
      if (Date.now() > deadline) break;
      const status = await this.liveJson<{ status?: string }>(`/doc-ai/v1/job/${jobId}/status`, { retries: 0 });
      if (status.status && terminal.includes(status.status)) {
        if (status.status === 'failed' || status.status === 'rejected') {
          throw new AppException('SARVAM_UNAVAILABLE', 'Document AI could not read this file. Try a clearer photo or PDF.');
        }
        const results = await this.liveJson<unknown>(`/doc-ai/v1/job/${jobId}/results`, { retries: 0 });
        const blocks: string[] = [];
        collectTextBlocks(results, blocks);
        return { text: blocks.join('\n').trim() };
      }
    }
    throw new AppException('SARVAM_UNAVAILABLE', 'Document AI took too long to read this file.');
  }

  async transcribe(audioBuffer: Buffer, mimeType: string, language?: string): Promise<TranscribeResult> {
    if (!this.isLive()) return { transcript: mockTranscribe(), languageCode: language ?? 'hi-IN' };
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/webm' }), `voice.${extensionForMime(mimeType || 'audio/webm')}`);
    form.append('model', STT_MODEL);
    form.append('mode', 'transcribe');
    form.append('language_code', language || 'unknown');
    const result = await this.liveJson<{ transcript?: string; language_code?: string | null }>('/speech-to-text', { form });
    return { transcript: (result.transcript ?? '').trim(), languageCode: result.language_code ?? null };
  }

  private audioPath(hash: string): string {
    return join(this.storageDir, 'audio', `${hash}.wav`);
  }

  private normalizeHash(hash: string): string {
    return hash.replace(/\.wav$/i, '');
  }

  audioFilePath(hash: string): string | null {
    const normalized = this.normalizeHash(hash);
    if (!/^[a-f0-9]{40}$/.test(normalized)) return null;
    const file = this.audioPath(normalized);
    return existsSync(file) ? file : null;
  }

  async tts(text: string, language: string): Promise<TtsResult> {
    const cleanText = text.trim().slice(0, 2500);
    if (!cleanText) throw new AppException('VALIDATION_FAILED', 'Text for speech is empty.');
    const hash = createHash('sha1')
      .update(`${this.providerLabel()}|${language}|${this.ttsSpeaker}|${cleanText}`)
      .digest('hex');
    const file = this.audioPath(hash);
    const cached = existsSync(file);
    if (!cached) {
      mkdirSync(join(this.storageDir, 'audio'), { recursive: true });
      if (this.isLive()) {
        const result = await this.liveJson<{ audios?: string[] }>('/text-to-speech', {
          json: {
            text: cleanText,
            language_code: language,
            speaker: this.ttsSpeaker,
            model: TTS_MODEL,
            speech_sample_rate: 22050,
            output_audio_codec: 'wav',
          },
        });
        const base64 = result.audios?.[0];
        if (!base64) throw new AppException('SARVAM_UNAVAILABLE', 'Sarvam TTS returned no audio.');
        writeFileSync(file, Buffer.from(base64, 'base64'));
      } else {
        writeFileSync(file, mockToneWav());
      }
    }
    return { audioUrl: `/api/v1/media/audio/${hash}.wav`, hash, cached };
  }

  async translate(texts: string[], targetLanguage: string, sourceLanguage?: string): Promise<string[]> {
    if (!texts.length) return [];
    if (sourceLanguage && sourceLanguage === targetLanguage) return texts;
    if (!this.isLive()) return texts;
    const out: string[] = [];
    for (const text of texts) {
      const input = text.slice(0, 1000);
      if (!input.trim()) {
        out.push(text);
        continue;
      }
      const cacheKey = `${sourceLanguage ?? 'auto'}|${targetLanguage}|${input}`;
      const cached = this.translationCache.get(cacheKey);
      if (cached) {
        out.push(cached);
        continue;
      }
      const result = await this.liveJson<{ translated_text?: string }>('/translate', {
        json: {
          input,
          source_language_code: sourceLanguage || 'auto',
          target_language_code: targetLanguage,
          model: TRANSLATE_MODEL,
        },
      });
      const translated = (result.translated_text ?? '').trim();
      if (!translated) {
        throw new AppException('SARVAM_UNAVAILABLE', 'Sarvam translation returned no text.');
      }
      if (this.translationCache.size > 2000) this.translationCache.clear();
      this.translationCache.set(cacheKey, translated);
      out.push(translated);
    }
    return out;
  }

  /**
   * Translates UI label strings in ONE structured 105B call per language (cached in memory).
   * Avoids rate limits/cost from sending ~80 separate Mayura requests for static UI chrome.
   */
  async translateUiTexts(texts: string[], targetLanguage: string): Promise<string[]> {
    if (!texts.length || targetLanguage === 'en-IN') return texts;
    if (!this.isLive()) return texts;
    const normalized = texts.map((text) => text.trim());
    const unique = [...new Set(normalized.filter(Boolean))];
    let cache = this.uiLabelCache.get(targetLanguage);
    if (!cache) {
      cache = new Map<string, string>();
      this.uiLabelCache.set(targetLanguage, cache);
    }
    const missing = unique.filter((text) => !cache!.has(text));
    if (missing.length) {
      const languageName = LANGUAGE_NAMES[targetLanguage] ?? 'the selected Indian language';
      const system = `You are a professional UI localizer. Translate every string value in the given JSON object from English into ${languageName}. ${languageRule(targetLanguage)} Keep JSON keys exactly unchanged. Keep numbers, currency symbols like ₹, punctuation and any {placeholders} unchanged. Return a strict JSON object only with the same keys.`;
      const keyed: Record<string, string> = {};
      missing.forEach((text, index) => {
        keyed[`k${index}`] = text;
      });
      const translated = await this.chatJson<Record<string, unknown>>(system, JSON.stringify(keyed), 3000);
      const stillMissing: string[] = [];
      missing.forEach((text, index) => {
        const value = translated[`k${index}`];
        if (typeof value === 'string' && value.trim()) cache!.set(text, value.trim());
        else stillMissing.push(text);
      });
      if (stillMissing.length) {
        const retryKeyed: Record<string, string> = {};
        stillMissing.forEach((text, index) => {
          retryKeyed[`k${index}`] = text;
        });
        const retry = await this.chatJson<Record<string, unknown>>(system, JSON.stringify(retryKeyed), 3000);
        stillMissing.forEach((text, index) => {
          const value = retry[`k${index}`];
          cache!.set(text, typeof value === 'string' && value.trim() ? value.trim() : text);
        });
      }
    }
    return normalized.map((text) => (text ? cache!.get(text) ?? text : text));
  }

  readAudio(hash: string): Buffer | null {
    const file = this.audioFilePath(hash);
    return file ? readFileSync(file) : null;
  }
}
