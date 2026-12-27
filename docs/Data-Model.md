# Data Model

Schema: `apps/api/prisma/schema.prisma`. Migration: `apps/api/prisma/migrations/20261226204529_init`. API DTO mapping lives in `apps/api/src/common/mappers.ts` (Prisma enums are UPPERCASE, JSON DTO values are lowercase).

## Tables

| Model | Purpose | Key fields |
|---|---|---|
| `Session` | Anonymous zero-login account + vault state | `preferredLanguage`, `procrastinationType`, `vaultLockedInr`, `vaultUnlockedInr`, `vaultForfeitedInr`, `currentStreak`, `consecutiveMisses`, `depositInr` (200), `dailyBudgetInr` (20), `durationDays` (10), `onboardingTurns`, `onboardingComplete`, `isDemo`, `ledgerHeadHash` |
| `Goal` | One daily goal under a session | `sessionId`, `title`, `category` (`READING|CLEANING|FITNESS|STUDY|CUSTOM`), `dailyStakeInr`, `proofRule`, `status` (`ACTIVE|ARCHIVED|COMPLETED`) |
| `DailyEnvelope` | Fixed daily money slice per goal/day (+ buffer envelopes) | `sessionId`, `goalId?` (nullable for buffer), `dateIst` (`YYYY-MM-DD`, business day), `amountInr`, `status` (`LOCKED|UNLOCKED|PARTIAL_DOWNSCALE|FORFEITED|ROLLED_OVER`), `kind` (`DAILY|BUFFER`), `miniGoal?`, `downscaleAccepted`, `retakeClaimedByProofId?`, `settledAt?`; unique `(goalId, dateIst, kind)` |
| `Message` | Chat history + typed cards | `sessionId`, `role` (`USER|ASSISTANT`), `language` (BCP-47 code the stored text/card is in, default `en-IN`), `text`, `audioUrl?`, `cardType?`, `cardPayloadJson?` |
| `ProofSubmission` | One verification attempt | `sessionId`, `goalId`, `envelopeId`, `imageDhash`, `retakeDhash?`, `extractedText?`, `clefScoresJson?`, `followupQuestion?`, `followupAnswer?`, `retryCount`, `prismVerdictJson?`, `finalStatus` (`PENDING|CLARIFY|VERIFIED|REJECTED`), `confidence?`, `failureReason?` |
| `VaultLedgerEntry` | Append-only hash-chained ledger | `sessionId`, `goalId?`, `envelopeId?`, `type` (`DEPOSIT|UNLOCK|DOWNSCALE_UNLOCK|ROLLOVER|FORFEIT`), `amountInr`, `lockedAfterInr`, `unlockedAfterInr`, `forfeitedAfterInr`, `prevHash`, `entryHash`, `note?` |
| `ProgressCard` | Revision/progress vault cards | `sessionId`, `goalId?`, `proofId?` unique, `title`, `extractedText`, `language` |

## Relationships

```mermaid
erDiagram
  Session ||--o{ Goal : has
  Session ||--o{ DailyEnvelope : owns
  Session ||--o{ Message : has
  Session ||--o{ ProofSubmission : has
  Session ||--o{ VaultLedgerEntry : has
  Session ||--o{ ProgressCard : has
  Goal ||--o{ DailyEnvelope : allocates
  Goal ||--o{ ProofSubmission : verified_by
  DailyEnvelope ||--o{ ProofSubmission : settles
  DailyEnvelope ||--o{ VaultLedgerEntry : moves
  ProofSubmission ||--o| ProgressCard : produces
```

All session-owned rows cascade on session delete. `VaultLedgerEntry.envelopeId` is `SetNull` on envelope delete. `ProgressCard.proofId` is unique and `SetNull` on proof delete.

## Envelope lifecycle

```mermaid
stateDiagram-v2
  [*] --> LOCKED: goal created / day rollover sync
  LOCKED --> UNLOCKED: proof verified (+ full amount unlocked)
  LOCKED --> PARTIAL_DOWNSCALE: accepted mini-goal verified (+10 unlocked, remainder rolled to BUFFER envelope)
  LOCKED --> FORFEITED: 3:00 AM IST settlement for missed day
```

- `ROLLED_OVER` exists in the enum for future use; current rollover is represented by a `BUFFER` envelope with `status=LOCKED`.
- Business date (`dateIst`) uses the 3:00 AM IST cutoff (`common/ist.ts`): timestamps from 00:00 to 02:59 IST belong to the previous date.
- `syncTodayEnvelopes` runs on vault/chat/proof access and creates today's envelopes for active goals. Rebalancing touches only `LOCKED` daily envelopes so settled envelopes never change.

## Ledger chain

Each session keeps `ledgerHeadHash` (last entry hash) with genesis `"0" * 64`. A new entry hashes `prevHash|JSON(payload)` with SHA-256 where payload = `{sessionId, type, amountInr, goalId, envelopeId, lockedAfterInr, unlockedAfterInr, forfeitedAfterInr, createdAtIso}`. `verifyLedgerChain` checks the links. The full rule set is in [[Ledger]].

## Proof statuses

- `PENDING`: photo accepted through dHash/Clef/Document AI, follow-up question asked, waiting for answer.
- `CLARIFY`: Prism scored 60–84 and one retake is available; a `proof_request` card with `mode: retake` follows.
- `VERIFIED`: Prism ≥ 85 (or retake ≥ 85); envelope settled and progress card created in one transaction.
- `REJECTED`: duplicate, Prism < 60, failed retake, or borderline with no retry left. Envelope stays locked (will forfeit at settlement if not later settled).

Related: [[Architecture]], [[Ledger]], [[Proof-Pipeline]], [[API]]
