# Roadmap (planned work lives here)

## Phase 0 — Foundation (done)
- [x] Monorepo scaffold (NestJS API + Next.js web), shared contract docs, local Postgres helper on :5435
- [x] Project `AGENTS.md`, `GEMINI.md`, docs vault, DevVault hub note, GitHub public repo (`yogimait/pakkakar`)
- [x] Codex config fix (`gpt-6.2-sol` medium, project trust, relaunched with `--no-daemon`); Antigravity model kept (Gemini Hydrogen XHigh)
- [x] Sarvam API contract research (`docs/Sarvam-API.md`) by Codex
- [x] Backend skeleton: envelope, health, Swagger, Prisma schema + migration, SarvamService mock/live seam
- [x] Frontend foundation: design tokens (`DESIGN.md`), app shell, typed API client, chat UI, Impeccable clean

## Phase 1 — Core vertical slices (done)
- [x] Conversational 3-turn goal setup + diagnosis + `diagnosis` card
- [x] Simulated ₹200 vault, daily envelopes, hash-chained ledger, pure ledger tests
- [x] Proof pipeline: dHash duplicate reject, Clef, Document AI, follow-up, Prism gate
- [x] Verification card UI, vault bar unlock animation
- [x] End-to-end flow: goal -> valid proof -> Prism >= 85 -> +₹20 unlock

## Phase 2 — X-factors, voice, languages (done in code + mock evals; live verification pending key)
- [x] First-Step Agent: PDF/photo/text -> micro-steps + cached Bulbul audio brief (live path implemented, mock tone verified)
- [x] Smart Downscale: Prism overload vs avoidance, accept mini-goal, ₹10 unlock + ₹10 rollover to buffer envelope
- [x] Borderline retry cap (1 per proof submission), 2-day miss recalibration card + endpoint
- [x] Progress Vault + searchable journal
- [x] Saaras STT, Bulbul TTS SHA-1 cache, Mayura translation across 10 Indian languages (od-IN)
- [x] Eval Suites A/B/C runner + mock report (31/31, 0 false unlocks)

## Phase 3 — Judge demo and hardening (remaining: deploy, real mobile check)
- [x] 60-second zero-login demo bar with 4 bundled presets (seeded, no live AI calls)
- [x] Cold-start step progress UI
- [x] Mobile camera/mic components (MediaRecorder + capture modal); HTTPS real-device check pending deploy
- [x] Impeccable detector clean, smoke 19/19, evals 31/31 (mock), README, Swagger, evals JSON report
- [x] Restart API with `SARVAM_API_KEY`; targeted live check verified all 7 Sarvam products (105B, Clef inline JPEG, Document AI Parse, Prism verdict + overload, Bulbul TTS 23.5 s WAV, Saaras STT round-trip, Mayura translate) and live PDF First-Step (4.4 s, 32.2 s WAV) — see [[Testing]]
- [x] Sample assets `apps/web/public/samples/sample-chapter.pdf` + `sample-notes.jpg`; [[Deployment]] guide; [[Demo-Script]] + submission checklist
- [x] UI/UX redesign: Codex `docs/Design-Research.md` + Antigravity Stitch concepts + Passbook Ledger implementation in `apps/web` + `DESIGN.md` + `docs/screenshots/` (Impeccable exit 0, Vitest 9/9, Edge E2E pass)
- [ ] Observe a live verified unlock with a real handwritten/live camera photo on the deployed site (or local); run full `evals --live` only if credits allow (₹1000 pool, use sparingly; demo presets are free)
- [x] Deploy: Render API + Postgres (`https://pakkakar-api-w5sh.onrender.com`, provider live), Vercel web (`https://pakkakar.vercel.app`), `WEB_ORIGIN`/`NEXT_PUBLIC_API_URL` set, CORS + demo preset + DB persistence verified on deployed URLs

## Phase 4 — Submission package (user + lead)
- [ ] Demo video, final README with live URL + eval numbers, product feedback form, leaderboard updates (`Shipped`), Discord final form
- [ ] Confirm project name (currently PakkaKar / repo `pakkakar`)

## Blockers
- `SARVAM_API_KEY` expected in `D:\Projects\No-Procastinate\.env` (line `SARVAM_API_KEY="..."`). Without it API stays on deterministic mock provider.
- Render/Vercel/Supabase deployment accounts/tokens to be confirmed.

## Known limits (see Architecture)
- Anonymous sessions, per-session duplicate detection, retry cap per proof submission, local disk audio cache.
