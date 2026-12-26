# Roadmap (planned work lives here)

## Phase 0 — Foundation
- [ ] Monorepo scaffold (NestJS API + Next.js web), shared contract docs, local Postgres helper
- [ ] Project `AGENTS.md`, `GEMINI.md`, docs vault, DevVault hub note, GitHub public repo
- [ ] Codex config fix (model, trust) and role templates
- [ ] Sarvam API contract research (`docs/Sarvam-API.md`) by Codex
- [ ] Backend skeleton: envelope, health, Prisma schema, SarvamModule mock/live seams
- [ ] Frontend foundation: design tokens, app shell, typed API client, mock-backed chat UI

## Phase 1 — Core vertical slices
- [ ] Conversational goal setup + 3–4 turn diagnosis + `diagnosis` card
- [ ] Simulated ₹200 vault, daily envelopes, hash-chained ledger, pure ledger tests
- [ ] Proof pipeline: dHash duplicate reject, Cleo/Clef, Document AI, follow-up, Prism gate
- [ ] Verification card UI, vault bar unlock animation
- [ ] End-to-end flow: goal → valid proof → Prism ≥ 85 → +₹20 unlock

## Phase 2 — X-factors, voice, languages
- [ ] First-Step Agent: PDF → micro-steps + cached Bulbul audio brief
- [ ] Smart Downscale: Prism overload vs avoidance, accept mini-goal, ₹10 unlock + ₹10 rollover
- [ ] Borderline retry cap (1 per goal per day), 2-day miss recalibration
- [ ] Progress Vault + searchable journal
- [ ] Saaras STT, Bulbul TTS cache, Mayura translation across 10 Indian languages
- [ ] Eval Suites A (Overload vs Avoidance), B (10-language smoke), C (anti-cheat)

## Phase 3 — Judge demo and hardening
- [ ] 60-second zero-login demo bar with 4 bundled scenarios and sample assets
- [ ] Cold-start step progress UI
- [ ] Mobile/PWA camera + mic over HTTPS
- [ ] Impeccable detector clean, smoke harness pass
- [ ] Deploy: API + Postgres + web, live URL
- [ ] README, Swagger, evals JSON report

## Phase 4 — Submission package
- [ ] Demo script/video, final README, leaderboard/submission artifacts

## Blockers
- `SARVAM_API_KEY` needed in `.env` for live Sarvam smoke and evals (mock works without it).
- Deployment accounts/tokens for Render/Vercel/Supabase/Neon to be confirmed.
