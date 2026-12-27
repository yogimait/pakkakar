import { describe, expect, it } from 'vitest';
import { ApiError, resolveMediaUrl, unwrapEnvelope } from '../api';
import {
  applyMessageTranslations,
  buildFallbackWallet,
  collectTranslatableStringsBySource,
  extractBase64FromDataUrl,
  formatCountdown,
  getFundedGoals,
  getOrCreateOwnerId,
  istDateKey,
  localizeAppError,
  translationCacheKey,
  validateUploadFile,
} from '../helpers';
import { EN_UI_LABELS, ensureUiLabels, getBootCriticalStrings, getUniqueLabelCount } from '../i18n';
import { detectBrowserLanguage } from '../languages';
import { isThemeBrightness, isThemeMood, resolveBrightness } from '../themes';
import type { ChatMessage, EnvelopeDto, GoalDto } from '../types';

describe('API envelope and media helpers', () => {
  it('unwraps success envelope', () => {
    const result = unwrapEnvelope<{ ok: boolean }>(
      {
        status: true,
        statusCode: 200,
        data: { ok: true },
      },
      200
    );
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

describe('Language detection and UI label localization', () => {
  it('matches supported codes and falls back to hi-IN', () => {
    expect(detectBrowserLanguage('ta-IN')).toBe('ta-IN');
    expect(detectBrowserLanguage('mr')).toBe('mr-IN');
    expect(detectBrowserLanguage('od-IN')).toBe('od-IN');
    expect(detectBrowserLanguage('or')).toBe('od-IN');
    expect(detectBrowserLanguage('en-IN')).toBe('en-IN');
    expect(detectBrowserLanguage('en-US')).toBe('hi-IN');
    expect(detectBrowserLanguage('')).toBe('hi-IN');
  });

  it('loads and caches all UI labels in a single /translate/ui batch', async () => {
    let calls = 0;
    const labels = await ensureUiLabels('mr-IN', async ({ texts }) => {
      calls += 1;
      return { translations: texts.map((t) => `[mr] ${t}`) };
    });
    expect(calls).toBe(1);
    expect(labels.vaultBtn).toBe('[mr] Vault');

    const cachedLabels = await ensureUiLabels('mr-IN', async () => {
      throw new Error('Should not re-translate cached language');
    });
    expect(cachedLabels.vaultBtn).toBe('[mr] Vault');
  });

  it('retries transient 503 translate responses without leaking English', async () => {
    let failedOnce = false;
    const labels = await ensureUiLabels('ta-IN', async ({ texts }) => {
      if (!failedOnce) {
        failedOnce = true;
        throw new ApiError('SARVAM_UNAVAILABLE', 'Sarvam rate limit hit.', 503);
      }
      return { translations: texts.map((t) => `[ta] ${t}`) };
    });
    expect(failedOnce).toBe(true);
    expect(labels.vaultBtn).toBe('[ta] Vault');
  });
  it('keeps UI label batch under 200 unique strings, bundles Bhai copy, and has zero Bahi leaks', () => {
    expect(getUniqueLabelCount()).toBeLessThanOrEqual(200);
    expect(EN_UI_LABELS.bahiName).toBe('Bhai');
    expect(EN_UI_LABELS.askBahiBtn).toBe('Ask Bhai');
    expect(JSON.stringify(Object.values(EN_UI_LABELS))).not.toMatch(/bahi/i);
    const hiBoot = getBootCriticalStrings('hi-IN');
    expect(hiBoot?.wakingPassbook).toContain('पासबुक');
    expect(JSON.stringify(Object.values(hiBoot ?? {}))).not.toMatch(/बही|bahi/i);
    expect(getBootCriticalStrings('en-IN')?.wakingPassbook).toBe('Opening your passbook…');
  });

  it('localizes error codes and hides raw English parser text in non-English UI', () => {
    const rawErr = new ApiError('SARVAM_UNAVAILABLE', 'The AI returned an unreadable response.', 503);
    expect(localizeAppError(rawErr, 'hi-IN', EN_UI_LABELS)).toBe(EN_UI_LABELS.errAiUnavailable);
    expect(localizeAppError(rawErr, 'en-IN', EN_UI_LABELS)).toBe(EN_UI_LABELS.errAiUnavailable);
    expect(localizeAppError(new Error('Failed to fetch'), 'hi-IN', EN_UI_LABELS)).toBe(EN_UI_LABELS.errConnectApi);
  });

  it('resolves theme mood and system/light/dark brightness safely', () => {
    expect(isThemeMood('focus')).toBe(true);
    expect(isThemeMood('other')).toBe(false);
    expect(isThemeBrightness('dark')).toBe(true);
    expect(resolveBrightness('system', true)).toBe('dark');
    expect(resolveBrightness('system', false)).toBe('light');
    expect(resolveBrightness('light', true)).toBe('light');
  });
});

describe('File validation and message translation helpers', () => {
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

  it('collects and applies cached translations recursively while skipping ids and enums', () => {
    const msg: ChatMessage = {
      id: 'm1',
      sessionId: 's1',
      role: 'assistant',
      language: 'en-IN',
      text: 'Hello there',
      audioUrl: '/api/v1/media/audio/abc.wav',
      cardType: 'verification_result',
      cardPayload: {
        submissionId: 'sub123',
        goalId: 'g1',
        envelopeId: 'e1',
        verdict: 'verified',
        confidence: 92,
        title: 'Verified +₹20',
        reason: 'Matches handwritten notes.',
        unlockedInr: 20,
        rolledOverInr: 0,
        retryAvailable: false,
        steps: [
          {
            key: 'dhash',
            label: 'Image uniqueness',
            status: 'passed',
            detail: 'Fresh photo submitted.',
          },
        ],
      },
      suggestions: ['Start 2 pages'],
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    const grouped = collectTranslatableStringsBySource([msg], 'hi-IN');
    const strings = grouped.get('en-IN') ?? [];
    expect(strings).toContain('Hello there');
    expect(strings).toContain('Image uniqueness');
    expect(strings).toContain('Start 2 pages');
    expect(strings).not.toContain('verified');
    expect(strings).not.toContain('dhash');
    expect(strings).not.toContain('/api/v1/media/audio/abc.wav');

    const cache = new Map<string, string>([
      [translationCacheKey('en-IN', 'hi-IN', 'Hello there'), 'नमस्ते'],
      [translationCacheKey('en-IN', 'hi-IN', 'Image uniqueness'), 'छवि विशिष्टता'],
      [translationCacheKey('en-IN', 'hi-IN', 'Start 2 pages'), '2 पन्ने शुरू करें'],
    ]);
    const translated = applyMessageTranslations(msg, 'hi-IN', cache);
    expect(translated.language).toBe('hi-IN');
    expect(translated.text).toBe('नमस्ते');
    expect(translated.suggestions).toEqual(['2 पन्ने शुरू करें']);
    const payload = translated.cardPayload as {
      verdict: string;
      steps: { key: string; label: string; status: string }[];
    };
    expect(payload.verdict).toBe('verified');
    expect(payload.steps[0].key).toBe('dhash');
    expect(payload.steps[0].status).toBe('passed');
    expect(payload.steps[0].label).toBe('छवि विशिष्टता');
  });

  it('collects and translates practicality card and held proof messages while skipping enums', () => {
    const practicalityMsg: ChatMessage = {
      id: 'm-prac',
      sessionId: 's1',
      role: 'assistant',
      language: 'hi-IN',
      text: 'योजना तैयार है।',
      audioUrl: null,
      cardType: 'practicality',
      cardPayload: {
        verdict: 'accepted',
        score: 86,
        title: '10-दिन की अध्ययन योजना',
        reason: 'दैनिक लक्ष्य व्यावहारिक है।',
        summary: 'रोज़ 2 पन्ने पढ़ें और मुख्य बिंदु लिखें।',
        timeframeDays: 10,
        dailyMinutes: 25,
        allocatedInr: 200,
        totalDays: 10,
        todayItems: [{ title: '2 पन्ने पढ़ें', proofRequirement: 'हस्तलिखित नोट्स की फ़ोटो' }],
        counterProposal: null,
      },
      createdAt: '2026-12-27T10:00:00.000Z',
    };
    const heldMsg: ChatMessage = {
      id: 'm-held',
      sessionId: 's1',
      role: 'assistant',
      language: 'hi-IN',
      text: 'इनाम रोका गया है।',
      audioUrl: null,
      cardType: 'verification_result',
      cardPayload: {
        submissionId: 'sub-held',
        goalId: 'g1',
        envelopeId: 'e1',
        verdict: 'held',
        confidence: 68,
        title: 'समीक्षा लंबित',
        reason: 'फ़ोटो थोड़ी धुंधली है।',
        unlockedInr: 0,
        rolledOverInr: 0,
        retryAvailable: true,
        steps: [],
      },
      createdAt: '2026-12-27T10:05:00.000Z',
    };

    const grouped = collectTranslatableStringsBySource([practicalityMsg, heldMsg], 'en-IN');
    const strings = grouped.get('hi-IN') ?? [];
    expect(strings).toContain('2 पन्ने पढ़ें');
    expect(strings).toContain('फ़ोटो थोड़ी धुंधली है।');
    expect(strings).not.toContain('accepted');
    expect(strings).not.toContain('held');

    const cache = new Map<string, string>([
      [translationCacheKey('hi-IN', 'en-IN', '2 पन्ने पढ़ें'), 'Read 2 pages'],
      [translationCacheKey('hi-IN', 'en-IN', 'फ़ोटो थोड़ी धुंधली है।'), 'Photo is slightly blurry.'],
    ]);
    const [tPrac, tHeld] = [practicalityMsg, heldMsg].map((m) =>
      applyMessageTranslations(m, 'en-IN', cache)
    );
    expect((tPrac.cardPayload as { verdict: string; todayItems: { title: string }[] }).verdict).toBe('accepted');
    expect((tPrac.cardPayload as { todayItems: { title: string }[] }).todayItems[0].title).toBe('Read 2 pages');
    expect((tHeld.cardPayload as { verdict: string; reason: string }).verdict).toBe('held');
    expect((tHeld.cardPayload as { reason: string }).reason).toBe('Photo is slightly blurry.');
  });
});

describe('Workspace owner, countdown, and fallback wallet helpers', () => {
  it('generates and caches ownerId without window storage', () => {
    const first = getOrCreateOwnerId();
    const second = getOrCreateOwnerId();
    expect(first.length).toBeGreaterThanOrEqual(8);
    expect(second).toBe(first);
  });

  it('formats live countdown in HH:MM:SS and handles boundary states', () => {
    const now = Date.parse('2026-12-27T18:00:00.000Z');
    expect(formatCountdown('2026-12-27T21:30:05.000Z', now)).toBe('03:30:05');
    expect(formatCountdown('2026-12-27T17:00:00.000Z', now)).toBe('00:00:00');
    expect(formatCountdown(null, now)).toBeNull();
    expect(formatCountdown('not-a-date', now)).toBeNull();
  });

  it('builds fallback single-session wallet metrics accurately', () => {
    expect(buildFallbackWallet(null)).toEqual({
      allocatedInr: 0,
      lockedInr: 0,
      unlockedInr: 0,
      forfeitedInr: 0,
    });
    expect(
      buildFallbackWallet({
        id: 's1',
        name: null,
        preferredLanguage: 'en-IN',
        procrastinationType: 'overwhelm',
        vaultLockedInr: 180,
        vaultUnlockedInr: 20,
        vaultForfeitedInr: 0,
        currentStreak: 1,
        consecutiveMisses: 0,
        depositInr: 200,
        dailyBudgetInr: 20,
        durationDays: 10,
        onboardingComplete: true,
        createdAt: '2026-12-27T10:00:00.000Z',
      })
    ).toEqual({
      allocatedInr: 200,
      lockedInr: 180,
      unlockedInr: 20,
      forfeitedInr: 0,
    });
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
