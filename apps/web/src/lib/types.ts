export type LanguageCode =
  | 'hi-IN'
  | 'mr-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'bn-IN'
  | 'gu-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'pa-IN'
  | 'od-IN'
  | 'en-IN';

export type ProcrastinationType =
  | 'blank_page_freeze'
  | 'overwhelm'
  | 'distraction_loop'
  | 'perfectionism';

export type GoalCategory = 'reading' | 'cleaning' | 'fitness' | 'study' | 'custom';

export type EnvelopeStatus =
  | 'locked'
  | 'unlocked'
  | 'partial_downscale'
  | 'forfeited'
  | 'rolled_over';

export type ChecklistStatus =
  | 'pending'
  | 'verifying'
  | 'verified'
  | 'held'
  | 'forfeited';

export type CardType =
  | 'diagnosis'
  | 'practicality'
  | 'first_step'
  | 'downscale'
  | 'proof_request'
  | 'verification_result'
  | 'recalibrate';

export interface SessionDto {
  id: string;
  name: string | null;
  ownerId?: string | null;
  preferredLanguage: LanguageCode;
  procrastinationType: ProcrastinationType | null;
  vaultLockedInr: number;
  vaultUnlockedInr: number;
  vaultForfeitedInr: number;
  currentStreak: number;
  consecutiveMisses: number;
  depositInr: number;
  dailyBudgetInr: number;
  durationDays: number;
  onboardingComplete: boolean;
  practicalityScore?: number | null;
  planSummary?: string | null;
  cutoffAt?: string;
  createdAt: string;
}

export interface ChecklistItemDto {
  id: string;
  sessionId: string;
  dayNumber: number;
  dateIst: string;
  orderIndex: number;
  title: string;
  proofRequirement: string;
  status: ChecklistStatus;
}

export interface WalletDto {
  allocatedInr: number;
  lockedInr: number;
  unlockedInr: number;
  forfeitedInr: number;
}

export interface WorkspaceSummary {
  id: string;
  title: string;
  category: string | null;
  status: 'onboarding' | 'active' | 'archived' | 'completed';
  preferredLanguage: LanguageCode;
  allocatedInr: number;
  dailyStakeInr: number;
  vaultLockedInr: number;
  vaultUnlockedInr: number;
  vaultForfeitedInr: number;
  currentStreak: number;
  onboardingComplete: boolean;
  practicalityScore: number | null;
  planSummary: string | null;
  todayChecklistDone: number;
  todayChecklistTotal: number;
  todayEnvelopeAmountInr: number | null;
  todayEnvelopeStatus: string | null;
  nextCutoffAt: string;
  updatedAt: string;
}

export interface WorkspacesResponse {
  ownerId: string;
  wallet: WalletDto;
  workspaces: WorkspaceSummary[];
}

export interface ChecklistResponse {
  items: ChecklistItemDto[];
  done: number;
  total: number;
  cutoffAt: string;
}

export interface GoalDto {
  id: string;
  sessionId: string;
  title: string;
  category: GoalCategory;
  dailyStakeInr: number;
  proofRule: string;
  status: 'active' | 'archived' | 'completed';
  createdAt: string;
}

export interface EnvelopeDto {
  id: string;
  goalId: string;
  dateIst: string;
  amountInr: number;
  status: EnvelopeStatus;
  kind: 'daily' | 'buffer';
  miniGoal: string | null;
  downscaleAccepted: boolean;
}

export interface LedgerEntryDto {
  id: string;
  envelopeId: string | null;
  goalId: string | null;
  type: 'deposit' | 'unlock' | 'downscale_unlock' | 'rollover' | 'forfeit';
  amountInr: number;
  lockedAfterInr: number;
  unlockedAfterInr: number;
  forfeitedAfterInr: number;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface VaultDto {
  session: SessionDto;
  goals: GoalDto[];
  envelopes: EnvelopeDto[];
  ledger: LedgerEntryDto[];
}

export interface ProgressCardDto {
  id: string;
  goalId: string;
  title: string;
  extractedText: string;
  language: string;
  createdAt: string;
}

export interface DiagnosisCardPayload {
  procrastinationType: ProcrastinationType;
  title: string;
  summary: string;
  dailyBehavior: string;
  confidence: number;
}

export interface PracticalityCardPayload {
  verdict: 'accepted' | 'rejected';
  score: number;
  title: string;
  reason: string;
  summary: string | null;
  timeframeDays: number;
  dailyMinutes: number;
  allocatedInr: number;
  totalDays: number;
  todayItems: { title: string; proofRequirement: string }[];
  counterProposal: string | null;
}

export interface FirstStepCardPayload {
  goalTitle: string;
  steps: { title: string; minutes: number }[];
  extractedSummary: string;
  briefScript: string;
  audioUrl: string | null;
  durationSeconds: number;
}

export interface DownscaleCardPayload {
  goalId: string;
  envelopeId: string;
  originalGoal: string;
  miniGoal: string;
  reason: string;
  overloadScore: number;
  unlockInr: number;
  rolloverInr: number;
  accepted: boolean;
}

export interface ProofRequestCardPayload {
  submissionId: string;
  goalId: string;
  envelopeId: string;
  mode: 'followup' | 'retake';
  question: string;
  instruction: string;
  retryAllowed: boolean;
}

export interface VerificationResultCardPayload {
  submissionId: string;
  goalId: string;
  envelopeId: string;
  verdict: 'verified' | 'clarify' | 'rejected' | 'held';
  confidence: number;
  title: string;
  reason: string;
  unlockedInr: number;
  rolledOverInr: number;
  retryAvailable: boolean;
  steps: {
    key: 'dhash' | 'clef' | 'document_ai' | 'followup' | 'prism';
    label: string;
    status: 'passed' | 'failed' | 'skipped' | 'info';
    detail: string;
  }[];
}

export interface RecalibrateCardPayload {
  title: string;
  message: string;
  consecutiveMisses: number;
  options: {
    key: 'shrink_goal' | 'update_diagnosis' | 'keep_going';
    label: string;
    description: string;
  }[];
  currentDailyBudgetInr: number;
  suggestedDailyBudgetInr: number;
}

export type CardPayload =
  | DiagnosisCardPayload
  | PracticalityCardPayload
  | FirstStepCardPayload
  | DownscaleCardPayload
  | ProofRequestCardPayload
  | VerificationResultCardPayload
  | RecalibrateCardPayload;

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  language: string;
  text: string;
  audioUrl: string | null;
  cardType: CardType | null;
  cardPayload: CardPayload | null;
  suggestions?: string[];
  createdAt: string;
}

export interface HealthResponse {
  status: 'ok';
  sarvamProvider: 'live' | 'mock';
  timeIst: string;
}

export interface SessionStateResponse {
  session: SessionDto;
  goals: GoalDto[];
  messages: ChatMessage[];
  checklist?: ChecklistItemDto[];
  cutoffAt?: string;
}

export interface ChatReplyResponse {
  userMessage: ChatMessage;
  replies: ChatMessage[];
  session: SessionDto;
}

export interface CreateGoalResponse {
  goal: GoalDto;
  envelope: EnvelopeDto | null;
  session: SessionDto;
}

export interface MessagesSessionResponse {
  messages: ChatMessage[];
  session: SessionDto;
}

export interface RecalibrateResponse {
  message: ChatMessage;
  session: SessionDto;
}

export interface ApiSuccessEnvelope<T> {
  status: true;
  statusCode: number;
  data: T;
}

export interface ApiErrorEnvelope {
  status: false;
  statusCode: number;
  message: string;
  error: {
    code: string;
    details?: unknown;
  };
}

export type ApiEnvelope<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;
