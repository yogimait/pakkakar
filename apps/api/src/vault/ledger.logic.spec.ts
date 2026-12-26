import {
  applyVaultMovement,
  assertVaultInvariant,
  finalRetakeVerdict,
  GENESIS_HASH,
  hashLedgerEntry,
  hammingDistance,
  isDuplicateDhash,
  splitDailyBudget,
  VaultBalances,
  verdictFromScore,
  verifyLedgerChain,
} from './ledger.logic';

describe('splitDailyBudget', () => {
  it('splits ₹20 across 1, 2 and 3 goals without losing a rupee', () => {
    expect(splitDailyBudget(20, 1)).toEqual([20]);
    expect(splitDailyBudget(20, 2)).toEqual([10, 10]);
    expect(splitDailyBudget(20, 3)).toEqual([7, 7, 6]);
    expect(splitDailyBudget(20, 3).reduce((a, b) => a + b, 0)).toBe(20);
    expect(splitDailyBudget(20, 0)).toEqual([]);
  });

  it('handles invalid and empty inputs', () => {
    expect(() => splitDailyBudget(-1, 2)).toThrow();
    expect(splitDailyBudget(20, 0)).toEqual([]);
  });
});

describe('vault movements and invariant', () => {
  const base: VaultBalances = { lockedInr: 200, unlockedInr: 0, forfeitedInr: 0 };

  it('deposit, unlock, downscale, forfeit keep locked + unlocked + forfeited == total', () => {
    let balances = applyVaultMovement({ lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 }, 'DEPOSIT', 200);
    expect(balances).toEqual(base);

    // Day 3 missed: fixed ₹20 forfeit, never redistributed.
    balances = applyVaultMovement(balances, 'FORFEIT', 20);
    expect(balances).toEqual({ lockedInr: 180, unlockedInr: 0, forfeitedInr: 20 });

    // Day 4 verified: +₹20 unlock.
    balances = applyVaultMovement(balances, 'UNLOCK', 20);
    expect(balances).toEqual({ lockedInr: 160, unlockedInr: 20, forfeitedInr: 20 });

    // Day 5 downscale verified: ₹10 unlock + ₹10 rollover (balances only add the unlock).
    balances = applyVaultMovement(balances, 'DOWNSCALE_UNLOCK', 10);
    balances = applyVaultMovement(balances, 'ROLLOVER', 10);
    expect(balances).toEqual({ lockedInr: 150, unlockedInr: 30, forfeitedInr: 20 });
    assertVaultInvariant(balances, 200);
  });

  it('never allows unlocking or forfeiting more than locked', () => {
    expect(() => applyVaultMovement(base, 'UNLOCK', 201)).toThrow();
    expect(() => applyVaultMovement({ lockedInr: 10, unlockedInr: 190, forfeitedInr: 0 }, 'FORFEIT', 20)).toThrow();
    expect(() => applyVaultMovement(base, 'UNLOCK', 0)).toThrow();
  });

  it('detects a broken invariant', () => {
    expect(() => assertVaultInvariant({ lockedInr: 100, unlockedInr: 20, forfeitedInr: 0 }, 200)).toThrow();
  });
});

describe('dHash duplicate logic', () => {
  it('computes hamming distance over hex nibbles', () => {
    expect(hammingDistance('0000000000000000', '0000000000000000')).toBe(0);
    expect(hammingDistance('0000000000000000', '0000000000000001')).toBe(1);
    expect(hammingDistance('0000000000000000', 'ffffffffffffffff')).toBe(64);
    expect(hammingDistance('abc', 'abcd')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('blocks reused/old photos and allows distinct photos', () => {
    const existing = ['8f3c1a2b4d5e6f70'];
    expect(isDuplicateDhash('8f3c1a2b4d5e6f70', existing)).toBe(true);
    expect(isDuplicateDhash('8f3c1a2b4d5e6f71', existing)).toBe(true);
    expect(isDuplicateDhash('0f0c0a0b0d0e0f00', existing)).toBe(false);
    expect(isDuplicateDhash('0000000000000000', [])).toBe(false);
  });
});

describe('verdict thresholds', () => {
  it('uses >=85 verified, 60-84 clarify, <60 rejected', () => {
    expect(verdictFromScore(85)).toBe('verified');
    expect(verdictFromScore(100)).toBe('verified');
    expect(verdictFromScore(84)).toBe('clarify');
    expect(verdictFromScore(60)).toBe('clarify');
    expect(verdictFromScore(59)).toBe('rejected');
    expect(verdictFromScore(0)).toBe('rejected');
  });

  it('retake is the last check: only >=85 passes', () => {
    expect(finalRetakeVerdict(85)).toBe('verified');
    expect(finalRetakeVerdict(84)).toBe('rejected');
  });
});

describe('hash-chained ledger', () => {
  const payload = {
    sessionId: 's1',
    type: 'DEPOSIT' as const,
    amountInr: 200,
    goalId: null,
    envelopeId: null,
    lockedAfterInr: 200,
    unlockedAfterInr: 0,
    forfeitedAfterInr: 0,
    createdAtIso: '2026-12-27T00:00:00.000Z',
  };

  it('hashes deterministically and chains entries', () => {
    const first = hashLedgerEntry(GENESIS_HASH, payload);
    expect(first).toHaveLength(64);
    expect(hashLedgerEntry(GENESIS_HASH, payload)).toBe(first);
    const second = hashLedgerEntry(first, { ...payload, type: 'UNLOCK', amountInr: 20, lockedAfterInr: 180, unlockedAfterInr: 20 });
    const entries = [
      { prevHash: GENESIS_HASH, entryHash: first },
      { prevHash: first, entryHash: second },
    ];
    expect(verifyLedgerChain(entries)).toBe(true);
    expect(verifyLedgerChain([{ prevHash: GENESIS_HASH, entryHash: first }, { prevHash: 'tampered', entryHash: second }])).toBe(false);
  });
});
