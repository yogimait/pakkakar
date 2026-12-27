import type {
  DailyEnvelope,
  Goal,
  Message,
  ProgressCard,
  Session,
  VaultLedgerEntry,
} from '@prisma/client';
import { todayCutoffIso } from './ist';

function planSummaryOf(session: Pick<Session, 'planJson' | 'preferredLanguage'>): string | null {
  const planJson = session.planJson;
  if (!planJson || typeof planJson !== 'object' || Array.isArray(planJson)) return null;
  const record = planJson as Record<string, unknown>;
  if (record.rejected === true) return null;
  if (record.summaryLanguage === session.preferredLanguage && typeof record.summaryLocalized === 'string') {
    return record.summaryLocalized;
  }
  return typeof record.summary === 'string' ? record.summary : null;
}

export function toSessionDto(session: Session) {
  return {
    id: session.id,
    name: session.name,
    ownerId: session.ownerId ?? null,
    preferredLanguage: session.preferredLanguage,
    procrastinationType: session.procrastinationType,
    vaultLockedInr: session.vaultLockedInr,
    vaultUnlockedInr: session.vaultUnlockedInr,
    vaultForfeitedInr: session.vaultForfeitedInr,
    currentStreak: session.currentStreak,
    consecutiveMisses: session.consecutiveMisses,
    depositInr: session.depositInr,
    dailyBudgetInr: session.dailyBudgetInr,
    durationDays: session.durationDays,
    onboardingComplete: session.onboardingComplete,
    onboardingTurns: session.onboardingTurns,
    practicalityScore: session.practicalityScore ?? null,
    planSummary: planSummaryOf(session),
    cutoffAt: todayCutoffIso(),
    createdAt: session.createdAt.toISOString(),
  };
}

export function toGoalDto(goal: Goal) {
  return {
    id: goal.id,
    sessionId: goal.sessionId,
    title: goal.title,
    category: goal.category.toLowerCase(),
    dailyStakeInr: goal.dailyStakeInr,
    proofRule: goal.proofRule,
    status: goal.status.toLowerCase(),
    createdAt: goal.createdAt.toISOString(),
  };
}

export function toEnvelopeDto(envelope: DailyEnvelope) {
  return {
    id: envelope.id,
    goalId: envelope.goalId,
    dateIst: envelope.dateIst,
    amountInr: envelope.amountInr,
    status: envelope.status.toLowerCase(),
    kind: envelope.kind.toLowerCase(),
    miniGoal: envelope.miniGoal,
    downscaleAccepted: envelope.downscaleAccepted,
  };
}

export function toLedgerDto(entry: VaultLedgerEntry) {
  return {
    id: entry.id,
    envelopeId: entry.envelopeId,
    goalId: entry.goalId,
    type: entry.type.toLowerCase(),
    amountInr: entry.amountInr,
    lockedAfterInr: entry.lockedAfterInr,
    unlockedAfterInr: entry.unlockedAfterInr,
    forfeitedAfterInr: entry.forfeitedAfterInr,
    prevHash: entry.prevHash,
    entryHash: entry.entryHash,
    createdAt: entry.createdAt.toISOString(),
  };
}

function toSuggestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function toChatMessageDto(message: Message) {
  return {
    id: message.id,
    sessionId: message.sessionId,
    role: message.role.toLowerCase(),
    language: message.language,
    text: message.text,
    audioUrl: message.audioUrl,
    cardType: message.cardType,
    cardPayload: message.cardPayloadJson ?? null,
    suggestions: toSuggestions(message.suggestionsJson),
    createdAt: message.createdAt.toISOString(),
  };
}

export function toProgressCardDto(card: ProgressCard) {
  return {
    id: card.id,
    goalId: card.goalId ?? '',
    title: card.title,
    extractedText: card.extractedText,
    language: card.language,
    createdAt: card.createdAt.toISOString(),
  };
}
