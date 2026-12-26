# Deterministic Vault Ledger

Sources: `apps/api/src/vault/ledger.logic.ts` (pure), `apps/api/src/vault/vault.service.ts` (transactional). Tests: `apps/api/src/vault/ledger.logic.spec.ts`.

## Invariant

`vaultLockedInr + vaultUnlockedInr + vaultForfeitedInr == depositInr` at every ledger append. `appendLedger` computes the next balances with `applyVaultMovement`, runs `assertVaultInvariant`, writes the hash-chained entry, updates the session balances, and advances `ledgerHeadHash` inside one Prisma transaction. Any ledger mutation that would make a balance negative throws and rolls back.

## Session defaults

- Simulated deposit: **₹200** locked at session creation (`DEPOSIT` ledger entry, note "Simulated deposit locked").
- Daily budget: **₹20**, duration **10 days**. Each day's budget is split across active daily goals.
- Reward amounts are integer rupees. No real money moves.

## Movements

| Ledger type | Effect | Used when |
|---|---|---|
| `DEPOSIT` | locked += amount | Session created |
| `UNLOCK` | locked -= amount, unlocked += amount | Full daily envelope verified |
| `DOWNSCALE_UNLOCK` | locked -= amount, unlocked += amount | Accepted mini-goal verified; amount = `min(10, envelope.amountInr)` |
| `ROLLOVER` | balances unchanged (stays locked, moves to `BUFFER` envelope) | Remainder of an accepted mini-goal envelope (`amountInr - unlock`) |
| `FORFEIT` | locked -= amount, forfeited += amount | 3:00 AM IST settlement of a missed day |

## Rules and edge cases

1. **Missed day, no backlog.** At settlement every `DAILY` envelope with `dateIst < today` still `LOCKED` becomes `FORFEITED` with a `FORFEIT` entry for its full amount. Forfeited money is never redistributed; missed tasks never roll over.
2. **2+ consecutive misses.** If a session has a forfeited envelope dated yesterday, `consecutiveMisses` increments (once per settlement run); otherwise it is left as-is and `currentStreak` resets to 0. When `consecutiveMisses >= 2`, settlement adds an assistant `recalibrate` card with options: shrink daily target (suggested `max(5, round(budget * 0.75))`), update coaching style, or keep going. `POST /sessions/:id/recalibrate` applies the choice and resets the miss counter (shrinking also resyncs today's locked envelopes).
3. **Smart Downscale rollover.** `POST /downscale/accept` stores `downscaleAccepted` on today's locked envelope. On verification, ₹10 (or the envelope amount if smaller) moves to `unlocked`, the remainder moves to a session `BUFFER` envelope (`kind=BUFFER`, `goalId=null`, locked) with a `ROLLOVER` entry, the original envelope becomes `PARTIAL_DOWNSCALE`, and `settledAt` is set. A buffer envelope is created once per session and accumulates later rollovers.
4. **Multiple goals per day.** `splitDailyBudget(budget, count)` gives `floor(budget/count)` to each and distributes the remainder +1 to the earliest goals: ₹20 with 2 goals -> ₹10 + ₹10; 3 goals -> ₹7 + ₹7 + ₹6. `syncTodayEnvelopes` subtracts already-settled amounts for today and splits only the remaining budget across `LOCKED` envelopes. Rebalancing locked envelopes changes amounts only, no ledger entry, because totals stay locked.
5. **3:00 AM IST cutoff.** `istDateKey` shifts timestamps by +2.5 hours before taking the UTC date, so 00:00–02:59 IST belongs to the previous business date. Cron `0 3 * * * Asia/Kolkata` calls `settleDueEnvelopes`.
6. **Unlock once.** `unlockForVerifiedProof` requires the envelope to still be `LOCKED`; otherwise it throws `INVALID_STATE`. The proof verification path runs unlock + proof status update + progress card creation in one transaction, so a double unlock cannot happen.
7. **Hash chain.** `hashLedgerEntry(prevHash, payload)` uses SHA-256 over `prevHash|JSON(payload)` and genesis is 64 zero characters. Changing any payload field or link breaks `verifyLedgerChain`.

## Money paths

- Normal verify: `unlockForVerifiedProof` -> `UNLOCK` + envelope `UNLOCKED` + streak +1 + `consecutiveMisses = 0`.
- Downscale verify: `DOWNSCALE_UNLOCK`, optional `ROLLOVER` to buffer, envelope `PARTIAL_DOWNSCALE`, streak +1.
- Settlement: one `FORFEIT` per due envelope, session streak 0, optional recalibrate card.

## Test coverage

`ledger.logic.spec.ts` proves: budget split sums (1/2/3 goals), full escrow walk (deposit 200, forfeit 20, unlock 20, downscale 10+10 rollover -> locked 150, unlocked 30, forfeited 20, invariant holds), over-unlock/over-forfeit rejection, broken invariant detection, dHash hamming + duplicate threshold, verdict thresholds (85 / 60), retake finality, deterministic hash chain + tamper detection.

Related: [[Data-Model]], [[Proof-Pipeline]], [[Architecture]]
