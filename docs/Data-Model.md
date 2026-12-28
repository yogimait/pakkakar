# Data Model

Schema: `apps/api/prisma/schema.prisma`. Migrations: `20261226204529_init` ... `20261227133000_multi_workspace` (owner/workspace fields, practicalalty plan, checklist table, canonical title sources, `HELD` proof status). API DTO mapping lives in `apps/api/src/common/mappers.ts` (Prisma enums are UPPERCASE, JSON DTO values are lowercase).

## Tables

| Model | Purpose | Key fields |
|---|---|---|
| `Session` | One isolated **goal workspace** (also the zero-login account unit) + vault/plan | `ownerId?` (groups workspaces for sidebar/global wallet), `preferredLanguage`, `procrastinationType`, `vaultLockedInr`, `vaultUnlockedInr`, `vaultForfeitedInr`, `currentStreak`, `consecutiveMisses`, `depositInr` (200), `dailyBudgetInr` (default 20; accepted plan sets `floor(deposit / durationDays)`), `planRemainderInr` (default 0; remaining rupees added only to the final day's envelope when deposit is not divisible by duration, e.g. 60d = ₹3/day + ₹20 on day 60), `durationDays` (default 10; user-stated timeframe 1–90 overwrites on accepted onboarding), `onboardingTurns`, `onboardingComplete`, `practicalityScore?`, `planJson?` (canonical English N-day plan + discovery + localized summary; rejected practicality drafts store `rejected:true` + smaller counterProposal/counterTitle/counterMinutes/counterDays), `ledgerHeadHash` |
| `Goal` | One daily goal under a workspace (UI/new flow keeps one goal per workspace) | `sessionId`, `title` (localized display), `sourceTitle?` + `sourceLanguage?` (canonical for drift-free language switching), `category`, `dailyStakeInr`, `proofRule`, `status` |
| `DailyEnvelope` | Fixed daily money slice per goal/day (+ buffer envelopes) | `sessionId`, `goalId?`, `dateIst` (`YYYY-MM-DD`, business day), `amountInr`, `status` (`LOCKED|UNLOCKED|PARTIAL_DOWNSCALE|FORFEITED|ROLLED_OVER`), `kind` (`DAILY|BUFFER`), `miniGoal?`, `miniGoalSource?`, `downscaleAccepted`, `retakeClaimedByProofId?`, `settledAt?`; unique `(goalId, dateIst, kind)` |
| `ChecklistItem` | Daily actionable checklist materialized from `Session.planJson` | `sessionId`, `dayNumber`, `dateIst`, `orderIndex`, `title` + `sourceTitle?` (English canonical), `proofRequirement` + `sourceProofRequirement?`, `status` (`PENDING|VERIFYING|HELD|VERIFIED|FORFEITED`) |
| `Message` | Chat history + typed cards | `sessionId`, `role`, `language`, `text`, `audioUrl?`, `cardType?` (incl. `practicality`), `cardPayloadJson?`, `suggestionsJson?` |
| `ProofSubmission` | One verification attempt | `sessionId`, `goalId`, `envelopeId`, `imageDhash`, `retakeDhash?`, `extractedText?`, `clefScoresJson?`, `followupQuestion?`, `followupAnswer?`, `retryCount`, `prismVerdictJson?`, `finalStatus` (`PENDING|CLARIFY|HELD|VERIFIED|REJECTED`), `confidence?`, `failureReason?` |
| `VaultLedgerEntry` | Append-only hash-chained ledger | `sessionId`, `goalId?`, `envelopeId?`, `type` (`DEPOSIT|UNLOCK|DOWNSCALE_UNLOCK|ROLLOVER|FORFEIT`), `amountInr`, balances after, `prevHash`, `entryHash`, `note?` |
| `ProgressCard` | Revision/progress vault cards | `sessionId`, `goalId?`, `proofId?` unique, `title` + `sourceTitle?`/`sourceLanguage?`, `extractedText`, `language` |

## Relationships

```mermaid
erDiagram
  Session ||--o{ Goal : has
  Session ||--o{ DailyEnvelope : owns
  Session ||--o{ Message : has
  Session ||--o{ ProofSubmission : has
  Session ||--o{ VaultLedgerEntry : has
  Session ||--o{ ProgressCard : has
  Session ||--o{ ChecklistItem : plans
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

- `PENDING`: Stage 1 passed (dHash + Clef relevance/authenticity ≥ 0.45 + Document AI), follow-up question asked, waiting for answer.
- `HELD`: Prism confidence < 80; reward held (no money moves), checklist items `held`, envelope stays locked; a `proof_request` retake card follows when a fresh liveness retake is available (`retryCount < 1`, no other retake on envelope). `CLARIFY` remains legacy-compatible for earlier rows.
- `VERIFIED`: Prism ≥ 80 (or retake ≥ 80); envelope settled, today's checklist items `verified` and progress card created in one transaction.
- `REJECTED`: duplicate, Stage 1 triage failure (Clef < 0.45, no follow-up question), failed retake liveness/verdict. Envelope stays locked (forfeits at settlement unless a later fresh proof settles it).

## Workspaces and checklist

- `Session.ownerId` groups goal workspaces under one anonymous browser token (`localStorage` `pakkakar_owner_id`); global wallet sums each workspace's allocated/locked/unlocked/forfeited balances. Each workspace has fixed ₹200 stake / 10 days / ₹20 per day.
- `Session.planJson` stores canonical English plan (`summary`, `proofRule`, 10 `days` each with 2–3 items + proof requirement), discovery (`timeframeDays`, `dailyMinutes`), and localized summary cache. On onboarding acceptance today's `ChecklistItem` rows are materialized (translated to session language, English source kept for later language switches); later days materialize lazily from the same plan.
- Checklist states: `PENDING -> VERIFYING` (Stage 1 proof passed) `-> VERIFIED` (≥80 unlock) or `HELD` (<80) or `FORFEITED` (3 AM IST settlement past day). `VERIFIED` count is the pane's `done/total`.

Related: [[Architecture]], [[Ledger]], [[Proof-Pipeline]], [[API]]
