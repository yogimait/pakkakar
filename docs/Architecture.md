# Architecture

PakkaKar is a decoupled monorepo: a mobile-first Next.js chat/PWA client talks to a NestJS REST API (`/api/v1`) backed by PostgreSQL through Prisma. Every AI capability goes through one `SarvamService` seam that runs live Sarvam calls when `SARVAM_API_KEY` is set, or a deterministic in-process mock otherwise.

## Runtime map

```mermaid
flowchart LR
  subgraph Web["apps/web - Next.js 15 PWA (port 3100)"]
    UI["Chat UI + cards + suggestion chips"]
    VaultStrip["Vault + Progress drawers"]
    Theme["6 themes + localized UI labels"]
    Client["lib/api.ts envelope client"]
  end
  subgraph API["apps/api - NestJS 11 (port 4000)"]
    Ctrl["Controllers + ValidationPipe"]
    Chat["ChatService (onboarding + intents)"]
    Vault["VaultService + hash-chained ledger"]
    Proof["ProofService (5-layer gate)"]
    First["FirstStepService"]
    Loc["LocalizationService"]
    Voice["Voice / Translate / Media"]
    SarvamSvc["SarvamService (live or explicit mock test mode)"]
  end
  PG[(PostgreSQL 18 via Prisma)]
  FS[(storage/audio WAV cache)]
  SarvamAI["Sarvam AI APIs"]

  UI --> Client
  VaultStrip --> Client
  Theme --> Client
  Client -->|JSON envelope| Ctrl
  Ctrl --> Chat
  Ctrl --> Vault
  Ctrl --> Proof
  Ctrl --> First
  Ctrl --> Voice
  Chat --> PG
  Vault --> PG
  Proof --> PG
  First --> PG
  Chat --> Loc
  Vault --> Loc
  Chat --> SarvamSvc
  Proof --> SarvamSvc
  First --> SarvamSvc
  Voice --> SarvamSvc
  Loc --> SarvamSvc
  Voice --> FS
  SarvamSvc --> FS
  SarvamSvc -.->|live API calls| SarvamAI
```

- **Web (`apps/web`)**: single-page chat shell (`PakkaKarApp`), sticky vault strip, composer (text, mic via MediaRecorder, camera/file upload), six inline cards (`MessageCard`), Vault Ledger drawer, Progress Vault drawer, demo bar, 10-language switcher, cold-start progress lines, PWA manifest. `lib/api.ts` is the only network layer and unwraps the `{status, statusCode, data}` envelope.
- **API (`apps/api`)**: all controllers are thin; services own behaviour. Global `ResponseInterceptor` wraps plain return values with `ok()`; `AllExceptionsFilter` normalizes `AppException`, validation, and Prisma errors into the error envelope. Swagger UI at `/docs`.
- **Database**: Prisma 6 + PostgreSQL on port **5435** (`tools/local-db.ps1`, user/db `pakkakar`). Migrations live in `apps/api/prisma/migrations/`.
- **Storage**: `storage/audio/<sha1>.wav` holds cached TTS clips (also mock demo audio). Path comes from `STORAGE_DIR` relative to the API working directory.

## Backend services

| Service | File | Responsibility |
|---|---|---|
| `SarvamService` | `src/sarvam/sarvam.service.ts` | One method per AI operation; live REST + retry/timeouts + error mapping. `SARVAM_PROVIDER=live` default never falls back to mock; `mock` is explicit test mode only. TTS SHA-1 cache |
| `LocalizationService` | `src/common/localization.service.ts` | Translates deterministic assistant text/card strings into the session language via Mayura before saving (LLM content is generated in-language directly) |
| `VaultService` | `src/vault/vault.service.ts` | Sessions, daily envelopes, proportional split, ledger hash chain, unlock/forfeit/rollover, 3:00 AM IST cron settlement, recalibration |
| `ChatService` | `src/chat/chat.service.ts` | LLM-driven onboarding (3 meaningful turns, gibberish guard), goal creation, intent routing (excuse -> downscale, stuck -> first-step, goal change, general), language switch, message persistence |
| `ProofService` | `src/proof/proof.service.ts` | Proof submission, dHash duplicate reject, Clef + Document AI, language-aware follow-up, Prism gate, retake cap, progress card |
| `FirstStepService` | `src/firststep/firststep.service.ts` | PDF/photo/text -> micro-steps + cached audio brief in the selected language |
| Controllers | `src/controllers/*` | `sessions`, `goals/:goalId/proofs`, `proofs/:id/followup|retake`, `voice`, `translate`, `media`, `health` |

Pure deterministic logic lives outside Nest so it is unit-tested without a database: `vault/ledger.logic.ts` and `proof/dhash.ts`.

## Chat flow

```mermaid
stateDiagram-v2
  [*] --> Onboarding: new session
  Onboarding --> Onboarding: gibberish or off-topic, clarify reply, turn not counted
  Onboarding --> Onboarding: meaningful msg 1-2, LLM next question
  Onboarding --> Diagnosed: meaningful msg 3, diagnosis card + goal + today envelope
  Diagnosed --> ClarifyReply: gibberish or off-topic
  ClarifyReply --> Diagnosed: next user message
  Diagnosed --> DownscaleOffer: excuse intent + genuine overload signal
  DownscaleOffer --> MiniGoalAccepted: user accepts
  DownscaleOffer --> Diagnosed: user declines or avoidance
  MiniGoalAccepted --> Verified: proof + follow-up clear gate
  Diagnosed --> FirstStepCard: stuck intent
  FirstStepCard --> Diagnosed: next user message
  Diagnosed --> GoalChanged: goal_change intent
  GoalChanged --> Diagnosed: new goal created
  Diagnosed --> GeneralReply: general or proof_help intent
  GeneralReply --> Diagnosed: next user message
  Diagnosed --> Verified: proof + follow-up clear gate
  Verified --> Diagnosed: next day envelope
```

- Every onboarding turn calls `SarvamService.analyzeOnboarding` (105B conversations, strict JSON with one parse retry, explicit 503 on failure). Gibberish never advances turns or creates goals.
- Post-onboarding `analyzeMessage` returns an intent + reply in the session language. Only `excuse` triggers Prism `overloadCheck`.
- Live errors surface as `503 SARVAM_UNAVAILABLE`; there is no silent mock fallback. `SARVAM_PROVIDER=mock` is explicit test mode only.
- Direct `POST /sessions/:id/goals` still exists for tests/advanced use.

## Sarvam integration

Exact endpoints/model IDs are in [[Sarvam-API]]. All live calls use header `api-subscription-key`; `SARVAM_PROVIDER=live` (default) requires `SARVAM_API_KEY` and surfaces errors; `SARVAM_PROVIDER=mock` is an explicit offline test mode only. Failed live calls map to `SARVAM_UNAVAILABLE` (503); credit exhaustion (402), bad key (401/403), and rate limits (429) get specific messages. Document AI Parse is asynchronous: submit job without retry, poll status within a 75 s deadline, read `/results` JSON text blocks in reading order. TTS audio is cached by `sha1(provider|language|speaker|text)`.

Mock provider (test mode only): deterministic keyword diagnosis, overload heuristics, gibberish heuristic, fixture OCR text, constant Clef scores, heuristic Prism score, fixed transcript, passthrough translation, synthesized 2.4 s WAV tone. Never used automatically; production/live mode shows real errors instead.

## Localization flow (no English flash)

- Session has `preferredLanguage`. New assistant messages/cards are saved in that language and carry `Message.language`: LLM endpoints (`analyzeOnboarding`, `analyzeMessage`, `firstStep`, `generateFollowup`) receive an explicit language rule and output native-script target-language strings; deterministic server strings/cards go through `LocalizationService` (Mayura) before saving.
- Switching language calls `POST /sessions/:id/language`, then the frontend translates existing messages from each `message.language` and UI chrome labels before swapping the visible language under a localizing overlay. Raw English is never painted as an intermediate step.

## Key decisions

- **Deterministic code owns money and verdict thresholds.** LLM/Prism output only feeds scores; `verdictFromScore`, duplicate checks, retry cap, and ledger transitions are pure functions.
- **Zero-login session capability.** The session id in `localStorage` is the only identity. No cookies or auth headers; do not treat it as secure auth.
- **No SSE for chat.** Simple request/response keeps the API easy to test. Frontend cold-start progress lines are UX placeholders while synchronous calls run.
- **Local Postgres helper** port 5435 (Chat-Image-Pipeline uses 5434 on the same machine). Reused pattern from that project with attribution in DevVault.
- **No demo presets.** Demo seeded sessions were removed by user request; every session uses real LLM/Sarvam flows (test mode mock is explicit and isolated to automated tests). Sample PDF remains at `apps/web/public/samples/sample-chapter.pdf` for real First-Step upload.

## Reused patterns

Adapted from `D:\Projects\chat-image-pipeline` (see DevVault `Chat-Image-Pipeline` hub): `common/http/{envelope,response.interceptor,all-exceptions.filter,response.types}.ts`, `common/errors/*`, `tools/db.mjs`, `tools/local-db.ps1`. No code is shared at runtime.

## Deployment shape

- Web: Vercel (`apps/web`, root `apps/web`, env `NEXT_PUBLIC_API_URL`).
- API: Render web service from repo root (`npm install && npm run db:deploy && npm start --workspace @pakkakar/api`, health `/health`) + Render/Supabase/Neon PostgreSQL (`DATABASE_URL`, `SARVAM_API_KEY`, `SARVAM_PROVIDER=auto`, `WEB_ORIGIN`, `STORAGE_DIR`). Render disk or ephemeral storage caveat: audio cache regenerates lazily if storage is ephemeral.
- Exact deploy steps and live URLs are added once accounts are connected. See [[Roadmap]].

## Known limits

- No auth, user accounts, or per-user rate limiting; sessions are anonymous capabilities.
- Duplicate detection is per session, not global.
- Retry cap is one retake per proof submission and one retake per envelope per day; a rejected proof leaves its envelope locked until settlement.
- Buffer envelopes accumulate rollover money but there is no redemption path yet (bonus-day spending is a planned feature).
- Storage is local disk; no object storage yet.
- Live Sarvam paths (Clef images, Document AI parse, Prism Gate, TTS/STT/translate) are implemented per docs but unverified until `SARVAM_API_KEY` is provided.

## Concurrency and settlement hardening (from T04 review)

- Per-session Postgres advisory lock (`pg_advisory_xact_lock(hashtext(sessionId))`) serializes ledger writers before their first read; envelope claims use conditional `updateMany where status = LOCKED` so one envelope settles once; duplicate retake slots are claimed atomically and released if an upstream failure leaves no final verdict.
- Proof status transitions are guarded (`PENDING`/`CLARIFY` expected state) inside the same transaction that unlocks the envelope and creates the progress card.
- Plan window: daily envelopes exist only for `durationDays` business dates from the first envelope date; zero-share envelopes are never created; settlement materializes skipped days inside the window, forfeits due envelopes in date order, recomputes trailing consecutive misses, isolates per-session failures, and counts streak once per business day (not per goal).

Related: [[API]], [[Data-Model]], [[Ledger]], [[Proof-Pipeline]], [[Sarvam-API]], [[Testing]]
