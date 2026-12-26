import { describe, expect, it } from 'vitest';
import { ApiError, resolveMediaUrl, unwrapEnvelope } from '../api';
import {
  applyTranslations,
  collectTranslatableStrings,
  extractBase64FromDataUrl,
  getFundedGoals,
  istDateKey,
  translationCacheKey,
  validateUploadFile,
} from '../helpers';
import { detectBrowserLanguage } from '../languages';
import type { ChatMessage, EnvelopeDto, GoalDto } from '../types';

describe('API envelope and media helpers', () => {
  it('unwraps success envelope', () => {
    const result = unwrapEnvelope<{ ok: boolean }>({
      status: true,
      statusCode: 200,
      data: { ok: true },
    }, 200);
    expect(result).toEqual({ ok: true });
  });

  it('throws ApiError on error envelope', () => {
    expect(() =>
      unwrapEnvelope(
        {
          status: false,
          statusCode: 404,
          message: 'Session missing',
          error: { code: 'NOT_FOUND' },
        },
        404
      )
    ).toThrowError(ApiError);
  });

  it('prefixes media paths without double slashes', () => {
    expect(resolveMediaUrl('/api/v1/media/audio/abc.wav')).toMatch(
      /\/api\/v1\/media\/audio\/abc\.wav$/
    );
    expect(resolveMediaUrl('https://cdn.example/a.wav')).toBe('https://cdn.example/a.wav');
    expect(resolveMediaUrl(null)).toBeNull();
  });
});

describe('Language detection', () => {
  it('matches supported codes and falls back to hi-IN', () => {
    expect(detectBrowserLanguage('ta-IN')).toBe('ta-IN');
    expect(detectBrowserLanguage('mr')).toBe('mr-IN');
    expect(detectBrowserLanguage('od-IN')).toBe('od-IN');
    expect(detectBrowserLanguage('or')).toBe('od-IN');
    expect(detectBrowserLanguage('en-IN')).toBe('en-IN');
    expect(detectBrowserLanguage('en-US')).toBe('hi-IN');
    expect(detectBrowserLanguage('')).toBe('hi-IN');
  });
});

describe('File validation and translation helpers', () => {
  it('validates image and PDF uploads cleanly', () => {
    expect(
      validateUploadFile({ name: 'notes.jpg', type: 'image/jpeg', size: 1024 })
    ).toEqual({ ok: true, kind: 'image', mimeType: 'image/jpeg' });
    expect(
      validateUploadFile({ name: 'chapter.pdf', type: 'application/pdf', size: 2048 })
    ).toEqual({ ok: true, kind: 'pdf', mimeType: 'application/pdf' });
    expect(
      validateUploadFile({ name: 'script.exe', type: 'application/octet-stream', size: 512 }).ok
    ).toBe(false);
    expect(
      validateUploadFile({ name: 'huge.png', type: 'image/png', size: 9 * 1024 * 1024 }).ok
    ).toBe(false);
  });

  it('strips data URL header from base64', () => {
    expect(extractBase64FromDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe('/9j/4AAQ');
  });

  it('collects and applies cached translations for cards', () => {
    const msg: ChatMessage = {
      id: 'm1',
      sessionId: 's1',
      role: 'assistant',
      text: 'Hello',
      audioUrl: null,
      cardType: 'diagnosis',
      cardPayload: {
        procrastinationType: 'overwhelm',
        title: 'Overwhelm Pattern',
        summary: 'Big tasks stall you.',
        dailyBehavior: '10-minute slices.',
        confidence: 0.9,
      },
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const texts = collectTranslatableStrings([msg]);
    expect(texts).toContain('Hello');
    expect(texts).toContain('Overwhelm Pattern');

    const cache = new Map<string, string>([
      [translationCacheKey('hi-IN', 'Hello'), 'नमस्ते'],
      [translationCacheKey('hi-IN', 'Overwhelm Pattern'), 'अधिक भार पैटर्न'],
    ]);
    const translated = applyTranslations(msg, 'hi-IN', cache);
    expect(translated.text).toBe('नमस्ते');
    expect((translated.cardPayload as { title: string }).title).toBe('अधिक भार पैटर्न');
  });
});

describe('Funded goal selection and IST cutoff', () => {
  it('applies 3:00 AM IST business-day cutoff', () => {
    const before3am = new Date('2026-12-27T02:30:00+05:30');
    const after3am = new Date('2026-12-27T03:05:00+05:30');
    expect(istDateKey(before3am)).toBe('2026-12-26');
    expect(istDateKey(after3am)).toBe('2026-12-27');
  });

  it('filters to active goals with today locked daily amountInr > 0 envelopes', () => {
    const now = new Date('2026-12-27T12:00:00+05:30');
    const today = istDateKey(now);
    const goals: GoalDto[] = [
      { id: 'g1', sessionId: 's1', title: 'Settled', category: 'reading', dailyStakeInr: 20, proofRule: '', status: 'active', createdAt: today },
      { id: 'g2', sessionId: 's1', title: 'Funded', category: 'study', dailyStakeInr: 10, proofRule: '', status: 'active', createdAt: today },
      { id: 'g3', sessionId: 's1', title: 'Unfunded', category: 'custom', dailyStakeInr: 0, proofRule: '', status: 'active', createdAt: today },
      { id: 'g4', sessionId: 's1', title: 'Archived', category: 'custom', dailyStakeInr: 10, proofRule: '', status: 'archived', createdAt: today },
    ];
    const envelopes: EnvelopeDto[] = [
      { id: 'e1', goalId: 'g1', dateIst: today, amountInr: 20, status: 'unlocked', kind: 'daily', miniGoal: null, downscaleAccepted: false },
      { id: 'e2', goalId: 'g2', dateIst: today, amountInr: 10, status: 'locked', kind: 'daily', miniGoal: null, downscaleAccepted: false },
      { id: 'e3', goalId: 'g2', dateIst: today, amountInr: 10, status: 'locked', kind: 'buffer', miniGoal: null, downscaleAccepted: false },
      { id: 'e4', goalId: 'g3', dateIst: today, amountInr: 0, status: 'locked', kind: 'daily', miniGoal: null, downscaleAccepted: false },
      { id: 'e5', goalId: 'g4', dateIst: today, amountInr: 10, status: 'locked', kind: 'daily', miniGoal: null, downscaleAccepted: false },
    ];
    const funded = getFundedGoals(goals, envelopes, now);
    expect(funded.map((f) => f.goal.id)).toEqual(['g2']);
  });
});
