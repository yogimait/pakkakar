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

export interface GoalDiscovery {
  timeframeDays: number;
  dailyMinutes: number;
}

export type DiscoveryField = 'timeframeDays' | 'dailyMinutes';

export interface OnboardingTurnResult {
  meaningful: boolean;
  reply: string;
  suggestions: string[];
  goal: GoalExtraction | null;
  diagnosis: DiagnosisResult | null;
  discovery?: GoalDiscovery | null;
  /** Fields the user has not explicitly stated yet; onboarding must ask, never assume. */
  missing?: DiscoveryField[];
}

export interface PracticalityResult {
  score: number;
  verdict: 'accepted' | 'rejected';
  reason: string;
  counterProposal: string | null;
  counterTitle?: string | null;
  counterMinutes?: number | null;
  counterDays?: number | null;
}

export interface PlanItem {
  title: string;
  proofRequirement: string;
}

export interface PlanDay {
  day: number;
  focus: string;
  items: PlanItem[];
}

export interface GoalPlan {
  summary: string;
  proofRule: string;
  days: PlanDay[];
}

export type ChatIntent = 'excuse' | 'stuck' | 'goal_change' | 'general' | 'proof_help' | 'gibberish' | 'off_topic';

export interface MessageAnalysis {
  intent: ChatIntent;
  meaningful: boolean;
  reply: string;
  suggestions: string[];
  overload?: 'genuine' | 'avoidance' | null;
  reason?: string | null;
  miniGoal?: string | null;
  newGoal?: GoalExtraction | null;
  /** Explicit user-stated timeline/minutes on a goal or duration change; null when not stated. */
  timeframeDays?: number | null;
  dailyMinutes?: number | null;
}

export interface ExcuseAnalysis {
  overload: 'genuine' | 'avoidance';
  reply: string;
  reason: string;
  miniGoal: string;
  suggestions: string[];
}

export interface MessageAnalysisInput {
  history: { role: 'user' | 'assistant'; text: string }[];
  userText: string;
  goalTitle: string | null;
  diagnosisType: string | null;
  language: string;
  streak?: number;
  unlockedInr?: number;
  lockedInr?: number;
  proofRule?: string | null;
  miniGoal?: string | null;
  checklist?: string[];
  practicalityScore?: number | null;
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
