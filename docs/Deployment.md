# Deployment (Render + Vercel + PostgreSQL)

Status: **deployed 2026-12-27.**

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
- [ ] Real chat onboarding (Hindi) + real proof on desktop/mobile HTTPS after deploy: replies/cards fully in selected language, gibberish gets clarifying reply without advancing onboarding; all 7 products verified live locally; deployed chat smoke tested with minimal calls.
- [ ] Language switch: localizing overlay, full UI + history switch together, no English-first flash.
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
