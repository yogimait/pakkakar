# Deployment (Render + Vercel + PostgreSQL)

Status: **deployed 2026-12-29; latest code release `9e66101` (explicit timeline/minutes onboarding + dynamic goal duration 1–90 days with exact ₹200 daily-envelope distribution and additive migration `20261228180000_plan_remainder`) live.** Render deploy `dep-dcpb24qvcj2c73b222s0` (manual API deploy required — auto-deploy from push did not fire; build ran `prisma migrate deploy` including `planRemainderInr`); Vercel production deploy built from the same commit (`app/page-93679ad0aab11e5d.js`). Previous release `53c63bf` (`dep-dcp8rprrjlhs7388qlrg`, persona-loop hardening); earlier: `95345e9` (`dep-dcoljfm8bjmc739694v0`, multi-workspace + UI redesign v1–v4), `2dc3cdb` (`dep-dcoedmvb9u1s73elv5t0`), `34b2674` (`dep-dcodnqmk1f9s73bdp48g`), `1f09c98` (`dep-dcocn6qvcj2c7383kfo0`), `f220731` (`dep-dcobjuuk1f9s73b7hafg`), `f99b766` (`dep-dcobei7b9u1s73edbn30`).

| Resource | URL / ID |
|---|---|
| Web (Vercel, production) | https://pakkakar.vercel.app |
| API (Render, live Sarvam provider) | https://pakkakar-api-w5sh.onrender.com (health `/health`, Swagger `/docs`) |
| Render service | `srv-dco3ib4ipgvc73e6m2r0` (`pakkakar-api-w5sh`, free plan, oregon) |
| Render Postgres | `dpg-dco3hu4ipgvc73e6krvg-a` (`pakkakar-db-w5sh`, free plan, Postgres 18, expires 2027-01-25) |
| Render Blueprint | `exs-dco3hq7lk1mc73dm8bvg` (`pakkakar`, auto-sync main) |
| Vercel project | `prj_170jUuW0cb3zphZ8NwYVUAYCuEog` (`pakkakar`, root `apps/web`, Node 22.x, deployment protection off) |

Env on Render: `SARVAM_API_KEY` (secret, set), `SARVAM_PROVIDER=live`, `DATABASE_URL` (from blueprint), `WEB_ORIGIN=https://pakkakar.vercel.app`, `STORAGE_DIR=storage`, `NODE_VERSION=22.12.0`. Env on Vercel: `NEXT_PUBLIC_API_URL=https://pakkakar-api-w5sh.onrender.com` (production/preview/development). Note: the first Render deploy built before the secret was applied; a manual redeploy (`trigger_deploy`) was required to pick up `SARVAM_API_KEY` and flip health to `live`. Changing env vars on Render triggers a restart/redeploy; wait for `/health` to show `sarvamProvider: "live"` again.

## Target shape

```mermaid
flowchart LR
  User[Browser / Mobile PWA] -->|HTTPS| Vercel[Vercel — apps/web Next.js]
  Vercel -->|HTTPS JSON + WAV| Render[Render Web Service — pakkakar-api]
  Render --> PG[(Render PostgreSQL pakkakar-db)]
  Render --> Sarvam[Sarvam AI APIs]
  Render --> Disk[(storage/audio WAV cache — ephemeral on free plan)]
```

- **API + DB:** `render.yaml` blueprint (root of repo). Service `pakkakar-api` (Node, health check `/health`) + database `pakkakar-db` (free plan).
- **Web:** Vercel project from the same GitHub repo, Root Directory `apps/web`.
- **DB alternative:** any managed Postgres (Supabase, Neon) — set `DATABASE_URL` and run `npm run db:deploy`.

## 1. Render (API + Postgres)

1. Render Dashboard -> **New** -> **Blueprint** -> select `yogimait/pakkakar` -> Apply. `render.yaml` creates the web service and Postgres.
2. Set secret env vars on `pakkakar-api`:
   - `SARVAM_API_KEY=<your key>` (required; live mode never falls back to mock)
   - `SARVAM_PROVIDER=live` (already in blueprint; `mock` is explicit test mode only)
   - `WEB_ORIGIN=https://<your-vercel-domain>` (optional for `*.vercel.app` because API CORS already allows any `https://*.vercel.app` origin; set for custom domains; comma-separated list allowed)
   - `NODE_VERSION=22.12.0` (in blueprint)
   - `DATABASE_URL` is wired automatically from `pakkakar-db`
   - **Redeploy after env/commit changes:** pushes to `main` did not trigger Render auto-deploy for this service; call `POST https://api.render.com/v1/services/<serviceId>/deploys` with `{ "commitId": "<full sha>" }` (or "Manual Deploy" in dashboard) and wait for status `live`.
3. Build / start (from blueprint):
   - Build: `npm install && npm run db:deploy && npm run build --workspace @pakkakar/api`
   - Start: `npm run start --workspace @pakkakar/api` (runs `node dist/main.js` from `apps/api`)
   - Health check: `/health`
4. Notes:
   - `postinstall` in `apps/api` runs `prisma generate` during install.
   - Render free web services spin down after inactivity; first request is slow but API health recovers.
   - `STORAGE_DIR=storage` is ephemeral on free plan; cached TTS/demo audio regenerates lazily. Ledger/session data lives in Postgres.
   - Cron settlement runs in-process (`@nestjs/schedule`, 3:00 AM Asia/Kolkata) and needs a long-running service (Render web service works; serverless functions do not).

## 2. Vercel (Web)

1. Vercel Dashboard -> **Add New** -> **Project** -> import `yogimait/pakkakar`.
2. Settings:
   - **Root Directory:** `apps/web`
   - **Include source files outside of the Root Directory:** enabled (for the root `package-lock.json` / workspace install).
   - **Framework Preset:** Next.js (auto-detected).
   - **Install Command:** `cd ../.. && npm install --ignore-scripts --no-audit --no-fund` (if Vercel does not auto-install from the repo root).
   - **Build Command:** default `npm run build` (runs in `apps/web`).
3. Environment variables:
   - `NEXT_PUBLIC_API_URL=https://<render-api>.onrender.com` (no trailing slash)
4. Deploy. The API CORS allowlist accepts `https://*.vercel.app` origins automatically, plus localhost:3100.

## 3. Post-deploy verification checklist

- [x] `GET https://pakkakar-api-w5sh.onrender.com/health` -> `{ status: true, data: { status: "ok", sarvamProvider: "live" } }` (after manual redeploy to apply `SARVAM_API_KEY`)
- [x] `GET https://pakkakar-api-w5sh.onrender.com/docs` Swagger loads (HTTP 200).
- [x] Web URL `https://pakkakar.vercel.app` loads (HTTP 200, title "PakkaKar - Passbook Ledger Accountability"); built JS bundle contains `pakkakar-api-w5sh.onrender.com`.
- [x] CORS preflight from `https://pakkakar.vercel.app` -> HTTP 204, `Access-Control-Allow-Origin: https://pakkakar.vercel.app`.
- [x] Deployed real chat smoke (minimal live calls, commit `f99b766`): `GET /api/v1/demo/presets` -> 404 `NOT_FOUND` (demos removed); `POST /sessions {hi-IN}` + gibberish `asdkjh qweqwe zxcv` -> HTTP 201, `language: hi-IN`, no card, reply `नमस्ते! लगता है आपका संदेश थोड़ा अस्पष्ट है। क्या आप आज का अपना एक छोटा लक्ष्य बता सकते हैं?` (72 Devanagari chars, 0 Latin words); `POST /sessions/:id/language {en-IN}` -> HTTP 201 `en-IN`.
- [x] Deployed Vercel bundle (latest `f220731`): contains `translate/ui` localization path and Render API URL; contains no "Try Live Demo"/demo-bar text; HTTP 200.
- [x] Deployed `POST /api/v1/translate/ui` (one 105B call for all UI labels + cache): 6 Hindi labels first call 1.6 s cold, cached call 0.3 s: `["वॉल्ट","नोट्स","अनलॉक्ड","सिमुलेटेड वॉल्ट","लॉक्ड","जब्त"]`. Fixes the Mayura per-label 429 rate-limit storm found while localizing UI chrome.
- [x] Deployed personality release `1f09c98`: `/health` live; `/api/v1/demo/presets` 404; deployed hi-IN gibberish message -> HTTP 201 `language: hi-IN`, Hindi reply `नमस्ते! आज आपका कौन सा एक काम या लक्ष्य पूरा करना है?` with Hindi `suggestions: ["पढ़ाई शुरू करनी है","काम का लक्ष्य बताएं"]`, 0 Latin words; Vercel HTTP 200 bundle contains `passbook` loader, `Bhai`, `suggestions`, and `Appearance`/theme markers.
- [x] Deployed `2dc3cdb` (E2E release, Render `dep-dcoedmvb9u1s73elv5t0` + Vercel): `/health` 200 `sarvamProvider: "live"` (386 ms warm); `/api/v1/demo/presets` 404 `NOT_FOUND`; CORS preflight `https://pakkakar.vercel.app` 204 with matching `Access-Control-Allow-Origin`, unrelated origin gets no allow-origin; `POST /sessions {pa-IN}` 201 deposit ₹200; invalid proof MIME (`application/pdf` with PNG bytes) 400 `VALIDATION_FAILED` before any provider call; corrupt first-step PDF 400 `VALIDATION_FAILED`; malformed JSON 400 envelope; Vercel web 200 title `PakkaKar — Passbook Ledger Accountability`, bundle markers for coffee hexes (`#F3E9DD/#6F4E37/#1B1410/#D9A066`), `translate/ui`, Render API URL, `Ask Bhai`, `पासबुक` present, no demo/preset strings, no old mascot name.
- [x] Deployed `95345e9` (multi-workspace + UI redesign v1–v4, Render `dep-dcoljfm8bjmc739694v0` + Vercel): `/health` 200 `sarvamProvider: "live"`; additive migration applied via Render build; `GET /api/v1/workspaces?ownerId=release-check-95345e9` 200 with valid Global Wallet envelope (`allocatedInr/lockedInr/unlockedInr/forfeitedInr` zeros, empty workspaces); CORS preflight from `https://pakkakar.vercel.app` 204 with matching allow-origin; Vercel web 200 (`x-vercel-cache: PRERENDER`) bundle contains Mission Control/multi-workspace markers (`Global wallet`, `Goal sessions`, `New goal session`, `Send proof photo`, `Practicality score`, `mission-hero-surface`, Render API URL) and no demo strings (`Try Live Demo` absent).
- [x] Deployed `53c63bf` (persona-loop hardening, Render `dep-dcp8rprrjlhs7388qlrg` + Vercel): `/health` 200 `sarvamProvider: "live"`; `GET /api/v1/workspaces?ownerId=release-check-53c63bf` 200 valid Global Wallet envelope; CORS preflight 204 matching allow-origin; Vercel new page chunk `app/page-59c433edca63b4b1.js` (`x-vercel-cache: PRERENDER`, age 0) with UI bundle markers (`Global wallet`, `Goal sessions`, `New goal session`, `Send proof photo`, `Practicality score`, `mission-hero-surface`, Render API URL) and no `Try Live Demo`. No schema changes in this release (additive migration set unchanged).
- [x] Deployed `9e66101` (explicit timeline/minutes + dynamic duration, Render `dep-dcpb24qvcj2c73b222s0` + Vercel): `/health` 200 `sarvamProvider: "live"`; Render build ran additive migration `20261228180000_plan_remainder`; `GET /api/v1/workspaces?ownerId=release-check-9e66101` 200 valid Global Wallet envelope (Prisma selects Session including new column); CORS preflight 204 matching allow-origin; Vercel new page chunk `app/page-93679ad0aab11e5d.js` (`PRERENDER`) contains new copy (`No goals yet. Set one in chat to start your plan.`) and no old `start your 10-day plan` string or demo strings (`Global wallet` present).
- [ ] Real verified proof with a fresh real photo on desktop/mobile HTTPS (synthetic eval note honestly got clarify 84%, no unlock; local live pipeline verified all 7 products; 2026-12-28 real Wikimedia handwritten planner photo passed Clef 0.82/0.95 + Document AI OCR + grounded follow-up + duplicate dHash reject, but Prism held grounded answers at 38%/54%, no unlock).
- [ ] Language switch visual check on deployed URL (frontend local live E2E passed no-flash Hindi onboarding + hi->en atomic switch; mock full flows passed; deployed bundle verified).
- [ ] Real mobile camera/mic over HTTPS (camera/mic components verified locally via Edge E2E).
- [ ] Language switcher `/translate` on deployed URL (endpoint verified live locally; CORS verified deployed).
- [x] Secrets: `SARVAM_API_KEY` only server-side on Render; Vercel has only `NEXT_PUBLIC_API_URL`.
- [x] GitHub README updated with live URL + screenshots; `docs/Testing.md` updated with deployed evidence.

## Cost and credits guardrails

- Sarvam credit pool is shared (₹1000 total). Demo presets are removed; every chat/proof/first-step call consumes credits. Document AI Parse is the most expensive per call. Keep demos to one real proof max.
- `evals/run-evals.mjs --live` hits all 10 languages and multiple proof cases; run once after fixes and record the report.
- Render/Vercel free tiers suffice for the hackathon submission.

## Rollback

- Vercel: instant rollback to previous deployment in dashboard.
- Render: redeploy previous commit; DB migrations are additive (`prisma migrate deploy`).
