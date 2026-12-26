# Architecture

PakkaKar is a decoupled monorepo: a mobile-first Next.js chat/PWA client talks to a NestJS REST API (`/api/v1`) backed by PostgreSQL through Prisma. Every AI capability goes through one `SarvamService` seam that runs live Sarvam calls when `SARVAM_API_KEY` is set, or a deterministic in-process mock otherwise.

## Runtime map

```mermaid
flowchart LR
  subgraph Web["apps/web — Next.js 15 PWA (port 3100)"]
    UI[Chat stream + cards]
    VaultStrip[Vault strip + drawers]
    DemoBar[4-scenario demo bar]
    Client[lib/api.ts envelope client]
  end
  subgraph API["apps/api — NestJS 11 (port 4000)"]
    Ctrl[Controllers + ValidationPipe]
    Chat[ChatService state machine]
    Vault[VaultService + hash-chained ledger]
    Proof[ProofService 5-layer gate]
    First[FirstStepService]
    Demo[DemoService presets]
    Voice[Voice/Translate/Media]
    Sarvam[SarvamService live | mock]
  end
  PG[(PostgreSQL 18 :5435 via Prisma)]
  FS[(storage/audio WAV cache)]
  SarvamAI[Sarvam AI APIs]

  Web -->|JSON envelope| Ctrl
  Ctrl --> Chat & Vault & Proof & First & Demo & Voice
  Chat & Vault & Proof & First & Demo --> PG
  Voice --> FS
  Sarvam --> FS
  Sarvam -. live .-> SarvamAI
```

- **Web (`apps/web`)**: single-page chat shell (`PakkaKarApp`), sticky vault strip, composer (text, mic via MediaRecorder, camera/file upload), six inline cards (`MessageCard`), Vault Ledger drawer, Progress Vault drawer, demo bar, 10-language switcher, cold-start progress lines, PWA manifest. `lib/api.ts` is the only network layer and unwraps the `{status, statusCode, data}` envelope.
- **API (`apps/api`)**: all controllers are thin; services own behaviour. Global `ResponseInterceptor` wraps plain return values with `ok()`; `AllExceptionsFilter` normalizes `AppException`, validation, and Prisma errors into the error envelope. Swagger UI at `/docs`.
- **Database**: Prisma 6 + PostgreSQL on port **5435** (`tools/local-db.ps1`, user/db `pakkakar`). Migrations live in `apps/api/prisma/migrations/`.
- **Storage**: `storage/audio/<sha1>.wav` holds cached TTS clips (also mock demo audio). Path comes from `STORAGE_DIR` relative to the API working directory.

## Backend services

| Service | File | Responsibility |
|---|---|---|
| `SarvamService` | `src/sarvam/sarvam.service.ts` | One method per AI operation; live REST + retry/timeouts + error mapping, or deterministic mock. TTS SHA-1 cache |
| `VaultService` | `src/vault/vault.service.ts` | Sessions, daily envelopes, proportional split, ledger hash chain, unlock/forfeit/rollover, 3:00 AM IST cron settlement, recalibration |
| `ChatService` | `src/chat/chat.service.ts` | Onboarding 3-turn diagnosis, goal creation, excuse routing to downscale, stuck routing to first-step, message persistence |
| `ProofService` | `src/proof/proof.service.ts` | Proof submission, dHash duplicate reject, Clef + Document AI, follow-up, Prism gate, retake cap, progress card |
| `FirstStepService` | `src/firststep/firststep.service.ts` | PDF/photo/text -> micro-steps + cached audio brief |
| `DemoService` | `src/demo/demo.service.ts` | Four zero-login judge presets using deterministic seed data and real ledger transitions |
| Controllers | `src/controllers/*` | `sessions`, `goals/:goalId/proofs`, `proofs/:id/followup|retake`, `voice`, `translate`, `demo`, `media`, `health` |

Pure deterministic logic lives outside Nest so it is unit-tested without a database: `vault/ledger.logic.ts` and `proof/dhash.ts`.

## Chat flow

```mermaid
stateDiagram-v2
  [*] --> Onboarding: new session
  Onboarding --> Onboarding: user msg 1-2 (questions)
  Onboarding --> Diagnosed: user msg 3 -> diagnosis card + goal + today envelope
  Diagnosed --> DownscaleOffer: Prism says genuine overload
  DownscaleOffer --> MiniGoalAccepted: user accepts
  DownscaleOffer --> Diagnosed: user declines
  Diagnosed --> FirstStepCard: user says stuck/boring
  Diagnosed --> GeneralReply: other messages
  MiniGoalAccepted --> Verified: proof + follow-up clear gate
  Diagnosed --> Verified: proof + follow-up clear gate
  Verified --> Diagnosed: next day envelope
```

- Diagnosis is produced by `SarvamService.diagnose` (105B conversations, JSON parsed, mock keyword fallback).
- Goal extraction uses `extractGoal`; direct `POST /sessions/:id/goals` also exists for tests and seeding.
- Excuse handling uses Prism (`overloadCheck`) to separate genuine overload from avoidance. Only genuine overload creates a `downscale` card.

## Sarvam integration

Exact endpoints/model IDs are in [[Sarvam-API]]. All live calls use header `api-subscription-key`; `SARVAM_PROVIDER=auto|live|mock` (auto = live when key is non-empty). Failed live calls map to `SARVAM_UNAVAILABLE` (503) with safe messages; credit exhaustion (402), bad key (401/403), and rate limits (429) get specific messages. Document AI Parse is asynchronous: submit job, poll status every 1.5 s (45 attempts), read `/results` JSON text blocks. TTS audio is cached by `sha1(provider|language|speaker|text)`.

Mock provider: deterministic keyword diagnosis, overload heuristics, fixed OCR text, constant Clef scores, heuristic Prism score, fixed transcript, passthrough translation, and a synthesized 2.4 s WAV tone for TTS. Mock is for local/offline tests and zero-cost UI work, not a claim of live AI accuracy.

## Key decisions

- **Deterministic code owns money and verdict thresholds.** LLM/Prism output only feeds scores; `verdictFromScore`, duplicate checks, retry cap, and ledger transitions are pure functions.
- **Zero-login session capability.** The session id in `localStorage` is the only identity. No cookies or auth headers; do not treat it as secure auth.
- **No SSE for chat.** Simple request/response keeps the API easy to test. Frontend cold-start progress lines are UX placeholders while synchronous calls run.
- **Local Postgres helper** port 5435 (Chat-Image-Pipeline uses 5434 on the same machine). Reused pattern from that project with attribution in DevVault.
- **Demo presets never call Sarvam.** They seed a fresh demo session and use mock data + real ledger hashing so judges always get an instant result even if the network or key fails.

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
