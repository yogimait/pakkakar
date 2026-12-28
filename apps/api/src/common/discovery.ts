import type { GoalDiscovery } from '../sarvam/sarvam.types';
import { MAX_PLAN_DURATION_DAYS } from '../vault/ledger.logic';

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  panch: 5,
  paanch: 5,
};

const COUNT = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|panch|paanch)';
const WORD_EDGE_BEFORE = '(?<![\\p{L}\\p{M}])';
const WORD_EDGE_AFTER = '(?![\\p{L}\\p{M}])';
const TIMEFRAME_RE = new RegExp(
  `${WORD_EDGE_BEFORE}${COUNT}\\s*[- ]?\\s*(days?|din|दिन|ਦਿਨ|நாட்கள்|நாள்|రోజులు|రోజు|weeks?|wks?|hafte|haftey|हफ्ते|हफ्ता|ਹਫ਼ਤੇ|ਹਫਤੇ|வாரங்கள்|வாரம்|వారాలు|వారం|months?|mahin[ae]?|mahine|महीने|महीना|महिना|ਮਹੀਨੇ|ਮਹੀਨਾ|மாதங்கள்|மாதம்|నెలలు|నెల)${WORD_EDGE_AFTER}`,
  'giu',
);

const MINUTES_RE = new RegExp(
  `${WORD_EDGE_BEFORE}${COUNT}\\s*(?:focused\\s*)?[- ]?\\s*(minutes?|mins?|min|मिनट|मिनिट|ਮਿੰਟ|நிமிடம்|నిమిషం|hours?|hrs?|hr|ghant[ae]|घंटे|घंटा|ਘੰਟੇ|ਘੰਟਾ|மணி|గంట)${WORD_EDGE_AFTER}`,
  'giu',
);

const RELATIVE_TIMEFRAME_RE =
  /\b(?:next|this|coming|within|by|in|for)\s+(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|\d+)?\s*(?:days?|weeks?|months?|din|hafte|mahin[ae]?)\b/iu;
const RELATIVE_MINUTES_RE =
  /\b(?:half\s+an?\s+hour|aadha\s+ghanta|आधा\s+घंटा|next\s+hour|an?\s+hour)\b/iu;

function parseCount(raw: string): number {
  const key = raw.toLowerCase().trim();
  if (/^\d+(?:\.\d+)?$/.test(key)) return Number(key);
  return NUMBER_WORDS[key] ?? NaN;
}

function collectMatches(text: string, regex: RegExp): { count: number; unit: string } | null {
  regex.lastIndex = 0;
  let last: { count: number; unit: string } | null = null;
  for (const match of text.matchAll(regex)) {
    const count = parseCount(match[1]);
    if (Number.isFinite(count) && count > 0) last = { count, unit: (match[2] ?? '').toLowerCase() };
  }
  return last;
}

function timeframeUnitToDays(unit: string): number {
  if (/^(?:week|wks?|hafte|haftey|हफ्त|ਹਫ਼|ਹਫ|வார|వార)/u.test(unit)) return 7;
  if (/^(?:month|mahin|मही|महि|ਮਹੀ|மாத|నెల)/u.test(unit)) return 30;
  return 1;
}

function minutesUnitToMinutes(unit: string): number {
  if (/^(?:hour|hrs?|hr|ghant|घं|ਘੰ|மணி|గంట)/u.test(unit)) return 60;
  return 1;
}

/** Extract ONLY values the user explicitly stated; absent fields stay undefined (never defaulted). */
export function parseExplicitDiscovery(text: string): Partial<GoalDiscovery> {
  const cleaned = String(text ?? '');
  const result: Partial<GoalDiscovery> = {};
  const timeframe = collectMatches(cleaned, TIMEFRAME_RE);
  if (timeframe) {
    const days = Math.round(timeframe.count * timeframeUnitToDays(timeframe.unit));
    if (days >= 1 && days <= MAX_PLAN_DURATION_DAYS) result.timeframeDays = days;
  }
  const minutes = collectMatches(cleaned, MINUTES_RE);
  const halfHour =
    /\bhalf\s+an?\s+hour\b|\baadha\s+ghanta\b|आधा\s*घंटा|\b30\s*(?:min|mins|minutes?|मिनट)\b/iu.test(cleaned);
  if (halfHour) {
    result.dailyMinutes = 30;
  } else if (minutes) {
    const value = Math.round(minutes.count * minutesUnitToMinutes(minutes.unit));
    if (value >= 5) result.dailyMinutes = Math.min(180, value);
  }
  return result;
}

export function hasExplicitDiscoveryMention(text: string, field: 'timeframeDays' | 'dailyMinutes'): boolean {
  const cleaned = String(text ?? '');
  if (field === 'timeframeDays') {
    TIMEFRAME_RE.lastIndex = 0;
    return TIMEFRAME_RE.test(cleaned) || RELATIVE_TIMEFRAME_RE.test(cleaned);
  }
  MINUTES_RE.lastIndex = 0;
  return MINUTES_RE.test(cleaned) || RELATIVE_MINUTES_RE.test(cleaned);
}
