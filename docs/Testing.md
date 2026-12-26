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
  - GitHub public repo: `https://github.com/yogimait/pakkakar` (initial commits pushed).

## Not yet verified

- Any live Sarvam call (no `SARVAM_API_KEY` yet): 105B JSON flows, Clef inline JPEG, Prism calibration, Document AI async parse latency, Saaras/Bulbul/Mayura round-trip.
- Deployed environment (Render/Vercel/Supabase) and HTTPS mobile camera/mic permissions.
- Full real-browser mobile device checks.

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]]
