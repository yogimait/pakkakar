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
| API E2E smoke | `tools/smoke-test.mjs` | Health, onboarding, proof verify, duplicates, retake, downscale rollover, demo presets, media, errors, hash chain |
| Eval Suite A — Overload vs Avoidance | `evals/run-evals.mjs` | Genuine overload triggers downscale card; avoidance does not |
| Eval Suite B — 10-language smoke | `evals/run-evals.mjs` | Mayura translate, Bulbul TTS, Saaras STT round-trip per language |
| Eval Suite C — Anti-cheat, zero false unlocks | `evals/run-evals.mjs` | 10–12 cases assert no unlock on reject/clarify/duplicate/error and invariant always holds |
| Evaluated report | `evals/reports/latest.json` | Machine-readable pass/fail per suite + provider |

## Baseline verification (lead)

- `2026-12-27`: API typecheck passed; `npm test --workspace @pakkakar/api` = 2 suites / 14 tests passed; API build passed; live local API on :4000 (mock Sarvam provider, Postgres 18 :5435) verified by lead smoke script: 32 checks passed covering health envelope, session deposit ₹200, 3-turn diagnosis + goal, proof follow-up verified +₹20, ledger/invariant, duplicate threshold logic, Smart Downscale (₹10 unlock + ₹10 rollover + buffer envelope + ledger types deposit,downscale_unlock,rollover), 4 demo presets, first-step audio WAV served, mock transcribe/speak cache hit/translate, error envelope 404 `SESSION_NOT_FOUND`.
- Web T02 report: typecheck, ESLint, Vitest 7/7, production build, dev server HTTP 200, Impeccable detector exit 0 (no findings). Integration verification in progress (T03).
- Codex smoke + eval results: see `evals/reports/latest.json` and [[Roadmap]].

## Not yet verified

- Any live Sarvam call (no `SARVAM_API_KEY` yet): 105B JSON flows, Clef inline JPEG, Prism calibration, Document AI async parse latency, Saaras/Bulbul/Mayura round-trip.
- Deployed environment (Render/Vercel/Supabase) and HTTPS mobile camera/mic permissions.
- Full real-browser mobile device checks.

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]]
