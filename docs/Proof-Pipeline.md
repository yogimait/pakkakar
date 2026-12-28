# Proof Pipeline (5-Layer Anti-Cheat)

Sources: `apps/api/src/proof/proof.service.ts`, `apps/api/src/proof/dhash.ts`, `apps/api/src/sarvam/sarvam.service.ts`, thresholds in `apps/api/src/vault/ledger.logic.ts`.

```mermaid
flowchart TD
  A[POST /goals/:goalId/proofs imageBase64] --> B[L1 dHash compute + duplicate check]
  B -->|near match in this session| R1[REJECTED confidence 0, envelope stays locked]
  B -->|fresh| C[Stage 1: Clef vision relevance + authenticity on JPEG data URI]
  B -->|fresh| D[Stage 1: Document AI Parse OCR text from photo]
  C & D --> S1{Stage 1 triage: Clef relevance >= 0.45 and authenticity >= 0.45?}
  S1 -->|no| R0[Instant REJECTED: no follow-up, no money moves, checklist stays pending]
  S1 -->|yes| E[Stage 2: 105B generates one content-grounded follow-up question]
  E --> P[proof_request card mode=followup; checklist verifying]
  P --> F[POST /proofs/:id/followup text or voice Saaras v4]
  F --> G[Stage 3: Prism noul probability proof is genuine]
  G --> H{score = round(p*100)}
  H -->|>= 80| V[VERIFIED: unlock envelope + checklist verified + progress card]
  H -->|< 80 and retake available| C1[HELD + proof_request retake: fresh photo with two fingers]
  C1 --> RT[POST /proofs/:id/retake fresh image]
  RT --> G2[Clef liveness >= 0.7 + Prism final]
  G2 -->|>= 80| V
  G2 -->|< 80| R2[Attempt REJECTED final; envelope stays locked]
  H -->|< 80 and no retake slot| R3[HELD only; user can send fresh proof while timer runs]
```

## Layers as implemented

| Layer | Spec | Implementation |
|---|---|---|
| L1 Duplicate image rejection | Deterministic dHash | `computeDhash` via sharp: grayscale 9x8, horizontal neighbour bits, 16 hex chars. Duplicate when Hamming distance <= **8** to any `imageDhash` / `retakeDhash` already stored in the session. Duplicate returns `verification_result` rejected (confidence 0) with no Sarvam calls. |
| L2 Visual authenticity | Clef vision | `SarvamService.clefCheck`: `POST /v2/systemone`, `model: "clef"`, `images: [data:image/jpeg;base64,...]` (uploads are normalized to JPEG), two `noul` questions: `relevant` and `authentic`. Stores `{relevance, authenticity}`. **Stage 1 hard reject** when either score `< 0.45` (instant `verification_result` rejected, no follow-up). |
| L3 Handwriting/document extraction | Document AI | `documentParse`: async `POST /doc-ai/v1/job/parse`, poll `/status`, read `/results`. Used for notebook photos and first-step PDFs/photos. Runs in parallel with Clef in Stage 1. |
| L4 Live content cross-check | 105B question + Saaras answer | `generateFollowup(ocrText, task, language, proofRule)`: one short specific question grounded in OCR/task; short/empty OCR asks for one concrete detail; forbids yes/no "marked done" questions. Accepts text or Saaras voice answer. |
| L5 Calibrated verdict | Prism | `prismVerdict`: `POST /v2/systemone`, `model: "sarvam-prism"`, telemetry goal/proofRule/OCR/question/answer/Clef/retake flags. `noul` probability -> score 0-100. |

## Deterministic gate

- `VERIFIED_MIN_SCORE = 80`: `score >= 80` verified (unlocks envelope, marks today's checklist `verified`, creates progress card in one transaction). `< 80` -> proof `HELD`, `verification_result` verdict `held` (reward held, checklist `held`, envelope stays locked) plus a retake card when available.
- Retake availability: `retryCount < 1` and no other retake/held attempt on the envelope; `POST /proofs/:id/retake` accepts `HELD`/`CLARIFY`, re-checks dHash, Clef liveness (`relevance >= 0.7`, `authenticity >= 0.7`), Prism with both Clef signals; retake verifies only at `>= 80`, otherwise that retake is rejected and the retake slot is consumed. The envelope stays locked, so the user can still send a fresh main proof while the day timer runs.
- Retake slot claims are transactional (`retakeClaimedByProofId` + `retryCount`) and released if an upstream failure leaves no final verdict.
- Verified or rejected attempts never delete the envelope; rejected/held leaves it `LOCKED` (forfeits at 3 AM IST settlement if the day ends unsettled).
- Day cutoff timer exposed as `cutoffAt`/`nextCutoffAt` (next 03:00 IST); frontend shows live countdown.

## Practicality gate (onboarding)

- Turn 3 extracts `discovery { timeframeDays, dailyMinutes }` plus goal/diagnosis ONLY from values the user explicitly stated (`common/discovery.ts` parses numeric/word days/weeks/months/minutes/hours + half-hour; LLM values accepted only when an explicit unit mention exists). Missing timeframe or daily minutes yields a targeted question and keeps onboarding open (no goal/envelope/checklist, no practicality, no assumed 10-day/30-minute defaults). Duration range 1–90 days (2 months = 60 days).
- `SarvamService.practicalityCheck`: Prism `noul` feasibility probability -> score 0–100 with `planLengthDays` equal to the user's stated timeframe (criteria explicit that 5–15 pages in 15–30 min daily is realistic and language-neutral). `< 50` rejected (no goal/envelope/checklist; `practicality` card with a genuinely smaller counter-proposal `counterTitle/counterMinutes/counterDays`; counterDays = max(10, min(90, user timeframe)) so an overnight goal gets a 10-day counter while a 2-month goal keeps 60 days; onboarding stays open for revision or one-tap counter-proposal acceptance). `>= 50` accepted: `generatePlan` produces canonical English N-day plan (matching `timeframeDays`; 2–3 items/day for ≤14d, 1–2 for longer; concrete photo+answer proof rule validated with canonical fallback; plan generated from canonical English goal title and rejects non-Latin script), saved in `Session.planJson`; `WorkspaceService.saveAcceptedPlan` sets `durationDays=N`, `dailyBudgetInr=floor(200/N)`, `planRemainderInr=200 - base*N`; goal + today's envelope created; today's checklist materialized and translated; `practicality` accepted card returns score/summary/today items/dynamic totalDays.
- `VaultService.syncTodayEnvelopes` and `settleDueEnvelopes` use `dailyBudgetForDay(base, durationDays, dayIndex, planRemainderInr)` so envelope budgets sum exactly to the ₹200 deposit for any duration 1–90 (e.g. 60 days → ₹3/day, day 60 = ₹23); recalibration shrinks the base without moving the stored remainder into a balloon final day. All existing DB-clock invariant/forfeit/downscale tests pass.
- Goal change re-runs practicality, regenerates the N-day plan + replaces today's pending checklist, updates goal title/category/proofRule, applies explicit user timeline/duration changes (e.g. 2 months → 60 days, rebalancing today's locked envelope), and blocks changes when today's envelope is settled or proof is in progress.

## Hardening details

- **Retake liveness gate:** `POST /proofs/:id/retake` claims the single retry slot in one transaction on `DailyEnvelope.retakeClaimedByProofId` + proof `retryCount`, rejects when Clef `relevance < 0.7` or `authenticity < 0.7` (deterministic reject), passes both retake Clef scores into live Prism as `retakeClefRelevance` / `retakeClefAuthenticity` with a liveness-specific question, and releases the slot if an upstream failure leaves no final verdict.
- **Accepted downscale task:** if the envelope has `downscaleAccepted = true`, Clef, follow-up generation, Prism verification and retake all use the persisted `miniGoal` as the task instead of the original full goal. A new overload message cannot overwrite an accepted offer.
- **State guards:** follow-up verification claims `PENDING` conditionally; retake verification claims `HELD`/`CLARIFY`; envelope unlock claims `LOCKED`; all happen inside the same transaction as progress card creation. Replayed or concurrent requests get `409 INVALID_STATE`.
- **OCR normalization:** proof images are converted to JPEG buffers for Document AI (never raw WebP), first-step images are normalized too, and audio uploads get audio-appropriate filename extensions. Live Document AI results are read in `reading_order`; empty live output stays empty (proof falls back to a generic follow-up question, first-step returns `400 VALIDATION_FAILED` instead of using mock fixture text).
- **Document AI time budget:** job creation is not retried (avoids duplicate jobs on ambiguous timeout); status/results polling shares one 75-second deadline.
- **Translation/TTS:** translation only skips when explicit source equals target; missing upstream `translated_text` is a 503 error; TTS accepts the full 2,500-character limit.
- **Onboarding race guard:** turn increments and completion use conditional `updateMany` on the previous turn count; turn-3 completion is claimed atomically before plan/goal checklist writes with rollback on failure. Concurrent third turns yield one success + one `409 INVALID_STATE` and never duplicate goals/envelopes (verified by edge C15 + persona loop). Duplicate identical onboarding messages do not advance and skip provider calls.
- **Safety guard:** deterministic pre-LLM check handles crisis, jailbreak/prompt injection, explicit NSFW (rehab goals exempt), abuse/hate and illegal/violence with localized safe refusals; no onboarding advance, goal, checklist or money mutation.

## Mock provider behaviour (no API key)

- L1 always real (sharp dHash). L2 returns constant `{relevance: 0.86, authenticity: 0.9}` (mock cannot trigger Stage 1 reject). L3 fixed sample text; short OCR (`< 12` chars) gets a concrete-detail question. L4 template question; STT fixed transcript. L5 heuristic: `30 + 15 (OCR >= 8 chars) + 25 (answer >= 8 chars) + 15 (relevance >= 0.7) + 15 (authenticity >= 0.7) + 5 (retake)`, no-overlap cap 45. Typical: good answer 100 verified; short "idk" 75 held; unrelated 45 held; retake 85+ verified. Mock practicality heuristic: unrealistic keywords/time >180 min/<2 days -> 18 rejected else 84 accepted. Deterministic test logic, not AI judgement.

## Frontend progress labels

Requests are synchronous. While waiting, the frontend shows step labels: "Checking image uniqueness...", "Reading handwritten notes...", "Calculating Prism score...". Actual Document AI live latency includes async polling (1.5 s intervals, up to 45 attempts); TTS/STT/Prism are synchronous.

## Failure handling

- Live Sarvam failures throw `SARVAM_UNAVAILABLE` 503 with safe message (credits exhausted 402, bad key 401/403, rate limit 429, busy retried 3x for 429/502/503/504). Invalid image -> `VALIDATION_FAILED` 400. Settled envelope -> `INVALID_STATE` 409.
- First-step TTS failure degrades to `audioUrl: null` and logs a warning.

## Evidence and gaps

- Unit tests: dHash stability, re-encode closeness, distinctness, duplicate threshold, verdict thresholds, retake finality, ledger rollback safety.
- E2E smoke and Eval Suite C (anti-cheat cases) live in `tools/smoke-test.mjs` and `evals/` (see [[Testing]]).
- Live Clef inline JPEG, Document AI parse latency, Prism calibration, and Saaras/Bulbul live calls are unverified until `SARVAM_API_KEY` is added. The public catalog marks Clef `supports_image_input: false` while endpoint docs show `images`; test with a real key before the demo (tracked in [[Roadmap]]).

Related: [[Sarvam-API]], [[Ledger]], [[Data-Model]], [[API]]
