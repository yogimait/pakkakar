# PakkaKar

Chat-first anti-procrastination and micro-stake accountability agent for the **Sarvam Year-End Hackathon — Track 05: Stop Procrastinating**.

Users set daily goals by text or voice, lock a simulated deposit (₹200), get help starting avoided work (First-Step Agent), and verify real completion through a 5-layer anti-cheat pipeline before unlocking a daily ₹10–₹20 reward. Built for Indian students and young professionals: Hinglish-friendly, 10 Indian languages, ruled-notebook handwriting, and a zero-login 60-second judge demo.

Repo: `https://github.com/yogimait/pakkakar` (public; project name may change).

## What works (implemented)

- **Chat onboarding:** 3-turn conversational goal setup + procrastination diagnosis card (`blank_page_freeze | overwhelm | distraction_loop | perfectionism`).
- **Simulated ₹200 vault:** fixed daily envelopes (₹20/day, 10 days), hash-chained ledger, 3:00 AM IST settlement cron, 2 consecutive-miss recalibration card.
- **Smart Downscale:** Prism-backed Genuine Overload vs Avoidance check; accepted mini-goal unlocks ₹10 and rolls ₹10 into a locked Buffer day envelope.
- **5-layer proof gate:** dHash duplicate rejection, Clef vision, Document AI OCR, 105B content-grounded follow-up (text or Saaras voice), Prism calibrated verdict (≥85 verified, 60–84 one live-photo retake, <60 rejected). Zero false unlocks enforced by deterministic code.
- **First-Step Agent:** PDF/photo/text -> 3 micro-steps + spoken brief (Bulbul v4 Flash, SHA-1 cached WAV).
- **Progress Vault:** verified proofs become searchable revision cards.
- **10 Indian languages + English:** language switcher, Mayura translation endpoint, Saaras STT, Bulbul TTS cache.
- **Zero-login judge demo:** four one-click presets that work without live AI calls (Stuck on boring PDF, Genuine excuse, Valid handwritten notes +₹20, Fake/recycled photo rejected).
- **Mobile-first PWA UI:** Next.js 15 App Router, React 19, Tailwind v4, warm-neutral chat shell, inline cards, vault/progress drawers, mic + camera/file upload, cold-start progress lines.

Backend has a `live | mock` Sarvam seam (`SARVAM_PROVIDER=auto` uses live when `SARVAM_API_KEY` is set; otherwise deterministic mock). Demo presets always use seeded data + real ledger transitions.

## Tech stack and layout

```
apps/api        NestJS 11 REST /api/v1, Prisma 6, PostgreSQL 18, Swagger /docs
apps/web        Next.js 15 + React 19 + Tailwind v4 PWA (port 3100)
docs/           Obsidian vault; start at docs/Home.md
tools/          local Postgres helper (port 5435), Prisma runner, smoke test
evals/          Eval Suites A/B/C + reports
```

Sarvam models (verified in `docs/Sarvam-API.md`): `sarvam-105b-conversations` (chat), `sarvam-prism` (Decisions text), `clef` (Decisions vision, inline base64 JPEG), `sarvam-vision-v1` via Document AI Parse (async job), `saaras:v4` (STT), `bulbul:v4-flash` (TTS), `mayura:v1` (translation).

See `docs/Architecture.md` for the component map, `docs/API.md` for the contract and envelope, `docs/Ledger.md` and `docs/Proof-Pipeline.md` for the rules.

## Local setup

Prerequisites: Node 22+, PostgreSQL 18 installed under `C:\Program Files\PostgreSQL` (or your own `DATABASE_URL`).

```bash
npm install
cp .env.example .env           # then set SARVAM_API_KEY (optional for mock mode)
npm run db:start               # local Postgres cluster on 127.0.0.1:5435
npm run db:deploy              # apply Prisma migrations
npm run dev                    # API :4000 + web :3100
```

Open `http://localhost:3100` (UI), `http://localhost:4000/health` (API health), `http://localhost:4000/docs` (Swagger). `npm run dev:api` / `npm run dev:web` run each side separately.

Environment (`.env`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `WEB_ORIGIN` | `http://localhost:3100` | Comma-separated CORS allowlist (also allows `*.vercel.app`) |
| `DATABASE_URL` | `postgresql://pakkakar:pakkakar@127.0.0.1:5435/pakkakar?schema=public` | Postgres connection |
| `SARVAM_PROVIDER` | `auto` | `auto` = live when key set, else deterministic mock; `live`; `mock` |
| `SARVAM_API_KEY` | empty | Sarvam AI subscription key (server-side only) |
| `SARVAM_TTS_SPEAKER` | `shubh_enhi_ads` | Bulbul v4 Flash persona id |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Web client API base |
| `STORAGE_DIR` | `storage` | Audio cache directory |

Every JSON response uses the mandatory envelope: `{ "status": true, "statusCode": 200, "data": ... }` or `{ "status": false, "statusCode": 404, "message": ..., "error": { "code": ..., "details": ... } }`. Binary audio endpoints are exempt.

## Verify

```bash
npm run typecheck --workspace @pakkakar/api
npm test --workspace @pakkakar/api
npm run typecheck --workspace @pakkakar/web && npm run lint --workspace @pakkakar/web && npm run test --workspace @pakkakar/web && npm run build --workspace @pakkakar/web
npm run smoke                     # API must be running
node evals/run-evals.mjs          # mock provider unless --live
```

## Team and docs

Three-agent build (lead `opencode`, Antigravity frontend, Codex research/QA), documented in `docs/Team.md`, `AGENTS.md`, `GEMINI.md`. Docs vault map: `docs/Home.md`.

## Status and limits

See `docs/Roadmap.md` and `docs/Testing.md`. Current limits: anonymous sessions (no auth), per-session duplicate detection, retry cap per submission, local audio disk cache, live Sarvam paths and production deploy pending `SARVAM_API_KEY` and hosting accounts. Mock mode is deterministic test/demo logic, not AI judgement.

## Credits

Vault/ledger, chat-first core, proof pipeline, and frontend built for the Sarvam Year-End Hackathon 2026 (Dec 25–30). NestJS envelope/filter and local Postgres helper patterns adapted from the author's earlier `Chat-Image-Pipeline` project.
