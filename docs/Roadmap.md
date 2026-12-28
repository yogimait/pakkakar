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

## Phase 3 — Hardening, real-only flows, localization, live evals
- [x] Demo presets/seeded demo UI removed per user request; every flow is real (`SARVAM_PROVIDER=live` default, explicit `mock` only for automated tests, no silent fallback)
- [x] Real LLM-driven chat onboarding + post-onboarding intent routing; gibberish/off-topic gets clarifying reply, does not advance onboarding or fake diagnosis/goal
- [x] Full selected-language replies/cards/prompts (LLM in-language + Mayura for deterministic strings), `Message.language`, `POST /sessions/:id/language`, no-flash frontend localization with splash/overlay + localized UI chrome labels
- [x] Cold-start progress UI, mobile camera/mic components, Impeccable detector clean, Swagger, evals JSON report
- [x] Live Sarvam verification: all 7 products + live PDF First-Step; **live evals 31/31 passed, 0 false unlocks** (Suite A 9/9, B 10/10 languages, C 12/12 invariants) — see [[Testing]]
- [x] Sample asset `apps/web/public/samples/sample-chapter.pdf` only; [[Deployment]] guide; [[Demo-Script]] rewritten for real flows; [[Design-Research]] + Passbook Ledger UI in `apps/web` + `DESIGN.md` + `docs/screenshots/`
- [x] Personality release (T08): Bhai mascot (11 animated/interactive states, "Ask Bhai" panel, favicon), Opening the Passbook loader with slow/retry states, fluid 3-column desktop + soft-fade chat + focus rail, 6 themes (Passbook/Focus/Library × System/Light/Dark, pre-paint no flash), quick-reply `suggestions` chips, localized error mapping + retry; phone "unreadable response" bug fixed via tolerant JSON parser + plain-text LLM fallback
- [x] Comprehensive E2E testing (T10/T11, 2026-12-27): `docs/E2E-Test-Plan.md` 99-row matrix + API edge mock 36/36, DB-clock/settlement 38/38 on disposable Postgres, live HI/EN/PA 44/44, browser Playwright 54/54 (mock + capped live), ledger invariants and hash-chain audit clean; found/fixed 413 envelope, multilingual script/Latin leaks + label repair, MIME/PDF validation, UI localStorage fallback + dialog focus trap — see [[Testing]]
- [x] Multi-workspace accountability upgrade (branch `feat/multi-workspace`, friend's v2.1 blueprint adapted cautiously on current stack): Notes-style isolated goal workspaces + ownerId/Global Wallet, Practicality Gate (Prism score <50 reject/counter-proposal; >=50 plan + checklist), live 3:00 AM IST countdown, strict proof pipeline (dHash + Stage 1 Clef/DocAI <0.45 instant reject, one specific follow-up, >=80 verified / <80 held + retake slot), canonical-title language sync fixing English-view Hindi leftovers and mixed gym/books context, chat goal-change updates active goal, real-only (no demo presets), fixed ₹200/10d/₹20 per workspace. Verified: API Jest 31/31, smoke 16/16, mock evals 31/31, edge E2E 40/40, DB-clock 38/38, Playwright 12 specs/56 rows, live local Hindi onboarding + HI↔EN switch clean — see [[Testing]]
- [x] UI redesign v1–v4 (friend branch `ui-branch-`, 2026-12-28): Quiet Luxury passbook polish, Mission Control bento board + docked Bhai co-pilot, minimal + alive interactive Bhai, mobile responsive 390px overhaul; merged with multi-workspace into `main`, Playwright 12/12 tests / 56 rows, Impeccable exit 0; fixed pre-existing drawer focus-restore race (stable `onClose` ref in all 4 drawers) — see [[Testing]] and `docs/vidhit-changes/`
- [x] Merge/deploy multi-workspace + UI redesign v1–v4 into `main` (commit `95345e9`, 2026-12-28; Render `dep-dcoljfm8bjmc739694v0` + Vercel live, migration applied, health/workspaces/CORS/bundle checks passed — see [[Deployment]] and [[Testing]])
- [x] Persona loop & chat-flow hardening (branch `feat/persona-loop-hardening`, merged to `main` `53c63bf`, deployed 2026-12-28 Render `dep-dcp8rprrjlhs7388qlrg` + Vercel): deterministic safety guard (crisis helplines/jailbreak/NSFW/abuse/illegal), duplicate onboarding + atomic turn-3 race fix, genuinely smaller counter-proposals, goal-change plan/checklist consistency + settled/in-progress guards, canonical English plan title + proofRule validation, avoidance tiny-step coaching, localized UI downscale re-offer bug fix. Verified API Jest 38/38, smoke 16/16, evals 31/31, edge 41/41, persona loop 20/20, DB-clock 38/38, web 19 tests / 63 rows + Impeccable 0; curated live Sarvam safety/Hindi/EN/Punjabi + real-photo proof (held honestly) — see [[Persona-Testing]] and [[Deployment]]
- [x] Explicit timeline/minutes + dynamic duration fix (branch `fix/ask-timeline-dynamic-duration`, 2026-12-29): never assume 10 days/30 minutes; ask missing timeline/minutes and keep onboarding open; parse explicit durations 1–90 days (Unicode boundaries), dynamic N-day plans/checklists/envelopes with ₹200 split exactly (stored remainder on final day, new `planRemainderInr` migration), timeline-only goal change updates duration, dynamic UI copy/progress bar. Verified API Jest 46/46, smoke 16/16, evals 31/31, edge 42/42, persona 22/22, DB-clock 38/38, Playwright 20 tests / 64 rows, Impeccable 0; live screenshot flow asks missing minutes then accepts 60-day plan at 68% — see [[Testing]] and [[Persona-Testing]]
- [ ] Observe a live verified unlock with a real freshly photographed handwritten/desk photo on the deployed site; also real Android/iOS hardware pass + Render cold-wake check (local real Wikimedia planner proof passed Clef/OCR/follow-up but Prism held at 38%/54%)
- [x] Deploy: Render API + Postgres (`https://pakkakar-api-w5sh.onrender.com`), Vercel web (`https://pakkakar.vercel.app`); post-redeploy check tracked in [[Deployment]]

## Phase 4 — Submission package (user + lead)
- [ ] Demo video, final README with live URL + eval numbers, product feedback form, leaderboard updates (`Shipped`), Discord final form
- [ ] Confirm project name (currently PakkaKar / repo `pakkakar`)

## Blockers
- `SARVAM_API_KEY` expected in `D:\Projects\No-Procastinate\.env` (line `SARVAM_API_KEY="..."`). Without it API stays on deterministic mock provider.
- Render/Vercel/Supabase deployment accounts/tokens to be confirmed.

## Known limits (see Architecture)
- Anonymous sessions, per-session duplicate detection, retry cap per proof submission, local disk audio cache.
