import type { LanguageCode } from './types';

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'hi-IN', nativeName: 'हिन्दी', englishName: 'Hindi' },
  { code: 'mr-IN', nativeName: 'मराठी', englishName: 'Marathi' },
  { code: 'ta-IN', nativeName: 'தமிழ்', englishName: 'Tamil' },
  { code: 'te-IN', nativeName: 'తెలుగు', englishName: 'Telugu' },
  { code: 'bn-IN', nativeName: 'বাংলা', englishName: 'Bengali' },
  { code: 'gu-IN', nativeName: 'ગુજરાતી', englishName: 'Gujarati' },
  { code: 'kn-IN', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada' },
  { code: 'ml-IN', nativeName: 'മലയാളം', englishName: 'Malayalam' },
  { code: 'pa-IN', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi' },
  { code: 'od-IN', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia' },
  { code: 'en-IN', nativeName: 'English', englishName: 'English' },
] as const;

const LANGUAGE_CODES = new Set<LanguageCode>(SUPPORTED_LANGUAGES.map((l) => l.code));

const INDIC_PREFIX_MAP: Record<string, LanguageCode> = {
  hi: 'hi-IN',
  mr: 'mr-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
  or: 'od-IN',
  od: 'od-IN',
};

export function isSupportedLanguage(value: string | null | undefined): value is LanguageCode {
  return Boolean(value && LANGUAGE_CODES.has(value as LanguageCode));
}

export function detectBrowserLanguage(rawLocale?: string | null): LanguageCode {
  const candidate = (rawLocale ?? (typeof navigator !== 'undefined' ? navigator.language : '')).trim();
  if (!candidate) return 'hi-IN';

  if (isSupportedLanguage(candidate)) {
    return candidate;
  }

  const base = candidate.toLowerCase().split(/[-_]/)[0];
  if (base && base in INDIC_PREFIX_MAP) {
    return INDIC_PREFIX_MAP[base];
  }

  return 'hi-IN';
}

export function getLanguageOption(code: LanguageCode): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}
