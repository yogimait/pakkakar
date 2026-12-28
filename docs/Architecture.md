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

- **Web (`apps/web`)**: Mission Control 3-pane shell (`PakkaKarApp`, UI redesign v1–v4 — see `docs/vidhit-changes/` and `DESIGN.md`): left `WorkspaceSidebar` (Goal Sessions, `+ New Goal Session`, Global Wallet, status line), center `ExecutionPane` (Mission Control hero board: goal, stake, radial 3:00 AM IST countdown, interactive Bhai, Today's Checklist, practicality score, 10-day plan/vault summary, Session Vault, Verified notes), right docked `ChatStream` + `ChatComposer` (cards incl. `practicality` meter and `held` verdict, suggestion chips); below 1280px left rail folds into `WorkspaceDrawer` and board/checklist into `ExecutionDrawer` behind a quick-trigger bar; mobile empty state is a dark jewel Bhai spotlight. Vault Ledger / Progress drawers, 6 themes, 11-language switcher, cold-start loader, PWA manifest. Owner token (`pakkakar_owner_id`) + active workspace id in localStorage. All 4 drawers focus only on open and keep `onClose` in a ref so Escape restores opener focus without countdown re-renders stealing it. `DownscaleCard` decisions are keyed by message id so declining one offer never suppresses a later valid offer on the same envelope (`PakkaKarApp.tsx`, `MessageCard.tsx`). `lib/api.ts` is the only network layer and unwraps the `{status, statusCode, data}` envelope.
- **API (`apps/api`)**: all controllers are thin; services own behaviour (`ChatService`, `WorkspaceService`, `VaultService`, `ProofService`, `FirstStepService`, `LocalizationService`, `SarvamService`). Global `ResponseInterceptor` wraps plain return values with `ok()`; `AllExceptionsFilter` normalizes `AppException`, validation, body-parser 413, and Prisma errors into the error envelope. Swagger UI at `/docs`.
- **Database**: Prisma 6 + PostgreSQL on port **5435** (`tools/local-db.ps1`, user/db `pakkakar`). Migrations live in `apps/api/prisma/migrations/`.
- **Storage**: `storage/audio/<sha1>.wav` holds cached TTS clips (also mock demo audio). Path comes from `STORAGE_DIR` relative to the API working directory.

## Backend services

| Service | File | Responsibility |
|---|---|---|
| `SarvamService` | `src/sarvam/sarvam.service.ts` | One method per AI operation; live REST + retry/timeouts + error mapping. `SARVAM_PROVIDER=live` default never falls back to mock; `mock` is explicit test mode only. TTS SHA-1 cache |
| `LocalizationService` | `src/common/localization.service.ts` | Translates deterministic assistant text/card strings into the session language via Mayura before saving (LLM content is generated in-language directly) |
| `VaultService` | `src/vault/vault.service.ts` | Sessions, daily envelopes, proportional split, dynamic duration daily budgets (`dailyBudgetForDay`: base stake + stored `planRemainderInr` on final day), ledger hash chain, unlock/forfeit/rollover, 3:00 AM IST cron settlement, recalibration |
| `WorkspaceService` | `src/workspace/workspace.service.ts` | Workspace list + Global Wallet (`ownerId`), legacy claim, Practicality Gate plan storage, 10-day plan materialization, translated checklist rows + statuses, canonical-source language sync for goals/checklist/mini-goals/progress/plan summary |
| `ChatService` + safety guard | `src/chat/chat.service.ts`, `src/chat/safety.ts` | Deterministic safety gate before LLM analysis: crisis/self-harm (Tele-MANAS 14416, KIRAN 1800-599-0019, 112), jailbreak/prompt injection (EN/Hinglish/Hindi/Punjabi), explicit NSFW (rehab goals allowed), abuse/hate, illegal/violence; safety never advances onboarding or moves money. Onboarding 3 meaningful turns with duplicate-message guard, atomic turn-3 completion claim and **explicit discovery gate** (`common/discovery.ts`): never assumes timeframe or daily minutes; asks only missing values at turn 3 and completes only when both are user-stated (days/weeks/months 1–90, minutes 5–180); practicality gate reject/revise (stored counterTitle/counterMinutes/counterDays); plan + goal + checklist creation with N-day plan matching user timeframe; intent routing (excuse -> genuine downscale vs avoidance tiny step, stuck -> first-step, goal/duration change regenerates canonical N-day plan + replaces pending checklist and blocks settled/proof-in-progress, general/proof_help grounded in proof rule + checklist); language switch; message persistence |
| `ProofService` | `src/proof/proof.service.ts` | 3-stage proof: dHash duplicate, Stage 1 Clef+Document AI instant reject (`<0.45`), Stage 2 language-aware 105B follow-up, Stage 3 Prism (`>=80` verified; `<80` held + retake while locked), checklist status sync, progress card |
| `FirstStepService` | `src/firststep/firststep.service.ts` | PDF/photo/text -> micro-steps + cached audio brief in the selected language |
| Controllers | `src/controllers/*` | `sessions`, `goals/:goalId/proofs`, `proofs/:id/followup|retake`, `voice`, `translate`, `media`, `health` |

Pure deterministic logic lives outside Nest so it is unit-tested without a database: `vault/ledger.logic.ts` and `proof/dhash.ts`.

## Chat flow

```mermaid
stateDiagram-v2
  [*] --> Onboarding: new session
  Onboarding --> Onboarding: gibberish or off-topic, clarify reply, turn not counted
  Onboarding --> Onboarding: meaningful msg 1-2, LLM next question
  Onboarding --> Practicality: meaningful msg 3, extract goal + discovery
  Practicality --> Onboarding: score < 50, rejected + counter-proposal, revise goal
  Practicality --> Diagnosed: score >= 50, plan + goal + envelope + checklist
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

- Every onboarding turn calls `SarvamService.analyzeOnboarding` (105B conversations, strict JSON with one parse retry, explicit 503 on failure). Gibberish never advances turns or creates goals. Turn 3 also extracts `discovery {timeframeDays, dailyMinutes}`.
- Practicality Gate: `practicalityCheck` (Prism feasibility probability) scores 0–100. `<50` stores a rejected draft + counter-proposal (`practicality` card), creates no goal/envelope/checklist, and keeps onboarding open; next revised goal re-runs turn 3 with the rejection context. `>=50` generates a canonical English 10-day plan (`generatePlan`), saves it in `Session.planJson`, creates the goal + today's ₹20 envelope, materializes today's checklist (translated, English source kept), and returns `diagnosis` + `practicality` cards.
- Each `Session` is one isolated goal workspace (own chat, goal, checklist, stake, vault, progress). An anonymous browser `ownerId` groups workspaces for `GET /workspaces` (Global Wallet) and the Notes-style sidebar. Fixed stake per workspace: ₹200 / 10 days / ₹20 daily. New UI flow keeps one goal per workspace; chat `goal_change` updates the active goal in place, while legacy `POST /sessions/:id/goals` keeps proportional split for compatibility/tests.
- Post-onboarding `analyzeMessage` returns an intent + reply in the session language and receives active goal title, authoritative proof rule, accepted mini-goal, today's checklist, practicality score, diagnosis, streak and balances. `excuse` triggers Prism overload check + 105B/multilingual signals; `stuck` -> first-step; `goal_change` -> revise active goal; `proof_help` answers from stored proof rule (never invents "send Done note").
- Proof is a strict 3-stage flow: duplicate dHash -> Stage 1 Clef + Document AI (`relevance/authenticity < 0.45` instant reject, no follow-up) -> Stage 2 specific grounded question -> Stage 3 Prism (`>=80` verified unlock; `<80` held + retake card when slot free, envelope stays locked; user can retry fresh proof while timer runs). Threshold constants live in `ledger.logic.ts` (`VERIFIED_MIN_SCORE = 80`).
- Live errors surface as `503 SARVAM_UNAVAILABLE`; there is no silent mock fallback. `SARVAM_PROVIDER=mock` is explicit test mode only. No demo presets/seeded workspaces.

## Sarvam integration

Exact endpoints/model IDs are in [[Sarvam-API]]. All live calls use header `api-subscription-key`; `SARVAM_PROVIDER=live` (default) requires `SARVAM_API_KEY` and surfaces errors; `SARVAM_PROVIDER=mock` is an explicit offline test mode only. Failed live calls map to `SARVAM_UNAVAILABLE` (503); credit exhaustion (402), bad key (401/403), and rate limits (429) get specific messages. Document AI Parse is asynchronous: submit job without retry, poll status within a 75 s deadline, read `/results` JSON text blocks in reading order. TTS audio is cached by `sha1(provider|language|speaker|text)`.

Mock provider (test mode only): deterministic keyword diagnosis, overload heuristics, gibberish heuristic, fixture OCR text, constant Clef scores, heuristic Prism score, fixed transcript, passthrough translation, synthesized 2.4 s WAV tone. Never used automatically; production/live mode shows real errors instead.

## Localization flow (no English flash)

- Session has `preferredLanguage`. New assistant messages/cards are saved in that language and carry `Message.language`: LLM endpoints (`analyzeOnboarding`, `analyzeMessage`, `firstStep`, `generateFollowup`) receive an explicit language rule and output native-script target-language strings; deterministic server strings/cards go through `LocalizationService` (Mayura) before saving.
- Canonical source fields (`sourceTitle`/`sourceLanguage` on goals, progress cards, checklist items, `miniGoalSource`) prevent translation drift: switching language translates from the canonical source (not the already-translated value). Canonical plans are generated from a canonical English goal title (one translation when onboarding in an Indic language) and reject non-Latin-script plan output, so Hindi onboarding → English switch leaves zero Devanagari in plan summary/goal/checklist. `POST /sessions/:id/language` syncs goals, checklist items, mini-goals, progress titles and localized plan summary; the frontend also refetches state/vault/checklist/workspaces and translates existing messages/UI chrome labels before swapping atomically. Raw English is never painted as an intermediate step, and goal chips/Today's ledger never stay stuck in the old language.
- Global Wallet + workspace list (`GET /workspaces?ownerId=`) sum each workspace's allocated/locked/unlocked/forfeited money; all ledger invariants stay per workspace. Live countdown uses `cutoffAt`/`nextCutoffAt` (next 03:00 IST).

## Key decisions

- **Deterministic code owns money and verdict thresholds.** LLM/Prism output only feeds scores; `verdictFromScore`, duplicate checks, retry cap, and ledger transitions are pure functions.
- **Zero-login capability.** Active workspace id + browser-generated `ownerId` in `localStorage` are the only identity (plus `/workspaces/claim` for legacy sessions). No cookies or auth headers; do not treat as secure auth.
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
- Proof status transitions are guarded (`PENDING`/`CLARIFY`/`HELD` expected state) inside the same transaction that unlocks the envelope and creates the progress card. Retake eligibility requires `retryCount < 1`, no other HELD/CLARIFY proof on the envelope, no other retake used, and the single envelope retake slot; ineligible retakes return `409 INVALID_STATE` without side effects.
- Plan window: daily envelopes exist only for `durationDays` business dates from the first envelope date; zero-share envelopes are never created; settlement materializes skipped days inside the window, forfeits due envelopes in date order, recomputes trailing consecutive misses, isolates per-session failures, and counts streak once per business day (not per goal).

Related: [[API]], [[Data-Model]], [[Ledger]], [[Proof-Pipeline]], [[Sarvam-API]], [[Testing]]
