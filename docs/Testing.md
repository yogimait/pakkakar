# Testing and Verification

## Commands

```bash
# API unit tests / typecheck / build
npm run typecheck --workspace @pakkakar/api
npm test --workspace @pakkakar/api
npm run build --workspace @pakkakar/api

# Web typecheck / lint / tests / build
npm run typecheck --workspace @pakkakar/web
npm run lint --workspace @pakkakar/web
npm run test --workspace @pakkakar/web
npm run build --workspace @pakkakar/web

# Local API: live mode (default) on :4000
node apps/api/dist/main.js
# Explicit mock test mode on :4010 (never used automatically; tests only)
# PowerShell: $env:SARVAM_PROVIDER='mock'; $env:PORT='4010'; node apps/api/dist/main.js

# API E2E smoke (harness defaults to mock :4010 to avoid spending credits)
$env:BASE_URL='http://localhost:4010'; node tools/smoke-test.mjs

# Eval suites (31 cases: A overload/avoidance, B 10 languages, C anti-cheat)
$env:BASE_URL='http://localhost:4010'; node evals/run-evals.mjs          # mock mode
$env:BASE_URL='http://localhost:4000'; node evals/run-evals.mjs --live   # real Sarvam, spends credits

# Frontend detector (from repo root)
C:\Users\Hp\.config\opencode\skills\impeccable\scripts\bin\windows-x64\impeccable.exe detect apps\web --no-config --json
```

Health: live API returns `sarvamProvider: "live"`, mock test API returns `sarvamProvider: "mock"`. `SARVAM_PROVIDER=live` never falls back to mock; live failures return explicit 503 `SARVAM_UNAVAILABLE` messages (402/403/429 mapped). `evals/run-evals.mjs --live` refuses to run against a mock provider; running live without `--live` is also refused.

## Test map

| Area | Location | What it proves |
|---|---|---|
| Vault rules | `apps/api/src/vault/ledger.logic.spec.ts` | Budget split, escrow invariant, over-unlock/forfeit rejection, hash chain, verdict thresholds, retake finality, dHash distance |
| dHash pipeline | `apps/api/src/proof/dhash.spec.ts` | Stable hash, JPEG re-encode closeness, distinct image rejection, JPEG data URI, non-image rejection |
| Mock chat guards | `apps/api/src/sarvam/sarvam.mock.spec.ts` | Gibberish is not meaningful in onboarding, 3 meaningful turns diagnose, post-onboarding intent routing (gibberish/excuse/stuck), overload heuristics, Prism heuristic zero false unlock on unrelated answer, short answer borderline |
| API E2E smoke | `tools/smoke-test.mjs` | **16 checks**: health/envelope, onboarding + gibberish guard + intent routing, goal + envelope, proof happy path + progress, downscale accept + rollover, duplicate reject, retake verify/reject/cap, unfunded goal 409, language persistence endpoint, invalid language 400s, first-step WAV, voice, ledger chain/invariant |
| Eval Suite A | `evals/run-evals.mjs` | 9 overload vs avoidance cases: genuine overload produces `downscale`, avoidance does not |
| Eval Suite B | `evals/run-evals.mjs` | 10 Indian languages (`hi-IN, mr-IN, ta-IN, te-IN, bn-IN, gu-IN, kn-IN, ml-IN, pa-IN, od-IN`): Mayura translate + Bulbul TTS + Saaras STT round-trip |
| Eval Suite C | `evals/run-evals.mjs` | 12 anti-cheat cases: zero false unlocks, duplicate/replay guards, retake cap, unreadable image, unrelated answer, study-note proof verdict + invariants |
| Live report | `evals/reports/latest.json` | Machine-readable per-case results for the live run (provider `live`, 31/31, 0 false unlocks) |

## Verification log (2026-12-27)

**Unit/static**
- API Jest: 3 suites, **23/23 tests passed**; API typecheck + Nest build passed.
- Web: typecheck passed, ESLint passed, Vitest **11/11**, production build passed, Impeccable detector exit 0 (`[]`).

**Mock test mode (explicit, port 4010)**
- Smoke **16/16 passed** (includes gibberish-onboarding guard, language endpoint, intent routing).
- Mock evals **31/31 passed, 0 false unlocks** (demo preset checks/cases removed; Suite C replaced with real rejected-proof replay case).

**Live Sarvam evals (`BASE_URL=http://localhost:4000 node evals/run-evals.mjs --live`)**
- **31/31 passed, 0 failed, 0 false unlocks** (report `evals/reports/latest.json`, provider `live`).
- Suite A: **9/9** overload vs avoidance cases correct with real 105B intent + Prism (`Exam tomorrow`, Hinglish exam pressure, fever, travel, family emergency -> downscale; bored, postponing, reels, reluctant -> no downscale).
- Suite B: **10/10** languages passed real Mayura translate + Bulbul v4 Flash TTS (WAV duration checked) + Saaras v4 STT round-trip.
- Suite C: **12/12** anti-cheat invariants passed. Honest outcomes on a synthetic illustrated study-notes image: follow-up question grounded in real OCR (`Which gas is released as a by-product during photosynthesis?`); first verdict `clarify` 84% (no unlock); fresh retake rejected 14% / 18%; duplicate retake deterministic reject; unrelated answer rejected 19%; duplicate image rejected confidence 0 dHash failed; empty/whitespace/early-retake/replay all 400/409; unreadable image 400; balances invariant always held. No live verified unlock occurred on the synthetic image because Clef rated its authenticity low — that is the anti-cheat working, not a product failure.

**Live backend localization/intent check (lead)**
- `POST /sessions { preferredLanguage: 'hi-IN' }`; gibberish `asdkjh qweqwe zxcv` -> Hindi clarifying reply (68 Devanagari chars, 0 Latin words), no card, onboarding turn not consumed; 3 meaningful Hindi turns -> Devanagari replies each turn, diagnosis card in Hindi (`blank_page_freeze`), goal title in Hindi (`आज 10 पन्ने पढ़ना`), envelope ₹20; post-onboarding gibberish -> Hindi clarifying reply; `POST /sessions/:id/recalibrate keep_going` -> deterministic message translated by Mayura into Hindi; `POST /sessions/:id/language` -> 201 + updated session; invalid language -> 400 `VALIDATION_FAILED`.
- `SARVAM_API_KEY` live key; no mock fallback triggered. Live PDF First-Step verified earlier: 4.4 s, Document AI Parse + 105B Hinglish steps + Bulbul 32.2 s WAV.

**Frontend (Antigravity report, rechecked statically by lead)**
- Demo UI removed completely (Try Live Demo bar, presets, handlers, API functions, demo-bar screenshot, sample-notes.jpg removed; sample-chapter.pdf kept). No "demo/preset/Try Live Demo" references in `apps/web/src` or `apps/api/src`.
- New `lib/i18n.ts` UI label dictionary with per-language localStorage cache + retry, splash gate until labels ready, atomic language-switch overlay that translates history (source = each message's `language`) + UI labels before swapping; messages already localized server-side render directly — no post-render English-first swap.
- **UI label localization fix:** per-label Mayura requests hit **429 rate limits** (and 503s) when loading ~80 labels. Added `POST /api/v1/translate/ui`: one structured 105B JSON call translates all labels per language, cached in memory + frontend localStorage. Live verified local: 11 labels hi-IN in 483 ms first call, 6 ms cached; deployed: 6 labels 1.6 s cold, 0.3 s cached, proper Hindi. `test`-mode passthrough. `SarvamService.translate` also caches per source/target/text.
- Real Hindi screenshots captured from a live local hi-IN session (`cmy5gyruk0000tx9od5yc0tx3`): fully Hindi UI labels (`वॉल्ट`, `नोट्स`, `अनलॉक किया गया`, `सिमुलेटेड वॉल्ट`...), Hindi diagnosis card, gibberish user message + Hindi clarifying reply; saved to `docs/screenshots/{mobile-chat,desktop-chat,vault-drawer}.png` (no demo bar, no mock verification text).
- Mock E2E (headless Edge against :4010): all flows pass (3-turn onboarding -> diagnosis, proof + follow-up -> verification, downscale accept, drawers/search, voice, PDF first-step, unfunded hint), 0 console/HTTP errors.
- Live E2E (headless Edge against :4000, minimal calls): boot + no-flash 3-turn Hindi onboarding + diagnosis, gibberish handling, Hindi->English atomic switch; 0 console/JS errors; one transient `/translate` 503 on boot recovered by client retry. Screenshots updated in `docs/screenshots/` (mobile-chat, desktop-chat, vault-drawer, progress-drawer; no demo bar).

**Deployment (commit `f99b766`, deploy `dep-dcobei7b9u1s73edbn30` on Render)**
- Render push auto-deploy did not fire; manual deploy API call was required. After deploy: `/health` -> `sarvamProvider: "live"`; `GET /api/v1/demo/presets` -> 404 `NOT_FOUND`; `POST /sessions {hi-IN}` + gibberish -> HTTP 201 reply in Hindi (72 Devanagari chars, 0 Latin words), `language: hi-IN`, no card; `POST /sessions/:id/language {en-IN}` -> 201 `en-IN`.
- Vercel production: built bundle contains localization signals and Render API URL; no "Try Live Demo"/demo-bar text; page HTTP 200.
- See [[Deployment]] for ops details.

## Not yet verified

- Live verified unlock with a real freshly photographed handwritten/desk photo (synthetic eval image was correctly not verified); depends on Clef authenticity + Prism calibration on a real photo.
- Real mobile device camera/mic over HTTPS (desktop headless Edge flows verified; components unchanged).
- Buffer envelope redemption (no UI/API path yet).

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]], [[Deployment]]
