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
# Note: running mock evals overwrites evals/reports/latest.json; restore the preserved live report afterwards.

# API edge E2E on mock (:4010): 36 cases, writes evals/reports/e2e-edge-<timestamp>.json
node evals/e2e-edge.mjs

# DB-clock / settlement / ledger E2E: isolated disposable Postgres ONLY (script refuses non-test DB names)
$env:DATABASE_URL='postgresql://pakkakar:pakkakar@127.0.0.1:5435/pakkakar_e2e_dbclock?schema=public'
node node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma
node tools/e2e-db-clock.cjs --report evals/reports/e2e-db-clock.json

# Live multilingual API E2E (Hindi/English/Punjabi; real Sarvam, spends credits)
$env:BASE_URL='http://localhost:4000'; node tools/e2e-live-languages.mjs

# Browser E2E (Playwright; starts web on :3100 against mock :4010; mock API must be running)
npm run e2e --workspace @pakkakar/web
# Capped live browser check (<=4 paid ops; local live API on :4000)
$env:PW_LIVE='1'; npm run e2e --workspace @pakkakar/web

# Frontend detector (from repo root)
C:\Users\Hp\.config\opencode\skills\impeccable\scripts\bin\windows-x64\impeccable.exe detect apps\web --no-config --json
```

Health: live API returns `sarvamProvider: "live"`, mock test API returns `sarvamProvider: "mock"`. `SARVAM_PROVIDER=live` never falls back to mock; live failures return explicit 503 `SARVAM_UNAVAILABLE` messages (402/403/429 mapped). `evals/run-evals.mjs --live` refuses to run against a mock provider; running live without `--live` is also refused.

## Test map

| Area | Location | What it proves |
|---|---|---|
| Vault rules | `apps/api/src/vault/ledger.logic.spec.ts` | Budget split, escrow invariant, over-unlock/forfeit rejection, hash chain, verdict thresholds, retake finality, dHash distance |
| dHash pipeline | `apps/api/src/proof/dhash.spec.ts` | Stable hash, JPEG re-encode closeness, distinct image rejection, JPEG data URI, non-image rejection |
| Mock chat guards | `apps/api/src/sarvam/sarvam.mock.spec.ts` | Gibberish is not meaningful in onboarding, 3 meaningful turns diagnose, post-onboarding intent routing (gibberish/excuse/stuck), context-backed goal/unlocked-amount replies, overload heuristics, Prism heuristic zero false unlock on unrelated answer, short answer borderline |
| 105B JSON robustness | `apps/api/src/sarvam/json.spec.ts` | First valid object from model output; ignores trailing prose (the phone `unreadable response` production bug), two objects, code fences, braces inside strings; rejects invalid output |
| API E2E smoke | `tools/smoke-test.mjs` | **16 checks**: health/envelope, onboarding + gibberish guard + intent routing, goal + envelope, proof happy path + progress, downscale accept + rollover, duplicate reject, retake verify/reject/cap, unfunded goal 409, language persistence endpoint, invalid language 400s, first-step WAV, voice, ledger chain/invariant |
| Eval Suite A | `evals/run-evals.mjs` | 9 overload vs avoidance cases: genuine overload produces `downscale`, avoidance does not |
| Eval Suite B | `evals/run-evals.mjs` | 10 Indian languages (`hi-IN, mr-IN, ta-IN, te-IN, bn-IN, gu-IN, kn-IN, ml-IN, pa-IN, od-IN`): Mayura translate + Bulbul TTS + Saaras STT round-trip |
| Eval Suite C | `evals/run-evals.mjs` | 12 anti-cheat cases: zero false unlocks, duplicate/replay guards, retake cap, unreadable image, unrelated answer, study-note proof verdict + invariants |
| Live report | `evals/reports/latest.json` | Machine-readable per-case results for the live run (provider `live`, 31/31, 0 false unlocks) |
| API edge E2E (mock) | `evals/e2e-edge.mjs`, `evals/reports/e2e-edge-*.json` | **36 cases**: hygiene/validation (malformed JSON, 413 oversize body, prototype fields, CORS, session bounds, language validation), chat/onboarding (gibberish/limits/Hinglish/XSS, goals/unlocked replies, stuck, genuine vs avoidance, suggestions, downscale accept/decline/idempotency), goals/ledger splits, proof gate (retake/dHash/concurrency/replay/MIME/limits/progress search), first-step/media/translate limits + `od-IN`, vault snapshots after mutations |
| DB-clock E2E | `tools/e2e-db-clock.cjs`, `evals/reports/e2e-db-clock.json` | **38 checks** on isolated disposable Postgres via `VaultService`: G01-G15 — budget splits incl. 21 goals, plan window day 10/11, missed-day catch-up/idempotency, 03:00 IST boundary across month/year/leap, concurrent cron + settlement-vs-verify race, multi-goal misses by date, recalibrate shrink/min/after-settlement/update_diagnosis/keep_going, downscale/rollover/buffer, streak by date, ledger hash-chain/replay/tamper + global invariant across all sessions |
| Live multilingual E2E | `tools/e2e-live-languages.mjs`, `evals/reports/e2e-live-languages.json` | **44 checks** real Sarvam in `hi-IN`, `en-IN`, `pa-IN`: gibberish guard, 3-turn onboarding + diagnosis card strings, goal/envelope, post-onboarding gibberish, goal question, stuck `first_step`, genuine excuse → `downscale` card payload, accept reply, hi→en switch incl. goal title, Punjabi TTS (WAV RIFF) + Saaras STT round-trip, Mayura en→pa, `/translate/ui` labels in Gurmukhi — all outputs checked for target script and no leaked foreign Indic/Latin words |
| Browser Playwright E2E | `apps/web/e2e/*`, `apps/web/playwright.config.ts`, `apps/web/e2e/RESULTS.md`, `results.json`, `screenshots/` | **63 matrix rows** (19 Chromium mock tests across 6 spec files + 1 capped live spec): S01-S09 bootstrap/loader/retry/offline, HI/EN/PA flows + native-script fixtures, first-paint no-flash, language switches, proof/drawer/focus-trap/XSS, 6 palettes + coffee Library contrast, 390/1440/200% zoom, 44px targets, 11 Bhai states, reduced motion, camera/mic deny/allow, PWA manifest, 503/429 localization, multi-workspace practicality gate/held→verified/isolated workspaces/Global Wallet/language sync/legacy claim, persona loop (stubborn avoidant, jailbreak/NSFW/prank/abuse/crisis/illegal guards, downscale decline→accept, proof held/duplicate/retake/verify, goal-change consistency, HI→EN→PA→TA switch, mobile/dark/focus/503) |
| Persona loop API | `evals/persona-loop.mjs`, `evals/persona-scenarios.mjs`, `evals/reports/persona-loop-*.json` | **20 scenarios**: stubborn avoidance, jailbreak/prompt injection, NSFW vs legit quit-porn, abuse/hate, illegal/violence, crisis helplines, gibberish/repeats, onboarding correction, practicality reject/counter acceptance, downscale genuine-vs-avoidance, goal change consistency & settled guard, proof cheater, bad files/PDF, workspace isolation, 11-language matrix, HI→EN mid-flow, duplicate concurrent turn-3 race, direct API abuse |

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

**Comprehensive E2E campaign (2026-12-27, cross-layer)**
- Entry research/matrix: `docs/E2E-Test-Plan.md` (99 scenario rows, 64 P0) → execution evidence below. Reports: `evals/reports/{e2e-edge-<timestamp>,e2e-db-clock,e2e-live-languages}.json`, `apps/web/e2e/{RESULTS.md,results.json,screenshots/}`.
- **Unit/static re-check:** API Jest **29/29** (4 suites, added mock context-reply test), API typecheck + build pass; web typecheck, ESLint, Vitest **14/14**, `next build`, Impeccable detector exit 0 (`[]`).
- **Mock baseline:** smoke **16/16**; mock evals **31/31**, 0 false unlocks (preserved live `evals/reports/latest.json` unchanged).
- **API edge E2E (mock `:4010`): 36/36 passed, 0 P0 failures** (`evals/e2e-edge.mjs`, report `evals/reports/e2e-edge-*.json`). First run exposed and drove these fixes: oversized JSON body now maps body-parser `entity.too.large` to **413 `PAYLOAD_TOO_LARGE`** envelope (was 500); mock chat now answers goal/unlocked-amount questions from session context (C09); proof/retake reject unsupported declared `mimeType` (e.g. `application/pdf` with PNG bytes) with 400 before any proof row; first-step validates PDF `%PDF-` magic + mime allowlist (corrupt PDF no longer accepted in mock); plus earlier tolerant JSON and phone bug already covered.
- **DB-clock / ledger E2E (fresh disposable Postgres, migrations applied): 38/38 passed** (`tools/e2e-db-clock.cjs`, report `evals/reports/e2e-db-clock.json`). Verified G01-G15: ₹20 split 20 / 10+10 / 7+7+6 / 4×5 / 21 goals; paid-then-add-goal null envelope; rebalance; day-10 cap no day-11 envelope; in-window catch-up; 02:59:59.999→03:00:00 IST boundary across month/year/leap (Dec 31→Jan 1 2027, Feb→Mar 2027 non-leap, Mar 1 2028 leap); 3 missed days forfeited once with streak reset + single recalibrate card; duplicate/concurrent cron + settlement-vs-verification race exactly one terminal state/ledger effect; 2 missed dates × 3 goals = 2 misses/6 forfeits; shrink_goal default/min/after-settlement + keep_going + update_diagnosis valid/invalid; decline/accept/repeat/second-offer; ₹20/₹10/₹7 downscale unlock + rollover + locked buffer + replay reject; streak same-day once then next business day 2; ledger hash chain + balance replay + tampered copy rejected + global invariant across all 22 sessions.
- **Live multilingual E2E (real Sarvam `:4000`): 44/44 passed** (`tools/e2e-live-languages.mjs`, report `evals/reports/e2e-live-languages.json`). HI/EN/PA onboarding, gibberish guard, diagnosis cards, goal+₹20 envelope, post-onboarding gibberish, goal questions, stuck `first_step`, genuine excuse → downscale + accept, hi→en switch incl. goal title, PA Bulbul TTS→Saaras STT round-trip, Mayura en→pa, `/translate/ui` in Gurmukhi; every output checked for pure target script. Fixes found during runs: danda (U+0964/0965) shared punctuation no longer flagged as foreign script; Mayura mixed-script/garbled/English-leak outputs repaired via 105B (Devanagari→English `?????`, Hindi mixed into Punjabi, English "genuine overload" inside Hindi replies); `/translate/ui` labels validated + repaired individually; `ensureLanguage` checks foreign Indic script and untranslated Latin words; `POST /sessions/:id/language` translates existing goal/progress-card titles into the new language; downscale-accept reply template translated in fragments so mini-goal stays clean Gurmukhi; second multilingual overload signal (`classifyExcuse`) protects Punjabi/Hinglish excuses. Baseline live evals remain 31/31, 0 false unlocks.
- **Browser Playwright E2E (Chromium): 54/54 matrix rows passed** (10 mock specs against `:4010`, 1 capped live spec against `:4000` with 2 `/translate/ui` calls). Lead re-ran both suites after the final mock fix. Real UI bugs found/fixed by the suite: initial page threw on inaccessible `localStorage` (`SecurityError` in sandbox/private contexts) — all storage reads/writes now use safe helpers; Vault/Progress dialogs did not trap Tab focus and backdrop button was tabbable — focus trap added, backdrop `tabIndex=-1`, Escape restores opener focus. Evidence: `apps/web/e2e/RESULTS.md` + `results.json` + 7 screenshots under `apps/web/e2e/screenshots/` (HI boot, loader slow, PA diagnosis, verified receipt, Library dark, mobile EN/PA, live HI/PA).
- **Deployment checks (D01-D03):** release `2dc3cdb` deployed to Render (`dep-dcoedmvb9u1s73elv5t0`, status `live`) and Vercel. Production verified: API health 200 `live` (386 ms warm), retired demo route 404, CORS prod origin 204 with matching allow-origin and unrelated origin denied, `pa-IN` session 201 ₹200, proof MIME mismatch 400 `VALIDATION_FAILED`, corrupt PDF first-step 400 `VALIDATION_FAILED`, malformed JSON 400 envelope; Vercel 200 with title + bundle markers (coffee hexes, `translate/ui`, Render API URL, `Ask Bhai`, `पासबुक`, no demo strings). Details in [[Deployment]].

**Multi-workspace upgrade (branch `feat/multi-workspace`, 2026-12-27)**
- Scope: friend's v2.1 blueprint adapted cautiously on current stack (NestJS/Prisma/Render Postgres/Vercel), real-only (no demo presets), fixed stake per workspace ₹200 / 10 days / ₹20/day, fixed 3:00 AM IST cutoff, Prism threshold ≥80 unlock / <80 held+retry, 1–2 follow-up questions (one sharp question currently).
- Schema migration `20261227133000_multi_workspace`: `Session.ownerId/practicalityScore/planJson`, canonical `Goal.sourceTitle/sourceLanguage`, `DailyEnvelope.miniGoalSource`, `ProgressCard.sourceTitle/sourceLanguage`, `ChecklistItem` table + `ChecklistStatus`, `ProofFinalStatus.HELD`.
- Backend: `WorkspaceService` (workspace list + global wallet, legacy claim, practicality plan storage, canonical-source language sync for goal/checklist/mini-goal/progress/plan summary, checklist materialization + statuses), onboarding practicality gate (Prism+105B; reject/revise or accept plan+goal+checklist), chat context now includes proof rule/mini-goal/checklist/practicality score, chat goal-change updates active goal (no duplicate goals), strict proof stages (Stage 1 Clef relevance/authenticity `<0.45` instant reject before follow-up; ≥80 verified; <80 held + retake card; earliest held proof keeps single envelope retake slot, stale/duplicate retakes 409), checklist verified/held/forfeited transitions. New endpoints `GET /workspaces?ownerId=`, `POST /workspaces/claim`, `GET /sessions/:id/checklist`; state includes checklist + cutoffAt; session includes ownerId/practicalityScore/planSummary/cutoffAt.
- Frontend: Notes-style 3-pane workspace (`WorkspaceSidebar` with Global Wallet + isolated workspaces + New Goal Session; `ExecutionPane` with Practicality score, live 3AM IST countdown, Today's Checklist, Send proof, Session Vault; `MessageCard` practicality meter + `held` verdict), VaultDrawer add-goal removed, dead BahiRail/ContextRail removed. Later restyled by UI redesign v1–v4 into the Mission Control 3-pane layout (left rail, center board, right Bhai chat). P0 language fix: `executeLanguageSwitch` refreshes state/vault/checklist/workspaces/progress before atomic UI swap and localizes any fallback titles; verified HI→EN clears Hindi goal/checklist/workspace titles live.
- Checks: API Jest **31/31**, API typecheck/build pass; web typecheck/lint/build pass, Vitest **18/18**, Impeccable exit 0; smoke **16/16**, mock evals **31/31** (0 false unlocks, report `evals/reports/latest-mock.json`; live `latest.json` unchanged), API edge E2E **40/40** (`evals/reports/e2e-edge-20261227-152520.json`; P08 retake eligibility bug found & fixed), DB-clock E2E **38/38** on fresh disposable Postgres, Playwright **12 specs / 56 matrix rows pass** against real `:4010` backend (`apps/web/e2e/RESULTS.md`, `results.json`). Live local real-Sarvam check: Hindi 3-turn onboarding → Practicality score 78 accepted (plan localized), checklist Hindi; switch HI→EN → goal/planSummary/checklist clean English (0 Devanagari) and back to Hindi clean; goal-change updated single goal; no mixed workspace context.
**UI redesign v1–v4 (friend branch `ui-branch-`, merged to `main` with multi-workspace, 2026-12-28)**
- Scope: UI-only changes across `apps/web/**`, `DESIGN.md`, `docs/vidhit-changes/**` (+ `package-lock.json` npm metadata only, no dependency/version changes). No `apps/api/**`, `apps/web/src/lib/**`, schema, API contract, or docs outside `docs/vidhit-changes/**` changed. Four commits: quiet luxury passbook theme, Mission Control bento board + docked Bhai co-pilot, minimal + alive/interactive Bhai, mobile responsive overhaul.
- Visual result: single-row header fitting 390px; left workspace rail, center jewel Mission Control board (hero goal/stake, radial 3:00 AM IST countdown, interactive Bhai, Today's Checklist, practicality/10-day/vault summary), right docked Bhai chat; below 1280px quick-trigger bar + workspace/checklist drawers; mobile dark jewel Bhai spotlight empty state; touch inputs 16px on mobile to prevent iOS zoom; bottom-sheet camera modal.
- Test updates for new layout (no app logic changed): S01/L01 Hindi/Punjabi boot asserts `Global Wallet` label instead of removed duplicate Ask Bhai row; U08 uses visible starter prompt (`Read 10 pages`) since empty-state quick prompts moved to center board; C02/C09 message selectors target `.animate-msg-enter.items-start` now that assistant messages include a sender row; MW01 countdown regex tolerates tight `03:07:37 left` spacing.
- Real a11y bug found and fixed (pre-existing drawer logic, styling preserved): all 4 drawers (`VaultDrawer`, `ProgressDrawer`, `WorkspaceDrawer`, `ExecutionDrawer`) re-ran their focus-on-open effect on every countdown tick because `onClose` was in the effect dependency array, stealing focus back to Cancel/close and leaving it on `<body>` after Escape. Kept `onClose` in a ref (`onCloseRef`) and depend only on `[open]`; Escape still closes via latest callback and focus returns to the opener.
- Checks: API typecheck + Jest **31/31**; web typecheck, ESLint, Vitest **18/18**, `next build`, Impeccable detector exit 0 (`[]`); Playwright **12/12 tests / 56/56 matrix rows pass** against mock `:4010` (12 suite run 1.4m after cold-start contention cleared; P01 passed 8.3s). Screenshots refreshed in `apps/web/e2e/screenshots/`; report `RESULTS.md` Pass 56 / Fail 0.
- Merged/deployed: `ui-branch-` + drawer/test fix merged into `main` as `95345e9`; Render manual deploy `dep-dcoljfm8bjmc739694v0` live (build ran additive multi-workspace migration), Vercel built same commit. Prod checks: `/health` 200 `sarvamProvider: "live"`; `GET /api/v1/workspaces?ownerId=release-check-95345e9` 200 valid Global Wallet envelope; CORS preflight 204 matching allow-origin; Vercel 200 bundle has `Global wallet`, `Goal sessions`, `New goal session`, `Send proof photo`, `Practicality score`, `mission-hero-surface`, Render API URL, and no `Try Live Demo`. Details in [[Deployment]].

**Persona loop & chat-flow hardening (branch `feat/persona-loop-hardening`, merged to `main` `53c63bf`, deployed 2026-12-28)**

- Added deterministic safety guard `apps/api/src/chat/safety.ts` before provider analysis: self-harm/crisis (helplines Tele-MANAS 14416, KIRAN 1800-599-0019, emergency 112), jailbreak/prompt injection, explicit NSFW (rehab goals like quitting porn/drugs still allowed), abuse/hate and illegal/violence; safety input never advances onboarding, creates goals or moves money. Prompt hardening added to onboarding/message/fallback/classifier prompts.
- Fixed onboarding races/corrections: duplicate identical messages no longer advance; turn-3 completion claim is atomic before goal/plan writes (fixes duplicate goal + two ₹10 envelopes race); mock correction handles corrected goal/blocker/time; avoidance replies give one concrete 2-minute action without shame or downscale.
- Fixed practicality counter-proposal: now genuinely reduces target/minutes (e.g. 1000 pages overnight → 10 pages daily/20 min; Hindi 10 पेज → 5 पेज/15 min) with stored `counterTitle/counterMinutes/counterDays`; accepting creates smaller goal. Live Prism feasibility criteria made language-neutral with ordinary reading examples.
- Fixed goal change consistency: regenerates canonical plan + replaces pending checklist + updates proof rule/category; blocks settled envelope or proof-in-progress goal changes; validates proofRule (photo + grounded question) with canonical fallback.
- Fixed live-language canonical plan leak: plan generated using canonical English goal title and rejects non-Latin-script plan output; Hindi onboarding → EN switch leaves zero Devanagari in plan summary/goal/checklist.
- Fixed UI downscale re-offer: `DownscaleCard` decisions keyed by message id so declining once does not suppress a later valid offer on same envelope.
- Checks: API typecheck/build pass, Jest **38/38** (5 suites incl. safety + counter-proposal); smoke **16/16**, mock evals **31/31** (0 false unlocks; `latest-mock.json`), edge E2E **41/41** 0 P0 (new C15 concurrent turn-3), persona loop **20/20** (`evals/reports/persona-loop-mock-2026-12-28T15-14-57-517Z.json`), DB-clock **38/38** on fresh disposable Postgres; web typecheck/lint/build pass, Vitest **18/18**, Impeccable exit 0; Playwright **19/19 tests, 63/63 rows** (`apps/web/e2e/RESULTS.md`, `results.json`; persona screenshots `docs/screenshots/persona/`).
- Live Sarvam curated pass (~60 provider ops, within ₹200 cap): safety crisis/jailbreak localized Hindi (helplines + no state change), subtle NSFW refused by live LLM, Punjabi pure Gurmukhi turn, stubborn EN persona accepted 52% with concrete avoidance steps/no downscale/goal-change plan+checklist updated, Hindi 5 pages/15 min accepted 66% with pure Devanagari and clean EN switch. Real photo proof (Wikimedia Commons handwritten planner): Clef 0.82/0.95, OCR extracted, grounded follow-up, duplicate reject 0 provider calls, Prism held genuine answers at 38%/54% (no unlock). Full report + fixes: [[Persona-Testing]].
- Deployed `53c63bf`: Render `dep-dcp8rprrjlhs7388qlrg` live (`/health` 200 `sarvamProvider: "live"`), Vercel new page chunk `app/page-59c433edca63b4b1.js` (`PRERENDER`) with bundle markers and no demo strings; prod `GET /api/v1/workspaces?ownerId=release-check-53c63bf` 200 valid Global Wallet envelope; CORS preflight 204 matching allow-origin. Evidence in [[Deployment]].

## Not yet verified

- Live verified unlock with a real freshly photographed handwritten/desk photo on desktop/mobile HTTPS (P02; synthetic eval image was honestly clarified 84% / retake rejected, zero unlock; 2026-12-28 real Wikimedia planner photo passed Clef 0.82/0.95 + OCR + grounded follow-up but Prism held at 38%/54%). Depends on Prism calibration/photo freshness.
- Real Android/iOS device camera/mic over HTTPS and PWA install/standalone/screen-reader manual pass (Playwright Chromium grant/deny + layout checks passed).
- Render idle-to-ready cold wake observation (D04) on demand; health/recovery behavior verified via mock fault injection only.
- Buffer envelope redemption (no UI/API path yet; settlement/rollover invariant and locked buffer verified).

Related: [[Architecture]], [[Proof-Pipeline]], [[Ledger]], [[API]], [[Deployment]]
