# PakkaKar

Chat-first anti-procrastination and micro-stake accountability agent for the **Sarvam Year-End Hackathon — Track 05: Stop Procrastinating**.

Users set daily goals by text or voice, lock a simulated deposit (₹200), get help starting avoided work (First-Step Agent), and verify real completion through a 5-layer anti-cheat pipeline before unlocking a daily ₹10–₹20 reward. Built for Indian students and young professionals: Hinglish-friendly, 10 Indian languages, ruled-notebook handwriting, and a zero-login 60-second judge demo.

**Live demo:** https://pakkakar.vercel.app · **API:** https://pakkakar-api-w5sh.onrender.com/health · **Swagger:** https://pakkakar-api-w5sh.onrender.com/docs

Repo: `https://github.com/yogimait/pakkakar` (public; project name may change).

<p align="center">
  <img src="docs/screenshots/mobile-chat.png" width="250" alt="PakkaKar mobile chat with verified receipt" />
  <img src="docs/screenshots/desktop-chat.png" width="560" alt="PakkaKar desktop Passbook Ledger chat" />
</p>
<p align="center">
  <img src="docs/screenshots/demo-bar.png" width="250" alt="Four one-tap demo scenarios" />
  <img src="docs/screenshots/vault-drawer.png" width="250" alt="Vault ledger and goals drawer" />
  <img src="docs/screenshots/progress-drawer.png" width="250" alt="Searchable verified notes drawer" />
</p>

## Design — Passbook Ledger

Modern, minimalist, subtle Indian-passbook identity: warm paper surfaces (`#F7F3EA` / `#FFFCF7`), ink indigo accent (`#243D73`), crisp 1px rules, tabular rupee figures, and one restrained verification seal. Self-hosted **Source Serif 4** display + **IBM Plex Sans** UI with per-script Indic fallbacks. Redesigned from Codex design research (`docs/Design-Research.md`) and Stitch MCP concepts (project `3791390151067423629`: Niyam Passbook, Kagaz Studio, Dastavez Modern, Vault Ledger & Goals). Full tokens and component anatomy: `DESIGN.md`.

Highlights: compact "Simulated vault" strip led by Unlocked, 2x2 mobile / 4-column desktop demo showcase, grouped chat with one honest pending row, single-surface receipt cards with expandable 5-layer checks, IST-grouped ledger drawer with receipt hashes, expandable verified notes, 44px controls, restored zoom, reduced-motion support.

## What works (implemented)

- **Chat onboarding:** 3-turn conversational goal setup + procrastination diagnosis card (`blank_page_freeze | overwhelm | distraction_loop | perfectionism`).
- **Simulated ₹200 vault:** fixed daily envelopes (₹20/day, 10 days), hash-chained ledger, 3:00 AM IST settlement cron, 2 consecutive-miss recalibration card.
- **Smart Downscale:** Prism-backed Genuine Overload vs Avoidance check; accepted mini-goal unlocks ₹10 and rolls ₹10 into a locked Buffer day envelope.
- **5-layer proof gate:** dHash duplicate rejection, Clef vision, Document AI OCR, 105B content-grounded follow-up (text or Saaras voice), Prism calibrated verdict (≥85 verified, 60–84 one live-photo retake, <60 rejected). Zero false unlocks enforced by deterministic code.
- **First-Step Agent:** PDF/photo/text -> 3 micro-steps + spoken brief (Bulbul v4 Flash, SHA-1 cached WAV).
- **Progress Vault:** verified proofs become searchable revision cards.
- **10 Indian languages + English:** language switcher, Mayura translation endpoint, Saaras STT, Bulbul TTS cache.
- **Zero-login judge demo:** four one-click presets that work without live AI calls (Stuck on boring PDF, Genuine excuse, Valid handwritten notes +₹20, Fake/recycled photo rejected).
- **Mobile-first PWA UI:** Next.js 15 App Router, React 19, Tailwind v4, Passbook Ledger design system, single-surface receipt cards, IST-grouped ledger + searchable notes drawers, mic + camera/file upload, honest pending status row, PWA manifest.
- **Sample assets + demo kit:** `apps/web/public/samples/sample-chapter.pdf` and `sample-notes.jpg`; 90-second demo walkthrough and submission checklist in `docs/Demo-Script.md`; deployment guide in `docs/Deployment.md`.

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

See `docs/Architecture.md` for the component map, `docs/API.md` for the contract and envelope, `docs/Ledger.md` and `docs/Proof-Pipeline.md` for the rules, `docs/Sarvam-API.md` for verified Sarvam contracts, `docs/Design-Research.md` + `DESIGN.md` for the UI system, `docs/Deployment.md` for Render/Vercel release steps, and `docs/Demo-Script.md` for the judge demo walkthrough.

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
npm run smoke                     # run against mock mode to avoid spending Sarvam credits
node evals/run-evals.mjs          # 31 eval cases; add --live only when credits allow
```

Current verification (2026-12-27): API Jest 20/20, web Vitest 9/9, typecheck/lint/build pass, Impeccable detector exit 0, smoke 19/19, mock evals 31/31 with 0 false unlocks. Live Sarvam check verified all 7 products (105B, Clef inline JPEG, Document AI Parse on image + PDF sample, Prism verdict + overload, Bulbul 32 s WAV brief, Saaras round-trip, Mayura translation). Full details in `docs/Testing.md`.

## Team and docs

Three-agent build (lead `opencode`, Antigravity frontend + Stitch MCP design, Codex research/QA), documented in `docs/Team.md`, `AGENTS.md`, `GEMINI.md`. Docs vault map: `docs/Home.md`.

## Status and limits

See `docs/Roadmap.md` and `docs/Testing.md`. Remaining: Render + Vercel deployment (guide ready in `docs/Deployment.md`), real-photo live verified unlock, real mobile HTTPS check, demo video/submission forms. Current limits: anonymous sessions (no auth), per-session duplicate detection, one retake per envelope, buffer envelopes have no redemption path yet, local audio disk cache, live Sarvam calls consume the shared ₹1000 credit pool (demo presets are free). Mock mode is deterministic test/demo logic, not AI judgement.

## Credits

Vault/ledger, chat-first core, proof pipeline, and frontend built for the Sarvam Year-End Hackathon 2026 (Dec 25–30). NestJS envelope/filter and local Postgres helper patterns adapted from the author's earlier `Chat-Image-Pipeline` project.
