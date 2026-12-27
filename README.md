# PakkaKar

Chat-first anti-procrastination and micro-stake accountability agent for the **Sarvam Year-End Hackathon — Track 05: Stop Procrastinating**.

Users set daily goals by text or voice, lock a simulated deposit (₹200), get help starting avoided work (First-Step Agent), and verify real completion through a 5-layer anti-cheat pipeline before unlocking a daily ₹10–₹20 reward. Built for Indian students and young professionals: Hinglish-friendly, 10 Indian languages, ruled-notebook handwriting, and a zero-login 60-second judge demo.

**Live demo:** https://pakkakar.vercel.app · **API:** https://pakkakar-api-w5sh.onrender.com/health · **Swagger:** https://pakkakar-api-w5sh.onrender.com/docs

Repo: `https://github.com/yogimait/pakkakar` (public; project name may change).

<p align="center">
  <img src="docs/screenshots/desktop-light.png" width="700" alt="PakkaKar Passbook light desktop with Bhai companion rail, open chat, focus rail and suggestions" />
</p>
<p align="center">
  <img src="docs/screenshots/mobile-chat.png" width="230" alt="PakkaKar mobile chat with Bhai mascot and suggestion chips" />
  <img src="docs/screenshots/desktop-dark.png" width="520" alt="PakkaKar dark mode with Bhai and Passbook Ledger theme" />
</p>
<p align="center">
  <img src="docs/screenshots/loader.png" width="200" alt="Opening the Passbook loader with Bhai" />
  <img src="docs/screenshots/library-light.png" width="520" alt="Library coffee light theme with Bhai" />
</p>
<p align="center">
  <img src="docs/screenshots/library-dark.png" width="700" alt="Library espresso dark theme with Bhai" />
</p>

## Design — Passbook Ledger + Bhai

Modern, minimalist, subtle Indian-passbook identity: warm paper surfaces, ink indigo accent, crisp 1px rules, tabular rupee figures, and one restrained verification seal. Self-hosted **Source Serif 4** display + **IBM Plex Sans** UI with per-script Indic fallbacks. Built from Codex research (`docs/Design-Research.md`, `docs/Mascot-Research.md`) and Stitch MCP concepts. Full tokens, mascot dictionary, themes and component anatomy: `DESIGN.md`.

**Bhai (भाई)** — an original animated mascot: a folded cloth ledger tab with an indigo body, cream page fold, single stitch, ink eyes and ruled mouth. Bhai lives in the companion rail, greeting/empty state, loader, pending rows and receipts, with **11 server/app-driven states**: idle, greeting, listening, thinking/working, speaking, encouraging, celebrating verified, neutral rejected, concerned/overload, sleepy/offline and waking. Interactive: hover/focus tilt, "Ask Bhai" goal-aware prompt panel (fills composer for review), reacts to mic recording, audio playback, pending API work, verified/rejected/downscale results and errors. Reduced-motion poses and `aria-hidden` decoration keep it accessible.

**Agentic layout:** on desktop ≥1200px a full-width canvas with soft gutter fades holds a left **Bhai companion rail**, a fluid open chat column (no boxed shell borders) and a right **focus rail** (today's goal, funded amount / no stake, next action, streak, verified notes). Medium screens fold to one companion rail; mobile stays a clean open chat column with a small Bhai. Header keeps wordmark, language, **Appearance**, Vault and Notes.

**Brand lockup:** `Pakkaकर` — half Latin, half Devanagari wordmark with a mini Bhai folded-tab mascot attached in the header and loader. Page title/manifest keep "PakkaKar".

**Modes & themes:** Appearance panel with mood **Passbook / Focus / Library** × brightness **System / Light / Dark** (6 contrast-checked palettes, applied before paint, persisted, no theme flash). Focus quiets secondary motion/tips; **Library is a warm coffee palette** — latte/cream light (`#F3E9DD` / `#FBF4EA`, coffee `#6F4E37`) and espresso/mocha dark (`#1B1410` / `#271C16`, caramel `#D9A066`).

**Opening the Passbook loader:** animated ledger + Bhai index tab, fold opening and ruled line sweep; bundled Hindi/English boot strings (`आपका पासबुक खुल रहा है…`), slow-connection message after ~8s (Render free cold start), sleepy Bhai + Retry on failure. No fake percentages. Mascot renamed **Bhai** in every UI string; `Pakkaकर` bilingual wordmark carries a mini Bhai beside it in header, loader and sender label.

**Interactivity & localization:** `ChatMessage.suggestions` renders quick-reply chips in the message language (tap to send) next to personalized replies; **no English flash** — assistant text/cards are generated or translated server-side into the selected language, UI chrome labels come from `POST /api/v1/translate/ui` (one 105B call + cache), and switching language translates history + labels under an overlay before swapping atomically. API error codes map to localized friendly errors with Retry — raw English errors never appear in Hindi UI.

Highlights: compact "Simulated vault" strip led by Unlocked, grouped chat with one honest pending row, single-surface receipt cards with expandable 5-layer checks, IST-grouped ledger drawer with receipt hashes, expandable verified notes, 44px controls, restored zoom, reduced-motion support.

## What works (implemented)

- **Real LLM chat (no seeded demos):** every onboarding turn is analyzed by Sarvam 105B. Gibberish/off-topic gets a clarifying reply and does **not** advance onboarding, create goals, or fake a diagnosis. Three meaningful turns produce a diagnosis card (`blank_page_freeze | overwhelm | distraction_loop | perfectionism`) + goal. Live errors surface explicitly — no silent mock fallback.
- **Simulated ₹200 vault:** fixed daily envelopes (₹20/day, 10 days), hash-chained ledger, 3:00 AM IST settlement cron, 2 consecutive-miss recalibration card.
- **Smart Downscale:** Prism-backed Genuine Overload vs Avoidance check; accepted mini-goal unlocks ₹10 and rolls ₹10 into a locked Buffer day envelope.
- **5-layer proof gate:** dHash duplicate rejection, Clef vision, Document AI OCR, 105B content-grounded follow-up (text or Saaras voice), Prism calibrated verdict (≥85 verified, 60–84 one live-photo retake, <60 rejected). Zero false unlocks enforced by deterministic code.
- **First-Step Agent:** PDF/photo/text -> 3 micro-steps + spoken brief (Bulbul v4 Flash, SHA-1 cached WAV).
- **Progress Vault:** verified proofs become searchable revision cards.
- **10 Indian languages + English:** language switcher, Mayura translation endpoint, Saaras STT, Bulbul TTS cache.
- **Full selected-language UI (no English flash):** every `ChatMessage` stores its `language`; LLM replies, diagnosis, follow-up questions and first-step plans are generated in the session's language/script; deterministic assistant text and card strings are translated server-side via Mayura before saving. Switching language (`POST /sessions/:id/language`) translates history + UI labels under a localizing overlay and swaps atomically; English appears only when `en-IN` is selected.
- **Mobile-first PWA UI:** Next.js 15 App Router, React 19, Tailwind v4, Passbook Ledger design system, single-surface receipt cards, IST-grouped ledger + searchable notes drawers, mic + camera/file upload, honest pending status row, PWA manifest.
- **Real-only flows:** demo presets were removed. Every session uses live Sarvam calls; `SARVAM_PROVIDER=mock` is an explicit offline test mode only. `apps/web/public/samples/sample-chapter.pdf` is a real PDF sample for First-Step uploads; 90-second walkthrough in `docs/Demo-Script.md`; deployment guide in `docs/Deployment.md`.

## Tech stack and layout

```
apps/api        NestJS 11 REST /api/v1, Prisma 6, PostgreSQL 18, Swagger /docs
apps/web        Next.js 15 + React 19 + Tailwind v4 PWA (port 3100)
docs/           Obsidian vault; start at docs/Home.md
tools/          local Postgres helper (port 5435), Prisma runner, smoke test
evals/          Eval Suites A/B/C + reports
```

Sarvam models (verified in `docs/Sarvam-API.md`): `sarvam-105b-conversations` (chat), `sarvam-prism` (Decisions text), `clef` (Decisions vision, inline base64 JPEG), `sarvam-vision-v1` via Document AI Parse (async job), `saaras:v4` (STT), `bulbul:v4-flash` (TTS), `mayura:v1` (translation).

See `docs/Architecture.md` for the component map, `docs/API.md` for the contract and envelope, `docs/Ledger.md` and `docs/Proof-Pipeline.md` for the rules, `docs/Sarvam-API.md` for verified Sarvam contracts, `docs/Design-Research.md` + `docs/Mascot-Research.md` + `DESIGN.md` for the UI/mascot system, `docs/Deployment.md` for Render/Vercel release steps, and `docs/Demo-Script.md` for the judge demo walkthrough.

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
| `SARVAM_PROVIDER` | `live` | `live` = real Sarvam calls, explicit errors, never silent mock fallback; `mock` = explicit offline test mode only |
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
node evals/e2e-edge.mjs           # 36 API edge E2E cases on mock :4010
node tools/e2e-db-clock.cjs       # 38 settlement/ledger checks; isolated disposable DB only (see docs/Testing.md)
node tools/e2e-live-languages.mjs # 44 live Hindi/English/Punjabi API checks (spends credits)
npm run e2e --workspace @pakkakar/web  # 10 Playwright browser specs (mock API :4010 + web :3100)
```

Current verification (2026-12-27, live Sarvam): API Jest **29/29**, web Vitest **14/14**, typecheck/lint/build pass, Impeccable detector exit 0, smoke 16/16, mock evals 31/31, **live evals 31/31 with 0 false unlocks**, **API edge E2E 36/36**, **DB-clock/settlement E2E 38/38**, **live HI/EN/PA E2E 44/44**, and **browser Playwright E2E 54/54 matrix rows** (mock 10 specs + capped live; screenshots/evidence in `apps/web/e2e/`). All ledger hash-chain/replay/invariant audits clean. Full details, fixes found and remaining manual gaps in `docs/Testing.md` and `docs/E2E-Test-Plan.md`.

## Team and docs

Three-agent build (lead `opencode`, Antigravity frontend + Stitch MCP design, Codex research/QA), documented in `docs/Team.md`, `AGENTS.md`, `GEMINI.md`. Docs vault map: `docs/Home.md`.

## Status and limits

See `docs/Roadmap.md` and `docs/Testing.md`. Remaining: real-photo live verified unlock (synthetic eval note scored clarify 84% — honest anti-cheat), real Android/iOS hardware camera/mic + installed PWA pass, Render cold-wake observation, demo video/submission forms. Current limits: anonymous sessions (no auth), per-session duplicate detection, one retake per envelope, buffer envelopes have no redemption path yet, local audio disk cache (ephemeral on Render free), live Sarvam calls consume the shared credit pool (no free demo presets anymore), mock test mode is deterministic test logic not AI judgement.

## Credits

Vault/ledger, chat-first core, proof pipeline, and frontend built for the Sarvam Year-End Hackathon 2026 (Dec 25–30). NestJS envelope/filter and local Postgres helper patterns adapted from the author's earlier `Chat-Image-Pipeline` project.
