# Testing and Verification

## Commands

```bash
# API typecheck / unit tests / build
npm run typecheck --workspace @pakkakar/api
npm test --workspace @pakkakar/api
npm run build --workspace @pakkakar/api

# Web typecheck / lint / tests / build
npm run typecheck --workspace @pakkakar/web
npm run lint --workspace @pakkakar/web
npm run test --workspace @pakkakar/web
npm run build --workspace @pakkakar/web

# End-to-end API smoke (API running on :4000, DB running)
npm run smoke

# Eval suites A (overload/avoidance), B (10 languages), C (anti-cheat)
node evals/run-evals.mjs          # current provider (mock without key)
node evals/run-evals.mjs --live   # requires live Sarvam provider

# Frontend detector
C:\Users\Hp\.config\opencode\skills\impeccable\scripts\bin\windows-x64\impeccable.exe detect apps\web --no-config --json
```

Local services: `npm run db:start` (Postgres 18 on 127.0.0.1:5435, db/user `pakkakar`), `npm run db:deploy`, API `http://localhost:4000` (health `/health`, Swagger `/docs`), web `http://localhost:3100`.

## Test map

| Area | Location | Evidence |
|---|---|---|
| Vault rules (budget split, escrow invariant, over-unlock/forfeit rejection, hash chain, verdict thresholds, retake finality, dHash distance) | `apps/api/src/vault/ledger.logic.spec.ts` | 10 assertions across ledger math and thresholds (Jest) |
| dHash pipeline (stable hash, JPEG re-encode closeness, distinct image rejection, non-image rejection, JPEG data URI) | `apps/api/src/proof/dhash.spec.ts` | Sharp-generated deterministic images |
| API E2E smoke | `tools/smoke-test.mjs` | 19 checks: health, onboarding, proof verify, duplicates, unfunded goal 409, retake verify/reject/cap, downscale rollover, demo presets, media, invalid languages, errors, hash chain |
| Eval Suite A — Overload vs Avoidance | `evals/run-evals.mjs` | Genuine overload triggers downscale card; avoidance does not |
| Eval Suite B — 10-language smoke | `evals/run-evals.mjs` | Mayura translate, Bulbul TTS, Saaras STT round-trip per language |
| Eval Suite C — Anti-cheat, zero false unlocks | `evals/run-evals.mjs` | 10–12 cases assert no unlock on reject/clarify/duplicate/error and invariant always holds |
| Evaluated report | `evals/reports/latest.json` | Machine-readable pass/fail per suite + provider |

## Baseline verification (lead)

- `2026-12-27` (mock Sarvam provider, local Postgres 18 :5435):
  - API: typecheck passed; Jest **3 suites / 20 tests passed** (`ledger.logic.spec.ts`, `dhash.spec.ts`, `sarvam.mock.spec.ts` including exam-tomorrow overload, unrelated-answer zero false unlock, short-answer borderline); Nest build passed.
  - Web: typecheck passed; ESLint passed; Vitest **7/7 passed**; production build passed (static `/`, `/manifest.webmanifest`, `/icon.svg`); Impeccable detector exit 0 (`[]`).
  - Smoke: `node tools/smoke-test.mjs` **19/19 passed** — health envelope, onboarding, goal + envelope, proof happy path + progress, downscale accept + rollover + buffer envelope, duplicate reject, fresh retake verify, duplicate retake reject, unfunded second goal (`envelope: null`, proof 409, vault unchanged), funded duplicate rejection, sequential envelope retake cap, split downscale, invalid language 400s, PNG first-step WAV, 4 demo presets, first-step WAV, speak/transcribe/translate, 404/400 envelopes, ledger chain + invariant.
  - Evals: `node evals/run-evals.mjs` **31/31 passed, 0 false unlocks** — Suite A 9/9 overload vs avoidance, Suite B 10/10 language smoke, Suite C 12/12 anti-cheat invariants. Report: `evals/reports/latest.json`. Mock limitations are labelled in the report (translation passthrough, fixture tone WAV, fixture transcript, heuristic Prism).
  - Review hardening (T04 independent Codex review, 14 findings; high/medium fixes applied): per-session advisory locks + conditional envelope claims (race test: 2 concurrent unlocks -> 1 succeeds, unlocked 20); settlement DB check: 3 skipped days materialized and forfeited (₹60 forfeited, ₹140 locked, 3 consecutive misses, 1 recalibrate card); two goals unlocked same day -> streak 1, unlocked 20; unfunded second goal -> `envelope: null`, proof 409; one retake per envelope claim via `retakeClaimedByProofId`; retake liveness Clef gate; live Prism receives retake Clef scores; non-retried Document AI job creation with 75 s poll deadline; translation/TTS truncation and same-language skip fixed; onboarding conditional updates; language validation; OCR gets normalized JPEGs; accepted downscale task used for Clef/Prism/follow-up. Remaining accepted limit: buffer envelope has no redemption path yet.
  - Frontend live E2E (Antigravity report, rechecked statically by lead): headless Edge verified 3-turn onboarding -> diagnosis, proof + follow-up -> +₹20, Vault/Progress drawers + search, all 4 demo presets, downscale accept -> reload persistence -> +₹10 + buffer, PDF first-step + WAV, voice speak/transcribe, `od-IN` persistence, 404 recovery, 0 console errors. After API hardening (T04): proof targets filtered to funded daily envelopes (`getFundedGoals` using 3 AM IST business date + amount > 0), unfunded second goal shows inline hint with zero 409 calls, generic downscale amounts typed as `number`, Vitest 9/9, Impeccable exit 0, live Edge re-check passed.
  - UI redesign (T05): Codex research `docs/Design-Research.md` (3 directions, Passbook Ledger chosen) + Antigravity Stitch MCP concepts (project `3791390151067423629`: Niyam Passbook, Kagaz Studio, Dastavez Modern, Vault Ledger & Goals) implemented in `apps/web` + `DESIGN.md`. Self-hosted Source Serif 4 + IBM Plex Sans; passbook ledger tokens; 760px desktop column; simulated vault strip led by Unlocked; 2x2 mobile / 4-col desktop demo showcase; grouped chat + honest pending row; receipt cards with expandable 5 checks; IST-grouped ledger + expandable notes. Lead re-verified: typecheck, ESLint, Vitest **9/9**, production build, Impeccable detector exit 0 (`[]`); Antigravity headless Edge E2E passed all flows at 390x844 and 1440x900 with 0 console/http errors and 0 overflow. Screenshots: `docs/screenshots/`.
  - Sample assets added: `apps/web/public/samples/sample-chapter.pdf` (1.5 KB synthetic chapter PDF) and `sample-notes.jpg` (synthetic notebook-style image). Live PDF First-Step verified with the sample: 4.4 s, Document AI Parse + 105B Hinglish steps + Bulbul 32.2 s WAV.
  - GitHub public repo: `https://github.com/yogimait/pakkakar` (commits pushed).

## Live Sarvam verification (targeted, 2026-12-27)

Lead ran a frugal 16-call live check against `http://localhost:4000` with `sarvamProvider: "live"` (API key added to `.env`), deliberately not running the full 31-case `--live` eval suite to conserve the ₹1000 credit pool. All 7 Sarvam products responded successfully:

| Product | Live call | Observed result |
|---|---|---|
| Sarvam 105B Conversations | 3-turn onboarding (diagnose + extract goal), follow-up question, first-step plan | Diagnosis `distraction_loop` conf 0.92; goal `Read the first chapter of your history book`; grounded follow-up `Which three points were extracted from the handwritten notes about the first chapter?`; Hinglish first-step script |
| Clef (Decisions vision) | Inline base64 JPEG proof | Inline `images` accepted; scene match 61%, authenticity 21% on a synthetic notebook image |
| Document AI Parse | Async job on the synthetic notebook JPEG | Extracted the handwritten notes text; follow-up question referenced the three extracted points |
| Sarvam Prism (Decisions text) | Proof verdict + overload check | Proof rejected at 14% (synthetic image low authenticity; zero unlock, balances unchanged 200/0/0); overload 0.976 -> genuine overload, downscale card 10/10 |
| Bulbul v4 Flash | First-step audio brief | 23.5 s Hindi/Hinglish WAV (1,034,630 bytes, RIFF) generated, cached, served at `/api/v1/media/audio/<hash>.wav` |
| Saaras v4 | Transcribed the generated WAV | Devanagari Hindi transcript matching the brief (`आज हम चैप्टर 1 शुरू कर रहे हैं...`) |
| Mayura | Translate 2 English strings to `hi-IN` | `पहला पेज खोलें।`, `आप बहुत अच्छा कर रहे हैं।` |

Demo preset `pdf_first_step` also worked under the live provider with zero external calls (seeded data + mock tone WAV).

One additional live call validated the real PDF First-Step path (`docs/Demo-Script.md` asset `sample-chapter.pdf`, 1.5 KB synthetic chapter PDF, session language `hi-IN`): total 4.4 s -> Document AI async Parse extracted the chapter -> 105B returned three Hinglish micro-steps (`Apna habit loop likho` 5 min, `Two-minute micro-start plan banao` 7 min, `Environment design set karo` 6 min) -> Bulbul v4 Flash returned a 32.2 s Hinglish brief WAV (1,420,064 bytes, RIFF 200 at `/api/v1/media/audio/4fbac67394ac77011606cf5db0c476992e4a2784.wav`). Cost: 1 Parse + 1 105B + 1 TTS.

Honest notes: the live verified-unlock path was not exercised because the test image was synthetic and Clef/Prism correctly flagged it (authenticity 21%, verdict rejected 14%). A real live camera/notebook photo is needed to observe a live +₹20 unlock; the scripted `valid_handwritten_unlock` preset demonstrates the verified card for free.

## Deployed verification (2026-12-27)

- Web: `https://pakkakar.vercel.app` -> HTTP 200, title `PakkaKar - Passbook Ledger Accountability`; client JS bundle references `https://pakkakar-api-w5sh.onrender.com`.
- API: `https://pakkakar-api-w5sh.onrender.com/health` -> `{status:true,data:{status:"ok",sarvamProvider:"live"}}`; `/docs` HTTP 200.
- CORS: preflight `OPTIONS /api/v1/sessions` with `Origin: https://pakkakar.vercel.app` -> HTTP 204, `Access-Control-Allow-Origin: https://pakkakar.vercel.app`.
- DB + presets on Render Postgres: `POST /api/v1/demo/presets/valid_handwritten_unlock` -> HTTP 201, envelope ok, 4 messages, session locked ₹180 / unlocked ₹20; `GET /sessions/:id/vault` -> 2 ledger entries, envelope `unlocked` persisted. Zero Sarvam credits spent.
- Deploy notes: Render Blueprint `exs-dco3hq7lk1mc73dm8bvg` created free Postgres 18 + web service `pakkakar-api-w5sh`; initial blueprint deploy started before the secret env was applied and reported `mock`; manual `trigger_deploy` picked up `SARVAM_API_KEY` and flipped health to `live`. Vercel project `pakkakar` root `apps/web`, Node 22.x, SSO deployment protection disabled so judges can open the URL.

## Not yet verified

- Live verified unlock using a real handwritten/live camera photo; full live Eval Suites B (10 languages) and C (anti-cheat) — skipped to conserve credits; run `node evals/run-evals.mjs --live` only when desired.
- Deployed environment (Render/Vercel/Supabase) and HTTPS mobile camera/mic permissions.
- Full real-browser mobile device checks.

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]]
