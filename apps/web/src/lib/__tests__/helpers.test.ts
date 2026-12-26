import { describe, expect, it } from 'vitest';
import { ApiError, resolveMediaUrl, unwrapEnvelope } from '../api';
import {
  applyTranslations,
  collectTranslatableStrings,
  extractBase64FromDataUrl,
  translationCacheKey,
  validateUploadFile,
} from '../helpers';
import { detectBrowserLanguage } from '../languages';
import type { ChatMessage } from '../types';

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
