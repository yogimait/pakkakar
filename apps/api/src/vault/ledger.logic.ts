import { createHash } from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);
export const VERIFIED_MIN_SCORE = 80;
export const CLARIFY_MIN_SCORE = 60;
export const DHASH_DUPLICATE_MAX_DISTANCE = 8;

export type LedgerMovement =
  | 'DEPOSIT'
  | 'UNLOCK'
  | 'DOWNSCALE_UNLOCK'
  | 'ROLLOVER'
  | 'FORFEIT';

export interface VaultBalances {
  lockedInr: number;
  unlockedInr: number;
  forfeitedInr: number;
}

export interface LedgerHashPayload {
  sessionId: string;
  type: LedgerMovement;
  amountInr: number;
  goalId: string | null;
  envelopeId: string | null;
  lockedAfterInr: number;
  unlockedAfterInr: number;
  forfeitedAfterInr: number;
  createdAtIso: string;
}

export class VaultInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultInvariantError';
  }
}

/**
 * Deterministic escrow rules. LLM output never decides balances; these functions do.
 */
export function applyVaultMovement(
  balances: VaultBalances,
  movement: LedgerMovement,
  amountInr: number,
): VaultBalances {
  if (!Number.isInteger(amountInr) || amountInr <= 0) {
    throw new VaultInvariantError('Ledger amount must be a positive integer rupee value.');
  }
  switch (movement) {
    case 'DEPOSIT':
      return { ...balances, lockedInr: balances.lockedInr + amountInr };
    case 'UNLOCK':
    case 'DOWNSCALE_UNLOCK':
      if (amountInr > balances.lockedInr) {
        throw new VaultInvariantError('Unlock exceeds locked vault balance.');
      }
      return {
        ...balances,
        lockedInr: balances.lockedInr - amountInr,
        unlockedInr: balances.unlockedInr + amountInr,
      };
    case 'FORFEIT':
      if (amountInr > balances.lockedInr) {
        throw new VaultInvariantError('Forfeit exceeds locked vault balance.');
      }
      return {
        ...balances,
        lockedInr: balances.lockedInr - amountInr,
        forfeitedInr: balances.forfeitedInr + amountInr,
      };
    case 'ROLLOVER':
      // Stays locked; only moves between envelopes. Balances do not change.
      return { ...balances };
  }
}

export function assertVaultInvariant(
  balances: VaultBalances,
  totalDepositedInr: number,
): void {
  if (balances.lockedInr < 0 || balances.unlockedInr < 0 || balances.forfeitedInr < 0) {
    throw new VaultInvariantError('Vault balances cannot be negative.');
  }
  const sum = balances.lockedInr + balances.unlockedInr + balances.forfeitedInr;
  if (sum !== totalDepositedInr) {
    throw new VaultInvariantError(
      `Vault invariant broken: ${sum} != ${totalDepositedInr} total deposited.`,
    );
  }
}

/**
 * Splits the daily budget proportionally across active goals with integer rupees.
 * Remainder rupees go to the first goals so the split always sums to the budget.
 */
export function splitDailyBudget(budgetInr: number, goalCount: number): number[] {
  if (!Number.isInteger(budgetInr) || budgetInr < 0) {
    throw new VaultInvariantError('Daily budget must be a non-negative integer.');
  }
  if (!Number.isInteger(goalCount) || goalCount <= 0) return [];
  const base = Math.floor(budgetInr / goalCount);
  const remainder = budgetInr - base * goalCount;
  return Array.from({ length: goalCount }, (_, index) => base + (index < remainder ? 1 : 0));
}

export const MAX_PLAN_DURATION_DAYS = 90;

/** Base daily stake for a user-stated duration; any deposit remainder goes to the final day. */
export function baseDailyBudget(depositInr: number, durationDays: number): number {
  const days = Math.max(1, Math.min(MAX_PLAN_DURATION_DAYS, Math.floor(durationDays)));
  return Math.max(1, Math.floor(Math.max(0, depositInr) / days));
}

/** Remainder rupees from splitting a deposit across a duration (0 for divisible plans like ₹200/10d). */
export function planRemainderInr(depositInr: number, durationDays: number, baseDailyBudgetInr: number): number {
  const days = Math.max(1, Math.floor(durationDays));
  return Math.max(0, depositInr - baseDailyBudgetInr * days);
}

/** Exact daily envelope budget for dayIndex (0-based); final day absorbs the stored plan remainder. */
export function dailyBudgetForDay(
  baseDailyBudgetInr: number,
  durationDays: number,
  dayIndex: number,
  remainderInr = 0,
): number {
  const days = Math.max(1, Math.floor(durationDays));
  if (dayIndex < 0 || dayIndex >= days) return 0;
  return Math.max(0, baseDailyBudgetInr + (dayIndex === days - 1 ? Math.max(0, remainderInr) : 0));
}

export function hammingDistance(hexA: string, hexB: string): number {
  if (hexA.length !== hexB.length) return Number.MAX_SAFE_INTEGER;
  let distance = 0;
  for (let i = 0; i < hexA.length; i += 1) {
    const a = parseInt(hexA[i], 16);
    const b = parseInt(hexB[i], 16);
    let xor = a ^ b;
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
}

export function isDuplicateDhash(
  candidateHash: string,
  existingHashes: string[],
  maxDistance: number = DHASH_DUPLICATE_MAX_DISTANCE,
): boolean {
  return existingHashes.some((hash) => hammingDistance(candidateHash, hash) <= maxDistance);
}

export type PrismVerdict = 'verified' | 'clarify' | 'rejected';

export function verdictFromScore(score: number): PrismVerdict {
  if (score >= VERIFIED_MIN_SCORE) return 'verified';
  if (score >= CLARIFY_MIN_SCORE) return 'clarify';
  return 'rejected';
}

/** Retake is the last live check: only a clear pass unlocks, everything else is final reject. */
export function finalRetakeVerdict(score: number): 'verified' | 'rejected' {
  return score >= VERIFIED_MIN_SCORE ? 'verified' : 'rejected';
}

export function hashLedgerEntry(prevHash: string, payload: LedgerHashPayload): string {
  return createHash('sha256')
    .update(`${prevHash}|${JSON.stringify(payload)}`)
    .digest('hex');
}

export function verifyLedgerChain(
  entries: { prevHash: string; entryHash: string }[],
  expectedFirstPrev: string = GENESIS_HASH,
): boolean {
  let prev = expectedFirstPrev;
  for (const entry of entries) {
    if (entry.prevHash !== prev) return false;
    prev = entry.entryHash;
  }
  return true;
}
