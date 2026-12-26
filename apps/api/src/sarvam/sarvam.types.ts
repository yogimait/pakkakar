export type ProcrastinationType =
  | 'blank_page_freeze'
  | 'overwhelm'
  | 'distraction_loop'
  | 'perfectionism';

export type GoalCategory = 'reading' | 'cleaning' | 'fitness' | 'study' | 'custom';

export interface DiagnosisResult {
  procrastinationType: ProcrastinationType;
  title: string;
  summary: string;
  dailyBehavior: string;
  confidence: number;
}

export interface GoalExtraction {
  title: string;
  category: GoalCategory;
  proofRule: string;
}

export interface OverloadResult {
  verdict: 'genuine_overload' | 'avoidance';
  score: number;
  miniGoal: string;
  reason: string;
}

export interface FirstStepPlan {
  summary: string;
  briefScript: string;
  steps: { title: string; minutes: number }[];
}

export interface ClefResult {
  relevance: number;
  authenticity: number;
  raw?: unknown;
}

export interface PrismInput {
  goalTitle: string;
  proofRule: string;
  extractedText: string;
  followupQuestion: string;
  followupAnswer: string;
  clef: ClefResult;
  retakeClef?: ClefResult;
  isRetake: boolean;
  retakeCount: number;
}

export interface PrismVerdictResult {
  score: number;
  reasoning: string;
  raw?: unknown;
}

export interface TranscribeResult {
  transcript: string;
  languageCode?: string | null;
}

export interface TtsResult {
  audioUrl: string;
  hash: string;
  cached: boolean;
}

export const SUPPORTED_LANGUAGES = [
  'hi-IN',
  'mr-IN',
  'ta-IN',
  'te-IN',
  'bn-IN',
  'gu-IN',
  'kn-IN',
  'ml-IN',
  'pa-IN',
  'od-IN',
  'en-IN',
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number];

export function isSupportedLanguage(value: string): value is LanguageCode {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}
