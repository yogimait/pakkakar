import type {
  DailyEnvelope,
  Goal,
  Message,
  ProgressCard,
  Session,
  VaultLedgerEntry,
} from '@prisma/client';

export function toSessionDto(session: Session) {
  return {
    id: session.id,
    name: session.name,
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
