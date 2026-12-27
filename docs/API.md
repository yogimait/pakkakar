# API Contract (`/api/v1`)

Base URL: `http://localhost:4000` locally. Every JSON response uses the mandatory envelope from `AGENTS.md`: success `{ status: true, statusCode, data }`, error `{ status: false, statusCode, message, error: { code, details? } }`. Binary audio responses are exempt. Swagger lives at `/docs` once enabled.

All field names are camelCase. Money values are integer rupees (INR). Timestamps are ISO-8601 strings.

## Enums

```ts
type LanguageCode = 'hi-IN' | 'mr-IN' | 'ta-IN' | 'te-IN' | 'bn-IN' | 'gu-IN' | 'kn-IN' | 'ml-IN' | 'pa-IN' | 'od-IN' | 'en-IN';
type ProcrastinationType = 'blank_page_freeze' | 'overwhelm' | 'distraction_loop' | 'perfectionism';
type GoalCategory = 'reading' | 'cleaning' | 'fitness' | 'study' | 'custom';
type EnvelopeStatus = 'locked' | 'unlocked' | 'partial_downscale' | 'forfeited' | 'rolled_over';
type CardType = 'diagnosis' | 'first_step' | 'downscale' | 'proof_request' | 'verification_result' | 'recalibrate';
```

## DTOs

```ts
interface SessionDto {
  id: string; name: string | null; preferredLanguage: LanguageCode;
  procrastinationType: ProcrastinationType | null;
  vaultLockedInr: number; vaultUnlockedInr: number; vaultForfeitedInr: number;
  currentStreak: number; consecutiveMisses: number;
  depositInr: number; dailyBudgetInr: number; durationDays: number;
  onboardingComplete: boolean; createdAt: string;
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
  | DiagnosisCardPayload | FirstStepCardPayload | DownscaleCardPayload
  | ProofRequestCardPayload | VerificationResultCardPayload | RecalibrateCardPayload;

interface DiagnosisCardPayload {
  procrastinationType: ProcrastinationType; title: string; summary: string;
  dailyBehavior: string; confidence: number; // 0..1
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
  verdict: 'verified' | 'clarify' | 'rejected'; confidence: number; // 0..100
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
| POST | `/api/v1/sessions` | `{ name?, preferredLanguage? }` | `SessionDto` |
| GET | `/api/v1/sessions/:id` | - | `SessionDto` |
| GET | `/api/v1/sessions/:id/state` | - | `{ session, goals, messages }` |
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

- **Chat** is LLM-driven every turn (Sarvam 105B): onboarding classifies meaningful vs gibberish/off-topic messages. Gibberish gets a short clarifying reply and does **not** advance onboarding, create goals, or trigger diagnosis. Three meaningful onboarding turns produce a `diagnosis` card + goal. After onboarding, messages are routed by intent: gibberish/off-topic -> clarify reply only; excuse -> Prism overload check plus 105B overload label and a dedicated multilingual `classifyExcuse` second signal (`downscale` card only when genuine overload is detected); stuck/bored -> `first_step` card; goal change -> new goal; general -> reply (`analyzeMessage` receives the active goal, diagnosis, streak and vault balances so goal/progress/unlocked-amount questions are answered from session data). User message is persisted and returned as `userMessage`; `replies` holds new assistant messages in order.
- **Language:** every message row stores its `language`. Assistant text and card strings are saved in the session's `preferredLanguage`: LLM content is generated directly in that language and script; deterministic strings/cards are translated server-side before saving. Outputs are validated for the target script: Mayura results with wrong/foreign Indic script, garbled `?` text, or untranslated English words in an Indic reply trigger a 105B translation repair, and reciprocal LLM replies are passed through `ensureLanguage`. `POST /translate/ui` validates every batch label the same way and repairs bad labels individually. Switching language calls `POST /sessions/:id/language`, which also translates existing goal and progress-card titles into the new language; the frontend localizes UI chrome labels through `POST /translate/ui` (one 105B call, server + localStorage cache) and translates existing history from each message's `language` under a localizing splash/overlay before swapping atomically (no English-first flash). Client per-message translation calls pass the source message `language`; translation results are cached server-side keyed by source/target/text. The mock provider answers goal and unlocked-amount questions from session context for test parity.
- **Goal creation** splits the session's daily budget proportionally across today's active locked goals (e.g. ₹20 with 2 goals becomes ₹10 + ₹10). A ₹200 deposit is locked at session creation (10-day plan, ₹20/day). Zero-share goals get no envelope, no new daily envelopes are created after the 10-day plan window, and a goal created after today's budget is settled has `envelope: null` (proof submission returns `409 INVALID_STATE`).
- **Proof** flow: submit image → layer 1 dHash duplicate check. Duplicate returns `verification_result` (`rejected`, confidence 0) immediately. Otherwise layers 2–4 produce a `proof_request` card (`mode: 'followup'`) with one content-grounded question. Answer via `/followup` → Prism verdict. `>= 85` verified unlocks envelope; `60–84` returns `verification_result` (`clarify`) plus a `proof_request` retake card when a retry is available; retake via `/retake` is allowed at most once per proof submission and once per envelope per day, requires Clef scene/liveness scores >= 0.7, and only `>= 85` passes. `< 60` rejected and logged.
- **Downscale:** `/downscale/accept` with `accept: true` records the accepted mini goal on a locked envelope; accepted offers are never overwritten by a later overload message. Clef/Prism then verify the persisted mini goal, not the original full goal. Completing the mini goal moves `min(10, envelope.amountInr)` to unlocked and the remainder (₹10 on a standard ₹20 envelope) to a locked buffer envelope (rollover), marks the envelope `partial_downscale`, and writes two ledger entries.
- **Provider:** `SARVAM_PROVIDER=live` (default) makes real Sarvam calls and surfaces errors (`503 SARVAM_UNAVAILABLE`, 402/403/429 mapped) — never silently falls back to mock. `SARVAM_PROVIDER=mock` is an explicit offline test mode only. Demo presets were removed; every session uses real flows.
- **Media audio** URLs are relative API paths like `/api/v1/media/audio/<sha1>.wav`; frontend prefixes `NEXT_PUBLIC_API_URL`.
- **Errors:** 400 `VALIDATION_FAILED`, 404 `NOT_FOUND`, 409 `DUPLICATE_RESOURCE` / `INVALID_STATE`, 413 `PAYLOAD_TOO_LARGE` (JSON body over the 25 MB limit, body-parser `entity.too.large`), 429 `RATE_LIMITED`, 502/503 `SARVAM_UNAVAILABLE` / `PROVIDER_UNAVAILABLE`, 500 `INTERNAL_ERROR`. Every error uses the same `{ status: false, statusCode, message, error: { code, details? } }` envelope.
