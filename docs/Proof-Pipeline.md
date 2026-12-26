# Proof Pipeline (5-Layer Anti-Cheat)

Sources: `apps/api/src/proof/proof.service.ts`, `apps/api/src/proof/dhash.ts`, `apps/api/src/sarvam/sarvam.service.ts`, thresholds in `apps/api/src/vault/ledger.logic.ts`.

```mermaid
flowchart TD
  A[POST /goals/:goalId/proofs imageBase64] --> B[L1 dHash compute + duplicate check]
  B -->|near match in this session| R1[REJECTED confidence 0, envelope stays locked]
  B -->|fresh| C[L2 Clef vision: relevance + authenticity on JPEG data URI]
  B -->|fresh| D[L3 Document AI Parse: OCR text from photo]
  C & D --> E[L4 Sarvam 105B generates 1 content-grounded follow-up question]
  E --> P[proof_request card mode=followup]
  P --> F[POST /proofs/:id/followup text or voice Saaras v4]
  F --> G[L5 Prism noul: probability proof is genuine]
  G --> H{score = round(p*100)}
  H -->|>= 85| V[VERIFIED: unlock envelope + progress card]
  H -->|60-84 and retry available| C1[CLARIFY + proof_request retake: fresh photo with two fingers]
  C1 --> RT[POST /proofs/:id/retake fresh image]
  RT --> G2[Clef liveness + Prism final]
  G2 -->|>= 85| V
  G2 -->|< 85| R2[REJECTED final]
  H -->|< 60| R3[REJECTED, logged]
```

## Layers as implemented

| Layer | Spec | Implementation |
|---|---|---|
| L1 Duplicate image rejection | Deterministic dHash | `computeDhash` via sharp: grayscale 9x8, horizontal neighbour bits, 16 hex chars. Duplicate when Hamming distance <= **8** to any `imageDhash` / `retakeDhash` already stored in the session. Duplicate returns `verification_result` rejected (confidence 0) with no Sarvam calls. |
| L2 Visual authenticity | Clef vision | `SarvamService.clefCheck`: `POST /v2/systemone`, `model: "clef"`, `images: [data:image/jpeg;base64,...]` (uploads are normalized to JPEG), two `noul` questions: `relevant` and `authentic`. Stores `{relevance, authenticity}`. |
| L3 Handwriting/document extraction | Document AI | `documentParse`: async `POST /doc-ai/v1/job/parse` (file, output_format md/json, content_type printed/handwritten, language), poll `/status`, read `/results` text blocks. Used for notebook photos in proofs and PDFs/photos in first-step. |
| L4 Live content cross-check | 105B question + Saaras answer | `generateFollowup` asks `sarvam-105b-conversations` for one short question grounded in extracted text. Follow-up answer accepts text or voice (`audioBase64` -> `POST /speech-to-text`, `saaras:v4`, mode transcribe). |
| L5 Calibrated verdict | Prism | `prismVerdict`: `POST /v2/systemone`, `model: "sarvam-prism"`, text/JSON telemetry only (goal, proof rule, OCR text, question, answer, Clef scores, retake flag). `noul` probability -> score 0-100. |

## Deterministic gate

- `verdictFromScore`: `>= 85` verified, `60-84` clarify, `< 60` rejected.
- Clarify with `retryCount < 1` (and no other retake used on the same envelope) -> proof `CLARIFY`, returns a `verification_result` clarify card plus a `proof_request` retake card ("fresh photo of the same scene holding up two fingers").
- `POST /proofs/:id/retake`: new image subjected to dHash duplicate check again, Clef in retake/liveness mode, then Prism with both Clef signals. `finalRetakeVerdict`: only `>= 85` verifies; anything else is final rejected.
- Retake cap: `retryCount < 1` per submission; a duplicate retake is rejected without calling Sarvam.
- On verified: one transaction settles the envelope via `VaultService.unlockForVerifiedProof`, marks proof `VERIFIED`, creates a `ProgressCard` (extracted text or answer, title `goal — dateIst`), then emits the `verification_result` card with unlocked/rolled-over amounts and per-step evidence.
- Verified or rejected attempts never delete the envelope; rejected leaves it `LOCKED` (forfeits at settlement if the day ends).

## Hardening details

- **Retake liveness gate:** `POST /proofs/:id/retake` claims the single retry slot in one transaction on `DailyEnvelope.retakeClaimedByProofId` + proof `retryCount`, rejects when Clef `relevance < 0.7` or `authenticity < 0.7` (deterministic reject), passes both retake Clef scores into live Prism as `retakeClefRelevance` / `retakeClefAuthenticity` with a liveness-specific question, and releases the slot if an upstream failure leaves no final verdict.
- **Accepted downscale task:** if the envelope has `downscaleAccepted = true`, Clef, follow-up generation, Prism verification and retake all use the persisted `miniGoal` as the task instead of the original full goal. A new overload message cannot overwrite an accepted offer.
- **State guards:** follow-up verification claims `PENDING` conditionally; retake verification claims `CLARIFY`; envelope unlock claims `LOCKED`; all happen inside the same transaction as progress card creation. Replayed or concurrent requests get `409 INVALID_STATE`.
- **OCR normalization:** proof images are converted to JPEG buffers for Document AI (never raw WebP), first-step images are normalized too, and audio uploads get audio-appropriate filename extensions. Live Document AI results are read in `reading_order`; empty live output stays empty (proof falls back to a generic follow-up question, first-step returns `400 VALIDATION_FAILED` instead of using mock fixture text).
- **Document AI time budget:** job creation is not retried (avoids duplicate jobs on ambiguous timeout); status/results polling shares one 75-second deadline.
- **Translation/TTS:** translation only skips when explicit source equals target; missing upstream `translated_text` is a 503 error; TTS accepts the full 2,500-character limit.
- **Onboarding race guard:** turn increments and completion use conditional `updateMany` on the previous turn count; concurrent onboarding messages get `409 INVALID_STATE`.

## Mock provider behaviour (no API key)

- L1 is always real (sharp dHash). L2 returns constant `{relevance: 0.86, authenticity: 0.9}`. L3 returns fixed sample handwritten/PDF text. L4 returns a template question; STT returns a fixed transcript. L5 heuristic: `30 + 15 (OCR >= 8 chars) + 25 (answer >= 8 chars, else 5 for >= 3) + 15 (relevance >= 0.7) + 15 (authenticity >= 0.7) + 5 (retake)` capped at 100. Typical: good answer 100 verified; 3-7 char answer 80 clarify; retake 85 verified. This is deterministic test logic, not AI judgement.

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
