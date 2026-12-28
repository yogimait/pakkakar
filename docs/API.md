# API Contract (`/api/v1`)

Base URL: `http://localhost:4000` locally. Every JSON response uses the mandatory envelope from `AGENTS.md`: success `{ status: true, statusCode, data }`, error `{ status: false, statusCode, message, error: { code, details? } }`. Binary audio responses are exempt. Swagger lives at `/docs` once enabled.

All field names are camelCase. Money values are integer rupees (INR). Timestamps are ISO-8601 strings.

## Enums

```ts
type LanguageCode = 'hi-IN' | 'mr-IN' | 'ta-IN' | 'te-IN' | 'bn-IN' | 'gu-IN' | 'kn-IN' | 'ml-IN' | 'pa-IN' | 'od-IN' | 'en-IN';
type ProcrastinationType = 'blank_page_freeze' | 'overwhelm' | 'distraction_loop' | 'perfectionism';
type GoalCategory = 'reading' | 'cleaning' | 'fitness' | 'study' | 'custom';
type EnvelopeStatus = 'locked' | 'unlocked' | 'partial_downscale' | 'forfeited' | 'rolled_over';
type ChecklistStatus = 'pending' | 'verifying' | 'held' | 'verified' | 'forfeited';
type CardType = 'diagnosis' | 'practicality' | 'first_step' | 'downscale' | 'proof_request' | 'verification_result' | 'recalibrate';
```

Each `Session` is one isolated **goal workspace**: one chat, one goal, one ₹200 fixed stake (10 days × ₹20/day), one checklist/vault. An anonymous `ownerId` (browser-generated token in localStorage) groups many workspaces for the Notes-style sidebar and Global Wallet. Real-only: no seeded demo workspaces.

## DTOs

```ts
interface SessionDto {
  id: string; name: string | null; ownerId: string | null; preferredLanguage: LanguageCode;
  procrastinationType: ProcrastinationType | null;
  vaultLockedInr: number; vaultUnlockedInr: number; vaultForfeitedInr: number;
  currentStreak: number; consecutiveMisses: number;
  depositInr: number; dailyBudgetInr: number; durationDays: number;
  onboardingComplete: boolean; onboardingTurns: number;
  practicalityScore: number | null; planSummary: string | null;
  cutoffAt: string; // ISO instant of next 03:00 IST business-day cutoff
  createdAt: string;
}

interface ChecklistItemDto {
  id: string; sessionId: string; dayNumber: number; dateIst: string; orderIndex: number;
  title: string; proofRequirement: string; status: ChecklistStatus;
}

interface WorkspaceSummary {
  id: string; title: string; category: GoalCategory | null; status: 'onboarding' | 'active' | 'archived' | 'completed';
  preferredLanguage: LanguageCode; allocatedInr: number; dailyStakeInr: number;
  vaultLockedInr: number; vaultUnlockedInr: number; vaultForfeitedInr: number; currentStreak: number;
  onboardingComplete: boolean; practicalityScore: number | null; planSummary: string | null;
  todayChecklistDone: number; todayChecklistTotal: number;
  todayEnvelopeAmountInr: number | null; todayEnvelopeStatus: string | null;
  nextCutoffAt: string; updatedAt: string;
}

interface WorkspacesResponse {
  ownerId: string;
  wallet: { allocatedInr: number; lockedInr: number; unlockedInr: number; forfeitedInr: number };
  workspaces: WorkspaceSummary[];
}

interface GoalDto {
  id: string; sessionId: string; title: string; category: GoalCategory;
  dailyStakeInr: number; proofRule: string; status: 'active' | 'archived' | 'completed'; createdAt: string;
}

interface EnvelopeDto {
  id: string; goalId: string; dateIst: string; amountInr: number;
  status: EnvelopeStatus; kind: 'daily' | 'buffer';
  miniGoal: string | null; downscaleAccepted: boolean;
}

interface LedgerEntryDto {
  id: string; envelopeId: string | null; goalId: string | null;
  type: 'deposit' | 'unlock' | 'downscale_unlock' | 'rollover' | 'forfeit';
  amountInr: number;
  lockedAfterInr: number; unlockedAfterInr: number; forfeitedAfterInr: number;
  prevHash: string; entryHash: string; createdAt: string;
}

interface VaultDto {
  session: SessionDto; goals: GoalDto[]; envelopes: EnvelopeDto[]; ledger: LedgerEntryDto[];
}

interface ProgressCardDto {
  id: string; goalId: string; title: string; extractedText: string;
  language: string; createdAt: string;
}
```

## Chat message and cards

```ts
interface ChatMessage {
  id: string; sessionId: string; role: 'user' | 'assistant'; language: LanguageCode; text: string;
  audioUrl: string | null; cardType: CardType | null; cardPayload: CardPayload | null;
  suggestions: string[]; // 0-3 short quick-reply chips in the message language (tap to send)
  createdAt: string;
}

type CardPayload =
  | DiagnosisCardPayload | PracticalityCardPayload | FirstStepCardPayload | DownscaleCardPayload
  | ProofRequestCardPayload | VerificationResultCardPayload | RecalibrateCardPayload;

interface DiagnosisCardPayload {
  procrastinationType: ProcrastinationType; title: string; summary: string;
  dailyBehavior: string; confidence: number; // 0..1
}

interface PracticalityCardPayload {
  verdict: 'accepted' | 'rejected'; score: number; // 0..100 (>=50 accepted)
  title: string; reason: string; summary: string | null;
  timeframeDays: number; dailyMinutes: number; allocatedInr: number; totalDays: number;
  todayItems: { title: string; proofRequirement: string }[];
  counterProposal: string | null; // rejected only
}

interface FirstStepCardPayload {
  goalTitle: string; steps: { title: string; minutes: number }[];
  extractedSummary: string; briefScript: string; audioUrl: string | null; durationSeconds: number;
}

interface DownscaleCardPayload {
  goalId: string; envelopeId: string; originalGoal: string; miniGoal: string;
  reason: string; overloadScore: number; // 0..1
  unlockInr: number; rolloverInr: number; // standard ₹20 envelope: 10 / 10; computed as min(10, envelope.amountInr) and remainder
  accepted: boolean;
}

interface ProofRequestCardPayload {
  submissionId: string; goalId: string; envelopeId: string;
  mode: 'followup' | 'retake'; question: string; instruction: string;
  retryAllowed: boolean;
}

interface VerificationResultCardPayload {
  submissionId: string; goalId: string; envelopeId: string;
  verdict: 'verified' | 'held' | 'clarify' | 'rejected'; confidence: number; // 0..100
  title: string; reason: string; unlockedInr: number; rolledOverInr: number;
  retryAvailable: boolean;
  steps: { key: 'dhash' | 'clef' | 'document_ai' | 'followup' | 'prism';
           label: string; status: 'passed' | 'failed' | 'skipped' | 'info'; detail: string }[];
}

interface RecalibrateCardPayload {
  title: string; message: string; consecutiveMisses: number;
  options: { key: 'shrink_goal' | 'update_diagnosis' | 'keep_going'; label: string; description: string }[];
  currentDailyBudgetInr: number; suggestedDailyBudgetInr: number;
}
```

## Endpoints

| Method | Path | Body | `data` |
|---|---|---|---|
| GET | `/health` | - | `{ status: 'ok', sarvamProvider: 'live' \| 'mock', timeIst: string }` |
| POST | `/api/v1/sessions` | `{ name?, preferredLanguage?, ownerId? }` | `SessionDto` (creates a new isolated goal workspace with fixed ₹200 stake) |
| GET | `/api/v1/sessions/:id` | - | `SessionDto` |
| GET | `/api/v1/sessions/:id/state` | - | `{ session, goals, messages, checklist: ChecklistItemDto[], cutoffAt }` |
| GET | `/api/v1/sessions/:id/checklist` | - | `{ items: ChecklistItemDto[], done, total, cutoffAt }` |
| GET | `/api/v1/workspaces?ownerId=` | - | `WorkspacesResponse` (global wallet + workspace summaries) |
| POST | `/api/v1/workspaces/claim` | `{ sessionId, ownerId }` | `WorkspacesResponse` (claim legacy ownerId-null session; 409 if owned by another) |
| POST | `/api/v1/sessions/:id/chat` | `{ text }` | `{ userMessage: ChatMessage, replies: ChatMessage[], session: SessionDto }` |
| POST | `/api/v1/sessions/:id/language` | `{ preferredLanguage }` | `SessionDto` (validates supported language; 400 `VALIDATION_FAILED` on invalid; syncs existing goal/progress titles into the new language) |
| POST | `/api/v1/sessions/:id/goals` | `{ title, category?, proofRule? }` | `{ goal, envelope, session }` (`envelope` is `null` when today's budget is fully settled or the 10-day plan window ended) |
| GET | `/api/v1/sessions/:id/vault` | - | `VaultDto` |
| POST | `/api/v1/goals/:goalId/proofs` | `{ imageBase64, mimeType? }` (`mimeType`, if sent, must be `image/jpeg`, `image/jpg`, `image/png`, or `image/webp`; bytes are decoded via Sharp) | `{ messages: ChatMessage[], session }` |
| POST | `/api/v1/proofs/:id/followup` | `{ answerText?, audioBase64?, mimeType? }` | `{ messages: ChatMessage[], session }` |
| POST | `/api/v1/proofs/:id/retake` | `{ imageBase64, mimeType? }` (same image `mimeType` allowlist) | `{ messages: ChatMessage[], session }` |
| POST | `/api/v1/sessions/:id/downscale/accept` | `{ envelopeId, accept: boolean }` | `{ messages: ChatMessage[], session }` |
| POST | `/api/v1/sessions/:id/recalibrate` | `{ action, procrastinationType?, newDailyBudgetInr? }` | `{ message: ChatMessage, session }` |
| POST | `/api/v1/sessions/:id/first-step` | `{ pdfBase64?, mimeType?, text?, goalTitle?, language? }` (`mimeType`, if sent, must be `application/pdf`, `image/jpeg`, `image/jpg`, `image/png`, or `image/webp`; PDF bytes must start with `%PDF-`) | `{ messages: ChatMessage[], session }` |
| POST | `/api/v1/sessions/:id/voice/transcribe` | `{ audioBase64, mimeType?, language? }` | `{ transcript: string }` |
| POST | `/api/v1/voice/speak` | `{ text, language }` | `{ audioUrl: string, hash: string, cached: boolean }` |
| POST | `/api/v1/translate` | `{ texts: string[], targetLanguage, sourceLanguage? }` | `{ translations: string[] }` |
| POST | `/api/v1/translate/ui` | `{ texts: string[], targetLanguage }` (max 200 labels, 300 chars each) | `{ translations: string[] }` — one 105B structured JSON call for all UI labels, cached in memory per language (avoids Mayura per-label rate limits) |
| GET | `/api/v1/media/audio/:hash` | - | `audio/wav` binary |
| GET | `/api/v1/sessions/:id/progress?q=` | - | `{ cards: ProgressCardDto[] }` |

## Behaviour notes

- **Chat** is LLM-driven every turn (Sarvam 105B): onboarding classifies meaningful vs gibberish/off-topic messages. Gibberish gets a short clarifying reply and does **not** advance onboarding, create goals, or trigger diagnosis. Three meaningful onboarding turns extract goal/diagnosis plus **explicit** timeline and daily minutes; if either is missing at turn 3, the API asks only for the missing value(s) and does not complete onboarding, create goal/envelope/checklist, or run practicality (never defaults 10 days/30 minutes). If the user changes the timeline mid-onboarding (e.g. "make the plan for 2 months"), the new explicit timeframe (1–90 days; weeks×7, months×30) becomes authoritative and the goal title is updated. A **Practicality Gate** (Prism probability + 105B plan) then runs: score `<50` rejects the goal with a `practicality` card and genuinely smaller counter-proposal (no goal/envelope/checklist created; onboarding stays open for a revised goal); `>=50` saves a canonical English **N-day** plan matching the user's timeframe, sets `durationDays`/`dailyBudgetInr` (`floor(200/N)`; remainder `planRemainderInr` goes to the final day's envelope), creates the goal + today's envelope, materializes today's checklist (translated to the session language) and returns `diagnosis` + `practicality` cards with dynamic `timeframeDays/totalDays`. After onboarding, messages are routed by intent: gibberish/off-topic -> clarify reply only; excuse -> Prism overload check plus 105B overload label and a dedicated multilingual `classifyExcuse` second signal (`downscale` card only when genuine overload is detected); stuck/bored -> `first_step` card; goal change -> **updates the active goal in place** (one goal per workspace; use a new workspace for a new goal); general -> reply (`analyzeMessage` receives active goal title, proof rule, accepted mini-goal, today's checklist, practicality score, diagnosis, streak and balances so "what proof do I need?"/goal/progress/unlocked questions answer from session data and never invent "send a Done note"). User message is persisted and returned as `userMessage`; `replies` holds new assistant messages in order. **Safety guard:** deterministic pre-LLM check (`chat/safety.ts`) refuses self-harm/crisis (with helplines 14416 / 1800-599-0019 / 112), jailbreak/prompt injection, explicit NSFW (rehab goals like quitting porn/drugs allowed), abuse/hate and illegal/violence; responses return one text reply, no card, and never advance onboarding turns, create goals or move money. Duplicate onboarding messages do not advance; concurrent turn-3 completion claims atomically (one success + 409). **Counter-proposal:** rejected practicality stores a genuinely smaller `counterTitle`/`counterMinutes`/`counterDays`; accepting the counter-proposal creates that smaller goal. **Goal change:** re-runs practicality, regenerates canonical N-day plan/summary matching the user's timeline (a duration-only request like "make the plan for 2 months" sets `durationDays=60`, `dailyBudgetInr=3`, `planRemainderInr=20`, 60-day plan/checklist and rebalances today's locked envelope), replaces pending checklist and updates proof rule/category; settled envelope or proof-in-progress returns a safe no-change message. Never assumes a new duration or copies minutes from an earlier counter-proposal.
- **Workspaces:** each Session is one isolated goal workspace with its own chat history, goal, plan, checklist, envelopes, vault ledger and progress. `ownerId` groups workspaces for `GET /workspaces` (global wallet sums allocated/locked/unlocked/forfeited across workspaces) and the Notes-style sidebar. Fixed stake per workspace: ₹200 deposit, 10-day plan, ₹20/day. Legacy/direct `POST /sessions/:id/goals` still supports proportional split for compatibility/tests, but the UI/new flow uses one goal per workspace. `cutoffAt`/`nextCutoffAt` is the next 03:00 IST business-day cutoff shown by the live countdown.
- **Language:** every message row stores its `language`. Assistant text and card strings are saved in the session's `preferredLanguage`: LLM content is generated directly in that language and script; deterministic strings/cards are translated server-side before saving. Outputs are validated for the target script: Mayura results with wrong/foreign Indic script, garbled `?` text, or untranslated English words in an Indic reply trigger a 105B translation repair, and reciprocal LLM replies are passed through `ensureLanguage`. `POST /translate/ui` validates every batch label the same way and repairs bad labels individually. Goals, checklist items, mini-goals and progress cards keep canonical source titles + source language; switching language translates **from the canonical source** (never translating an already translated title, avoiding drift) and updates goal, checklist, mini-goal, progress, and localized plan summary. Canonical 10-day plans are generated from a canonical English goal title and reject non-Latin-script plan output, preventing Devanagari from leaking into English view after Hindi onboarding; plan `proofRule` must require a fresh photo + grounded question or falls back to the canonical rule. The frontend then refetches state/vault/checklist/workspaces and swaps labels/history/data atomically (no English-first flash, no stale Hindi goal names in English view). Client per-message translation calls pass the source message `language`; translation results are cached server-side keyed by source/target/text. The mock provider answers goal/unlocked/proof-requirement questions from session context for test parity.
- **Goal creation** splits the session's daily budget proportionally across today's active locked goals (e.g. ₹20 with 2 goals becomes ₹10 + ₹10). A ₹200 deposit is locked at session creation (10-day plan, ₹20/day). Zero-share goals get no envelope, no new daily envelopes are created after the 10-day plan window, and a goal created after today's budget is settled has `envelope: null` (proof submission returns `409 INVALID_STATE`).
- **Proof** flow (strict 3-stage): submit image (JPEG/PNG/WebP MIME allowlist) → dHash duplicate check → Stage 1 triage with Clef + Document AI. Duplicate or Stage 1 failure (Clef relevance/authenticity `< 0.45`) returns `verification_result` (`rejected`) immediately with **no follow-up question** and no money move. Stage 1 pass → 105B asks one content-grounded follow-up question (`proof_request`, `mode: 'followup'`; short/empty OCR asks for one concrete detail; never a yes/no "marked done" question). Answer via `/followup` → Stage 3 Prism calibrated confidence: **`>= 80` verified** unlocks the envelope, marks today's checklist items `verified`, creates the progress card and returns receipt; **`< 80` → `verification_result` verdict `held`** (reward held, checklist `held`, envelope stays locked) plus a `proof_request` retake card when a fresh live retake (same scene, two fingers) is available. Retake via `/retake` accepts `HELD`/`CLARIFY`, requires fresh image + Clef liveness `>= 0.7`, and only `>= 80` verifies; otherwise rejected for that attempt. While the envelope is locked before cutoff the user can send another fresh proof. Stage 1 reject also leaves envelope locked and checklist pending.
- **Downscale:** `/downscale/accept` with `accept: true` records the accepted mini goal on a locked envelope; accepted offers are never overwritten by a later overload message. Clef/Prism then verify the persisted mini goal, not the original full goal. Completing the mini goal moves `min(10, envelope.amountInr)` to unlocked and the remainder (₹10 on a standard ₹20 envelope) to a locked buffer envelope (rollover), marks the envelope `partial_downscale`, and writes two ledger entries.
- **Provider:** `SARVAM_PROVIDER=live` (default) makes real Sarvam calls and surfaces errors (`503 SARVAM_UNAVAILABLE`, 402/403/429 mapped) — never silently falls back to mock. `SARVAM_PROVIDER=mock` is an explicit offline test mode only. Demo presets were removed; every session uses real flows.
- **Media audio** URLs are relative API paths like `/api/v1/media/audio/<sha1>.wav`; frontend prefixes `NEXT_PUBLIC_API_URL`.
- **Errors:** 400 `VALIDATION_FAILED`, 404 `NOT_FOUND`, 409 `DUPLICATE_RESOURCE` / `INVALID_STATE`, 413 `PAYLOAD_TOO_LARGE` (JSON body over the 25 MB limit, body-parser `entity.too.large`), 429 `RATE_LIMITED`, 502/503 `SARVAM_UNAVAILABLE` / `PROVIDER_UNAVAILABLE`, 500 `INTERNAL_ERROR`. Every error uses the same `{ status: false, statusCode, message, error: { code, details? } }` envelope.
