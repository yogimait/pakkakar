import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppException } from '../common/errors/app.exception';
import {
  mockChatReply,
  mockClef,
  mockDiagnose,
  mockDocumentText,
  mockExtractGoal,
  mockFirstStep,
  mockFollowupQuestion,
  mockOverloadCheck,
  mockPrismVerdict,
  mockToneWav,
  mockTranscribe,
} from './sarvam.mock';
import {
  ClefResult,
  DiagnosisResult,
  FirstStepPlan,
  GoalExtraction,
  OverloadResult,
  PrismInput,
  PrismVerdictResult,
  TranscribeResult,
  TtsResult,
} from './sarvam.types';

type ChatMessageInput = { role: 'system' | 'user' | 'assistant'; content: string };
type HistoryItem = { role: 'user' | 'assistant'; text: string };

const CHAT_MODEL = 'sarvam-105b-conversations';
const PRISM_MODEL = 'sarvam-prism';
const CLEF_MODEL = 'clef';
const STT_MODEL = 'saaras:v4';
const TTS_MODEL = 'bulbul:v4-flash';
const TRANSLATE_MODEL = 'mayura:v1';

function stripCodeFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

function parseJsonObject<T>(raw: string): T {
  const cleaned = stripCodeFences(raw);
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object in model output.');
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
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
 * Single seam for every Sarvam AI call. `auto` uses live calls when SARVAM_API_KEY is
 * set, otherwise the deterministic mock provider (no external calls, same interface).
 */
@Injectable()
export class SarvamService {
  private readonly logger = new Logger(SarvamService.name);
  private readonly providerMode: 'auto' | 'live' | 'mock';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly storageDir: string;
  private readonly ttsSpeaker: string;

  constructor(private readonly config: ConfigService) {
    this.providerMode = (this.config.get<string>('SARVAM_PROVIDER') ?? 'auto') as 'auto' | 'live' | 'mock';
    this.apiKey = (this.config.get<string>('SARVAM_API_KEY') ?? '').trim();
    this.baseUrl = (this.config.get<string>('SARVAM_BASE_URL') ?? 'https://api.sarvam.ai').replace(/\/+$/, '');
    this.storageDir = resolve(process.cwd(), this.config.get<string>('STORAGE_DIR') ?? 'storage');
    this.ttsSpeaker = this.config.get<string>('SARVAM_TTS_SPEAKER') ?? 'shubh_enhi_ads';
  }

  isLive(): boolean {
    if (this.providerMode === 'live') return true;
    if (this.providerMode === 'mock') return false;
    return this.apiKey.length > 0;
  }

  providerLabel(): 'live' | 'mock' {
    return this.isLive() ? 'live' : 'mock';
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
    return parseJsonObject<T>(content);
  }

  private async liveChatText(system: string, user: string, maxTokens = 400): Promise<string> {
    const result = await this.liveJson<{ choices?: { message?: { content?: string } }[] }>('/v2/chat/completions', {
      json: {
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ] satisfies ChatMessageInput[],
        temperature: 0.4,
        max_tokens: maxTokens,
      },
    });
    return (result.choices?.[0]?.message?.content ?? '').trim();
  }

  async diagnose(turns: string[]): Promise<DiagnosisResult> {
    if (!this.isLive()) return mockDiagnose(turns);
    try {
      const parsed = await this.chatJson<Partial<DiagnosisResult>>(
        'You are PakkaKar, an anti-procrastination coach for Indian students and young professionals. Classify the user\'s primary procrastination pattern from the conversation. Return strict JSON only: {"procrastinationType":"blank_page_freeze|overwhelm|distraction_loop|perfectionism","title":string,"summary":string,"dailyBehavior":string,"confidence":number between 0 and 1}. Keep summary under 30 words and dailyBehavior under 20 words.',
        `Conversation:\n${turns.map((turn, i) => `${i + 1}. ${turn}`).join('\n')}`,
      );
      const allowed = ['blank_page_freeze', 'overwhelm', 'distraction_loop', 'perfectionism'];
      if (!parsed.procrastinationType || !allowed.includes(parsed.procrastinationType)) {
        return mockDiagnose(turns);
      }
      const fallback = mockDiagnose(turns);
      return {
        procrastinationType: parsed.procrastinationType,
        title: parsed.title || fallback.title,
        summary: parsed.summary || fallback.summary,
        dailyBehavior: parsed.dailyBehavior || fallback.dailyBehavior,
        confidence: typeof parsed.confidence === 'number' ? clamp01(parsed.confidence) : fallback.confidence,
      };
    } catch (error) {
      this.logger.warn(`diagnose fell back to mock: ${String(error)}`);
      return mockDiagnose(turns);
    }
  }

  async extractGoal(turns: string[]): Promise<GoalExtraction> {
    if (!this.isLive()) return mockExtractGoal(turns);
    try {
      const parsed = await this.chatJson<Partial<GoalExtraction>>(
        'Extract one concrete daily goal from the user\'s onboarding messages. Return strict JSON only: {"title":string (imperative task, max 60 chars),"category":"reading|cleaning|fitness|study|custom","proofRule":string (one short sentence describing acceptable proof)}.',
        `User messages:\n${turns.join('\n')}`,
        300,
      );
      const fallback = mockExtractGoal(turns);
      const categories = ['reading', 'cleaning', 'fitness', 'study', 'custom'];
      return {
        title: parsed.title || fallback.title,
        category: parsed.category && categories.includes(parsed.category) ? parsed.category : fallback.category,
        proofRule: parsed.proofRule || fallback.proofRule,
      };
    } catch (error) {
      this.logger.warn(`extractGoal fell back to mock: ${String(error)}`);
      return mockExtractGoal(turns);
    }
  }

  async chatReply(
    history: HistoryItem[],
    userText: string,
    ctx: { hasGoal: boolean; goalTitle?: string | null; diagnosisType?: string | null },
  ): Promise<string> {
    if (!this.isLive()) return mockChatReply(userText, ctx.hasGoal);
    try {
      const system =
        'You are PakkaKar, a warm, practical anti-procrastination accountability coach for Indian users. Reply in 1-2 short sentences. Be direct and encouraging. Mention the next concrete action (send proof photo, answer follow-up, or ask for a smaller goal if overloaded). Do not invent amounts other than today\'s daily reward. No markdown headings.';
      const context = `Session state: hasGoal=${ctx.hasGoal}, goalTitle=${ctx.goalTitle ?? 'none'}, procrastinationType=${ctx.diagnosisType ?? 'unknown'}.`;
      const recent = history
        .slice(-6)
        .map((item) => `${item.role}: ${item.text}`)
        .join('\n');
      const reply = await this.liveChatText(system, `${context}\nRecent chat:\n${recent}\nuser: ${userText}`);
      return reply || mockChatReply(userText, ctx.hasGoal);
    } catch (error) {
      this.logger.warn(`chatReply fell back to mock: ${String(error)}`);
      return mockChatReply(userText, ctx.hasGoal);
    }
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
    const suggestion = shrinkGoalSuggestion(text, goalTitle);
    return {
      verdict: genuine ? 'genuine_overload' : 'avoidance',
      score: probability,
      miniGoal: suggestion,
      reason: genuine
        ? `Prism scored genuine overload at ${(probability * 100).toFixed(0)}%. Shrinking today's goal keeps the streak alive.`
        : `Prism scored this as avoidance (${(probability * 100).toFixed(0)}% overload). A tiny start still counts today.`,
    };
  }

  async firstStep(sourceText: string, goalTitle: string, language: string): Promise<FirstStepPlan> {
    if (!this.isLive()) return mockFirstStep(sourceText, goalTitle);
    try {
      const parsed = await this.chatJson<Partial<FirstStepPlan>>(
        `You are PakkaKar's First-Step agent. Turn the given study/work material into a 45-second spoken starter brief and three micro-steps that take 5-10 minutes each. Write in language ${language} (simple Hinglish is fine for hi-IN). Return strict JSON only: {"summary":string,"briefScript":string (90-140 words, conversational), "steps":[{"title":string,"minutes":number}]} exactly 3 steps.`,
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
      return {
        summary: parsed.summary || fallback.summary,
        briefScript: parsed.briefScript || fallback.briefScript,
        steps: steps.length === 3 ? steps : fallback.steps,
      };
    } catch (error) {
      this.logger.warn(`firstStep fell back to mock: ${String(error)}`);
      return mockFirstStep(sourceText, goalTitle);
    }
  }

  async generateFollowup(ocrText: string, goalTitle: string): Promise<string> {
    if (!this.isLive()) return mockFollowupQuestion(ocrText);
    try {
      const answer = await this.liveChatText(
        'You are a verification agent. Write one short follow-up question (max 20 words) that checks the user truly understood the extracted proof content. Ground it in the exact content. Return only the question text.',
        `Goal: ${goalTitle}\nExtracted content:\n${ocrText.slice(0, 1500)}`,
        120,
      );
      return answer.replace(/^["']|["']$/g, '') || mockFollowupQuestion(ocrText);
    } catch (error) {
      this.logger.warn(`generateFollowup fell back to mock: ${String(error)}`);
      return mockFollowupQuestion(ocrText);
    }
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

  /** Deterministic offline audio for seeded demo presets; never calls the network. */
  cacheMockAudio(text: string, language: string): { audioUrl: string; hash: string } {
    const hash = createHash('sha1').update(`mockdemo|${language}|${text}`).digest('hex');
    const file = this.audioPath(hash);
    if (!existsSync(file)) {
      mkdirSync(join(this.storageDir, 'audio'), { recursive: true });
      writeFileSync(file, mockToneWav());
    }
    return { audioUrl: `/api/v1/media/audio/${hash}.wav`, hash };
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
      out.push(translated);
    }
    return out;
  }

  readAudio(hash: string): Buffer | null {
    const file = this.audioFilePath(hash);
    return file ? readFileSync(file) : null;
  }
}
