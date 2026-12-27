import { Injectable } from '@nestjs/common';
import { SarvamService } from '../sarvam/sarvam.service';

const SKIP_KEYS = new Set([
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
]);

function isTranslatableString(value: unknown): value is string {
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

function collectStrings(value: unknown, key: string | null, out: string[], skip: Set<string>): void {
  if (typeof value === 'string') {
    if ((!key || !skip.has(key)) && isTranslatableString(value)) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, key, out, skip);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      collectStrings(child, childKey, out, skip);
    }
  }
}

function applyStrings(value: unknown, key: string | null, map: Map<string, string>, skip: Set<string>): unknown {
  if (typeof value === 'string') {
    if ((!key || !skip.has(key)) && isTranslatableString(value)) {
      return map.get(value) ?? value;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => applyStrings(item, key, map, skip));
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      result[childKey] = applyStrings(child, childKey, map, skip);
    }
    return result;
  }
  return value;
}

/**
 * Translates deterministic server-generated text/card strings into the session language
 * via Mayura. LLM-generated content is created directly in the session language and must
 * not pass through here.
 */
@Injectable()
export class LocalizationService {
  constructor(private readonly sarvam: SarvamService) {}

  async localizeText(text: string, language: string): Promise<string> {
    if (language === 'en-IN' || !isTranslatableString(text)) return text;
    const [translated] = await this.sarvam.translate([text], language, 'en-IN');
    return translated?.trim() || text;
  }

  async localizeStrings(values: string[], language: string): Promise<Map<string, string>> {
    const unique = [...new Set(values.filter((value) => isTranslatableString(value)))];
    const map = new Map<string, string>();
    if (language === 'en-IN' || !unique.length) return map;
    // Mayura takes one input string per request; run small concurrent waves to keep latency sane.
    const waveSize = 4;
    for (let index = 0; index < unique.length; index += waveSize) {
      const wave = unique.slice(index, index + waveSize);
      const translations = await Promise.all(
        wave.map((value) => this.sarvam.translate([value], language, 'en-IN')),
      );
      wave.forEach((value, waveIndex) => {
        const translated = translations[waveIndex]?.[0]?.trim();
        if (translated) map.set(value, translated);
      });
    }
    return map;
  }

  async localizeContent(
    text: string,
    cardPayload: Record<string, unknown> | null | undefined,
    language: string,
    alreadyLocalizedKeys: string[] = [],
  ): Promise<{ text: string; cardPayload: Record<string, unknown> | null }> {
    if (language === 'en-IN') {
      return { text, cardPayload: cardPayload ?? null };
    }
    const skip = new Set<string>([...SKIP_KEYS, ...alreadyLocalizedKeys]);
    const strings: string[] = [];
    if (isTranslatableString(text)) strings.push(text);
    if (cardPayload) collectStrings(cardPayload, null, strings, skip);
    const map = await this.localizeStrings(strings, language);
    return {
      text: map.get(text) ?? text,
      cardPayload: cardPayload ? (applyStrings(cardPayload, null, map, skip) as Record<string, unknown>) : null,
    };
  }
}
