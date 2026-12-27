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
| 105B JSON robustness | `apps/api/src/sarvam/json.spec.ts` | First valid object from model output; ignores trailing prose (the phone `unreadable response` production bug), two objects, code fences, braces inside strings; rejects invalid output |
| API E2E smoke | `tools/smoke-test.mjs` | **16 checks**: health/envelope, onboarding + gibberish guard + intent routing, goal + envelope, proof happy path + progress, downscale accept + rollover, duplicate reject, retake verify/reject/cap, unfunded goal 409, language persistence endpoint, invalid language 400s, first-step WAV, voice, ledger chain/invariant |
| Eval Suite A | `evals/run-evals.mjs` | 9 overload vs avoidance cases: genuine overload produces `downscale`, avoidance does not |
| Eval Suite B | `evals/run-evals.mjs` | 10 Indian languages (`hi-IN, mr-IN, ta-IN, te-IN, bn-IN, gu-IN, kn-IN, ml-IN, pa-IN, od-IN`): Mayura translate + Bulbul TTS + Saaras STT round-trip |
| Eval Suite C | `evals/run-evals.mjs` | 12 anti-cheat cases: zero false unlocks, duplicate/replay guards, retake cap, unreadable image, unrelated answer, study-note proof verdict + invariants |
| Live report | `evals/reports/latest.json` | Machine-readable per-case results for the live run (provider `live`, 31/31, 0 false unlocks) |

## Verification log (2026-12-27)

**Unit/static**
- API Jest: 4 suites, **28/28 tests passed** (ledger logic, dHash, mock chat guards, 105B JSON robustness); API typecheck + Nest build passed.
- Web: typecheck passed, ESLint passed, Vitest **14/14**, production build passed, Impeccable detector exit 0 (`[]`).

**Personality release — Bhai mascot, themes, loader, suggestions (T08, later 2026-12-27)**
- Bhai (भाई) animated original SVG mascot with 11 states (idle, greeting, listening, thinking, speaking, encouraging, verified, rejected, overload, sleepy, waking) driven by real mic/pending/audio/proof/downscale/error state; interactive hover/focus tilt + "Ask Bhai" goal-aware prompt panel that fills the composer; favicon updated; reduced-motion static poses; `aria-hidden` decorative.
- "Opening the Passbook" splash: ledger + Bhai tab, fold opening + ruled line sweep; bundled hi-IN/en-IN boot strings; slow-connection copy after 8 s for Render cold start; sleepy Bhai + Retry on failure.
- Fluid desktop layout: left Bhai companion rail + right focus/context rail (today's goal, funded amount / no stake, next action, streak, verified notes) around an open chat column with soft gutter fades (no boxed shell borders); tablet folds to companion rail; mobile clean chat column with small Bhai.
- 6 themes: Passbook / Focus / Library × System / Light / Dark with pre-paint init script, persisted, no theme flash; dark mode tokens verified; Focus quiets secondary motion/tips.
- `ChatMessage.suggestions` quick-reply chips rendered under assistant messages (tap sends in-message language); `localizeAppError` maps API error codes to localized friendly errors with Retry (no raw English errors in Hindi UI).
- Checks: web typecheck, ESLint, Vitest **14/14**, next build, Impeccable exit 0 (`[]`); mock Edge E2E passed (loader 8 s slow copy + sleepy retry, all 6 themes pre-paint, rails, suggestion chips, drawers, proof, PDF, voice); live hi-IN check on existing session passed: `/translate/ui` clean, Hindi reply + suggestions `["शुरू कर दिया","मदद चाहिए"]`, 0 English flash, forced 503 `SARVAM_UNAVAILABLE` showed localized Hindi alert.
- Screenshots: `docs/screenshots/{desktop-light,desktop-dark,mobile-chat,mobile-dark,library-light,library-dark,loader}.png` (+ vault/progress drawers).

**Rename / bilingual wordmark / coffee Library theme (T09, later 2026-12-27)**
- Mascot renamed user-facing **Bahi → Bhai (बही → भाई)** across i18n/UI strings/aria/labels; loader Hindi line now `आपका पासबुक खुल रहा है…`; internal code identifiers (`Bahi.tsx`, `bahi*` keys) unchanged; no `Bahi`/`बही` visible in UI.
- New `BrandWordmark`: **`Pakkaकर`** (Latin + Devanagari) with mini Bhai folded-tab SVG beside it in header, loader and chat sender label; page title/manifest keep `PakkaKar`; header fits 390px.
- Library theme replaced with **coffee palette**: light latte `#F3E9DD`/`#FBF4EA`/ink `#2B1E17`/coffee `#6F4E37`; dark espresso `#1B1410`/`#271C16`/crema `#F5E9DC`/caramel `#D9A066`; verified/rejected/clarify colors contrast-checked. Passbook/Focus unchanged. Fixed stale theme-closure bug in PakkaKarApp.
- Checks: web typecheck, ESLint, Vitest **14/14**, next build, Impeccable exit 0 (`[]`), mock E2E pass, live :4000 capture verification 0 console/HTTP/exception errors; screenshots saved (`library-light.png`, `library-dark.png`, updated `desktop-light.png`, `mobile-chat.png`, `loader.png`).

**Mock test mode (explicit, port 4010)**
- Smoke **16/16 passed** (includes gibberish-onboarding guard, language endpoint, intent routing).
- Mock evals **31/31 passed, 0 false unlocks** (demo preset checks/cases removed; Suite C replaced with real rejected-proof replay case).

**Live Sarvam evals (`BASE_URL=http://localhost:4000 node evals/run-evals.mjs --live`)**
- **31/31 passed, 0 failed, 0 false unlocks** (report `evals/reports/latest.json`, provider `live`).
- Suite A: **9/9** overload vs avoidance cases correct with real 105B intent + Prism (`Exam tomorrow`, Hinglish exam pressure, fever, travel, family emergency -> downscale; bored, postponing, reels, reluctant -> no downscale).
- Suite B: **10/10** languages passed real Mayura translate + Bulbul v4 Flash TTS (WAV duration checked) + Saaras v4 STT round-trip.
- Suite C: **12/12** anti-cheat invariants passed. Honest outcomes on a synthetic illustrated study-notes image: follow-up question grounded in real OCR (`Which gas is released as a by-product during photosynthesis?`); first verdict `clarify` 84% (no unlock); fresh retake rejected 14% / 18%; duplicate retake deterministic reject; unrelated answer rejected 19%; duplicate image rejected confidence 0 dHash failed; empty/whitespace/early-retake/replay all 400/409; unreadable image 400; balances invariant always held. No live verified unlock occurred on the synthetic image because Clef rated its authenticity low — that is the anti-cheat working, not a product failure.

**Phone production bug fix + personality backend (2026-12-27 later)**
- Root cause of phone error `The AI returned an unreadable response. Please try again.` (Render logs): 105B emitted extra non-whitespace text after the JSON object (`SyntaxError: Unexpected non-whitespace character after JSON at position 345`). Fixed: `parseJsonObject` now scans for the first valid balanced object (tolerant of trailing prose/second object/code fences, 5 unit tests); `chatJson` retries parse once; `analyzeOnboarding`/`analyzeMessage` fall back to a real plain-text 105B reply (localized clarifying/general response, no fake diagnosis/state) instead of surfacing an error. Backend keeps max_tokens 850–900.
- Personalization/interactivity: `ChatMessage.suggestions: string[]` (0–3 quick-reply chips in message language from LLM, persisted in `Message.suggestionsJson`); `analyzeMessage` now gets authoritative active goal, procrastination pattern, streak and vault balances and is instructed to answer "my goals/progress" from context, never ask "which goal?" when a goal exists. Live tested: hi-IN "मेरे लक्ष्य क्या हैं..." -> hi-IN reply + Hindi suggestions `["मेरा लक्ष्य है","मैं फंसा हूँ"]`.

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
- Personality release `1f09c98` deployed (Render `dep-dcocn6qvcj2c7383kfo0` + Vercel): health live, demo endpoint 404, deployed hi-IN gibberish reply with Hindi `suggestions: ["पढ़ाई शुरू करनी है","काम का लक्ष्य बताएं"]` (0 Latin words), Vercel bundle markers for Opening the Passbook loader, Bhai, suggestions and Appearance/themes all present.
- See [[Deployment]] for ops details.

## Not yet verified

- Live verified unlock with a real freshly photographed handwritten/desk photo (synthetic eval image was correctly not verified); depends on Clef authenticity + Prism calibration on a real photo.
- Real mobile device camera/mic over HTTPS (desktop headless Edge flows verified; components unchanged).
- Buffer envelope redemption (no UI/API path yet).

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]], [[Deployment]]
