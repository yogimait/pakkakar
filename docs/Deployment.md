# Deployment (Render + Vercel + PostgreSQL)

Status: **prepared, not deployed yet.** Everything needed is in the repo; run these steps once accounts are confirmed.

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
   - `SARVAM_API_KEY=<your key>` (required for live Sarvam; without it provider falls back to mock)
   - `SARVAM_PROVIDER=auto` (already in blueprint)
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

- [ ] `GET https://<render-api>.onrender.com/health` -> `{ status: true, data: { status: "ok", sarvamProvider: "live" } }`
- [ ] `GET https://<render-api>.onrender.com/docs` Swagger loads.
- [ ] Web URL loads on desktop (480px shell centered) and mobile; PWA manifest + icon present.
- [ ] "Try Live Demo": all 4 presets work (zero Sarvam credits, instant).
- [ ] Real chat onboarding (3 turns) creates diagnosis card and goal; vault shows ₹200 locked.
- [ ] One real proof upload on a mobile browser over HTTPS: camera capture works, follow-up answer returns verification card; check result honestly (live Clef may reject low-quality/synthetic photos).
- [ ] Audio brief plays over HTTPS (mixed-content safe: API HTTPS + `NEXT_PUBLIC_API_URL` HTTPS).
- [ ] Vault Ledger drawer shows hash-chained entries; Progress Vault search works.
- [ ] Language switcher calls `/translate` and persists `preferredLanguage`.
- [ ] Restart/redeploy: DB data persists; no secrets in client bundle (`NEXT_PUBLIC_*` only holds API URL).
- [ ] GitHub README updated with live URL + screenshots; `docs/Testing.md` updated with live URL evidence.

## Cost and credits guardrails

- Sarvam free credit pool is shared (₹1000 total). Demo presets never call Sarvam. Real chat/proof/first-step calls consume credits; Document AI Parse is the most expensive per call. For demos, use presets + one real proof max.
- `evals/run-evals.mjs --live` hits all 10 languages and multiple proof cases; run only when credits allow.
- Render/Vercel free tiers suffice for the hackathon submission.

## Rollback

- Vercel: instant rollback to previous deployment in dashboard.
- Render: redeploy previous commit; DB migrations are additive (`prisma migrate deploy`).
