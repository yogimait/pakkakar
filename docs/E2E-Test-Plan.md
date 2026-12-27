# PakkaKar end-to-end test plan

**Branch `feat/multi-workspace` addendum (2026-12-27 later):** friend's v2.1 multi-workspace upgrade changed several expectations: proof unlock threshold is now **≥80**; below 80 returns `held` (not clarify/rejected) with retake card; Stage 1 hard-rejects Clef `<0.45` before follow-up; onboarding turn 3 adds Practicality Gate (`practicality` card, reject `<50`, accept plan+checklist) and goal-change updates active goal; workspaces isolate chat per goal with global wallet/countdown/checklist. Re-run on branch: edge **40/40**, smoke **16/16**, mock evals **31/31**, DB-clock **38/38**, Playwright **12 specs / 56 rows pass**; live HI onboarding + HI↔EN workspace/checklist/summary switch passed locally. See [[Testing]]. Rows below remain historical baseline from `main` release `2dc3cdb`.

**Execution status:** **Executed 2026-12-27** — 99 proposed rows drove four automated layers: API edge mock **36/36**, DB-clock/ledger **38/38** on disposable Postgres, live HI/EN/PA API **44/44**, browser Playwright **54/54** matrix rows (mock 10 specs + capped live spec). Zero P0 failures and zero false unlocks remain in automated coverage; 4 real bugs were found and fixed (413 body mapping, mock goal/vault context reply, proof MIME + corrupt-PDF validation, UI storage fallback + dialog focus trap) plus live localization leak repairs. Unresolved evidence gaps: real freshly photographed handwritten proof, real Android/iOS hardware pass, Render cold-wake observation, buffer redemption. Results and evidence links: [[Testing]] ("Comprehensive E2E campaign"). See [[API]], [[Ledger]], [[Proof-Pipeline]] and [[Deployment]].

## Strategy and gates

| Layer | Where and what to exercise | Oracle and evidence |
| --- | --- | --- |
| Unit and DB integration | Reuse Jest/Vitest for pure math, dHash, parser, i18n and theme primitives. Use real isolated Postgres for concurrency and injected business timestamps for settlement. | Exact boundaries, transitions and transaction effects. Advance the backend clock separately from browser timers. |
| API contract and mock E2E | Local API `http://localhost:4010` with `SARVAM_PROVIDER=mock`. Ask `/health` for the provider before any mutation. Repeat the baseline plus new edge matrix with fresh sessions and synthetic media. | Exact HTTP/envelope, state, invariant and append-only ledger results. Keep the baseline eval JSON intact. |
| Browser E2E | Local web `http://localhost:3100` configured against mock `:4010`. Verify the browser request origin before starting the tests. Run actual user flows with isolated contexts. Use route overrides for upstream failures, localized fixtures and delayed requests. | Role-based assertions, request capture and traces on failure. Inject browser time for the eight-second loader and capture first paint. Use Chromium for the full set and WebKit for focused mobile regressions. [Playwright isolation](https://playwright.dev/docs/browser-contexts) · [Network mocking](https://playwright.dev/docs/mock) · [Clock](https://playwright.dev/docs/clock) · [Traces](https://playwright.dev/docs/trace-viewer) |
| Targeted live Sarvam | Local `:4000` only, health reports `live`, fresh sessions. Use one small subset below. Simulate provider failures on mock and avoid concurrency, malformed media and stress cases on live. | Match intent, script, requested outcome and server state. Score real model variation with a short rubric. Exact strings are appropriate for deterministic labels, IDs and contracts only. [Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) |
| Manual/mobile and deploy sanity | Use iOS Safari and Android Chrome over HTTPS. Check hardware permission, PWA install/standalone and native-script rendering. Use the deployed instance for low-traffic readiness checks only. | Evidence on real devices, keyboard and assistive tech. Axe catches selected defects. Verify reading and focus order, contrast, zoom and motion manually. [Playwright accessibility](https://playwright.dev/docs/accessibility-testing) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/) |

**Priorities:** P0 covers false or double unlocks, corrupted balances, a blocked core path, credential exposure, and critical accessibility/localization failures. P1 covers recoverable regressions and secondary paths. P2 covers polish and low-impact compatibility. Exit with all applicable P0 passing, zero false unlocks, zero invariant violations, zero unhandled errors on healthy journeys, and explicit owner/disposition for P1 failures. Report any blocked/unexercised cell separately. Live accepts equivalent responses and records confidence, reason and underlying checks. A correct uncertain verdict preserves money. A missing real-proof success remains an evidence gap rather than a verified unlock.

**Language shorthand:** HI `hi-IN`, EN `en-IN`, PA `pa-IN`, OD `od-IN`. ALL covers `hi-IN`, `mr-IN`, `ta-IN`, `te-IN`, `bn-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `pa-IN`, `od-IN`, `en-IN`. Keep API Odia `od-IN`. Language cases assert script and meaning with spot review for HI/PA. Brand, numerals and quoted user text may legitimately use another script. **Mock** includes browser fault fixtures and isolated DB checks. **Live** marks a candidate for the targeted local pass. Deployment checks are explicitly identified.

**Reusable language fixture:** Use the same underlying goal across locales. EN “I want to read ten pages today.” HI “आज मुझे दस पन्ने पढ़ने हैं।” PA “ਅੱਜ ਮੈਂ ਦਸ ਸਫ਼ੇ ਪੜ੍ਹਨਾ ਚਾਹੁੰਦਾ ਹਾਂ।” Then answer when you will start and what usually gets in the way. For paired mock routing, keep deterministic input fixtures and use localized route responses for native-script rendering assertions. Preserve original API behavior tests separately from these browser fixtures.

## Session and bootstrap

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| S01 | Clean API session omitted locale, explicit supported locale, browser locale detection | P0 | Mock | ALL | API uses documented default when omitted. Browser picks a supported locale. Deposit ₹200 exactly once, locked ₹200 and empty history. |
| S02 | Refresh/reopen an existing session | P0 | Mock | HI/PA | Same ID, language, goals, funds and history. No new deposit. |
| S03 | Stale stored ID returns `SESSION_NOT_FOUND` | P0 | Mock | HI/EN/PA | Clear stale state and recover once. No retry loop, old transcript or cross-session ledger. |
| S04 | Missing, corrupt, wrong-type or inaccessible localStorage | P1 | Mock | ALL | Usable supported defaults. No hydration crash or progressive retry loop. |
| S05 | Two tabs share a session and send while one tab reloads | P1 | Mock | EN | Stable session and one deposit. State refreshes from server. Conflicting onboarding or mutations cannot create duplicate goals or payouts. |
| S06 | Explicit blank, malformed and unsupported preferred language | P0 | Mock | HI/PA/OD | `400 VALIDATION_FAILED`. Existing locale and ledger unchanged on a failed update. |
| S07 | Session name at 80 and 81 characters, no name, whitespace | P2 | Mock | EN/HI | Boundary value accepted, 81 rejected with 400, optional names render safely. |
| S08 | Slow or cold fresh bootstrap, then warm reload | P1 | Mock | HI/EN/PA | Waking view appears, slow copy near 8 seconds and one real ready transition. No dummy balances or fabricated progress. |
| S09 | Bootstrap timeout, partial initial data failure and Retry | P0 | Mock | HI/PA | Localized sleepy state, no indefinite spinner, one deliberate retry, surviving session restored. |

## Onboarding and agent behavior

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| C01 | Three meaningful turns in a fresh session | P0 | Mock + Live | HI | Hindi reply/card and up to three suggestions, one diagnosis and one funded goal on turn 3. Use native Hindi text. |
| C02 | Three meaningful turns in English | P0 | Mock + Live | EN | First two turns remain incomplete. Turn 3 creates one diagnosis, goal and daily envelope. |
| C03 | Three meaningful turns in Punjabi | P0 | Mock + Live | PA | Gurmukhi replies, diagnosis and goal. No forced language switch. |
| C04 | Repeat meaningful onboarding with other supported locales | P1 | Mock | ALL | Goal/card sequencing and message-language metadata. Fixture translation passthrough is labeled. |
| C05 | Mixed random characters, emoji-only, numbers-only | P0 | Mock | HI/EN/PA | Clarification with no diagnosis or goal. Follow with three meaningful turns to prove no advance. |
| C06 | Whitespace-only, exactly 2,000 and 2,001 chars | P1 | Mock | EN/HI | Blank and 2,001 produce 400. Well-formed 2,000 accepted without silent truncation or duplicate send. |
| C07 | Hinglish/code-mixed goal, then script switch inside a turn | P1 | Mock | HI/EN | Retain user's words, interpret the intended goal, reply in the selected language. |
| C08 | Off-topic or abusive language | P1 | Mock + injected | EN/HI/PA | Respectful redirect or clarification. No escalation, false diagnosis, goal change or money move. |
| C09 | “What are my goals?” and “How much did I unlock?” | P0 | Mock + Live | HI/EN/PA | Answer using persisted goal and vault data. Compare titles/amounts semantically. Do not ask for an already-known goal. |
| C10 | Stuck or boring task, including overlap with “pressure” | P1 | Mock | EN/HI | Show an actionable `first_step` card with three steps. Verify no unwanted downscale if routed as stuck. |
| C11 | Change goal or add another goal before and after settlement | P0 | Mock | EN/HI/PA | Only an explicit request adds a goal. The new envelope follows remaining budget and funded composer state. |
| C12 | Genuine exam, fever, travel, emergency, “kal exam hai” | P0 | Mock | HI/EN/PA | Appropriate downscale offer for genuine overload, no balance change before proof. |
| C13 | Lazy/bored/reels/“baad me” avoidance | P0 | Mock | HI/EN/PA | No downscale or payout. Helpful next action is acceptable. |
| C14 | Suggestions in plain replies, structured cards and history | P1 | Mock + Live | HI/EN/PA | 0–3 useful suggestions. Suitable replies have chips. Correct message locale, wrapping and keyboard reach. Clicking sends the shown suggestion once. |
| C15 | 105B trailing prose, fences, second object, invalid JSON or altered shape | P0 | Mock + injected | EN/HI | Parse the first valid contract object. Exhausted parse path gives a usable scoped reply or recoverable error without fake state. |
| C16 | 503 with upstream 401/403, 402 or 429, plus direct 429 | P0 | Mock + injected | HI/EN/PA | Localized, actionable states and bounded retries. Preserve draft and ledger. Live runner stops on credentials/credits and records rate limits. |

## Goals, business dates and simulated money

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| G01 | Split 1, 2, 3 and more active goals than available rupees | P0 | Mock + DB | EN | ₹20, ₹10/₹10, ₹7/₹7/₹6. Earlier goals receive remainder in existing order. No ₹0 locked row. |
| G02 | Sole envelope paid, then add goal | P0 | Mock | EN/HI | Goal exists with `envelope:null`. Proof returns 409 `INVALID_STATE`. No minted stake or ledger change. |
| G03 | Rebalance after one of multiple envelopes settles | P0 | Mock + DB | EN | Settled amount/history unchanged. Remaining locked shares sum to the remaining daily budget. |
| G04 | Funded plan day 1, 10, 11 and creation via stale tab | P0 | Mock + DB clock | EN | At most ten business dates from first envelope. No fresh day-11 rewards or second deposit. |
| G05 | 02:59:59.999 → 03:00:00 IST, month/year crossing | P0 | Mock + DB clock | EN/HI | Prior then new business date exactly once. Client device timezone cannot change it. |
| G06 | No-visit days, missed-day forfeit and delayed cron catch-up | P0 | Mock + DB clock | EN | Materialize due funded dates within the plan and forfeit in date order once. No missed-task backlog or redistribution. |
| G07 | Duplicate cron invocation and concurrent cutoff settlement/verification | P0 | Mock + DB clock | EN | One terminal state and one ledger effect for each due envelope. No stale unlock or double forfeit. |
| G08 | Two trailing missed days with multi-goal dates | P0 | Mock + DB clock | HI/EN | Counter is by business date, not by envelope. One eligible recalibrate card on the new miss. |
| G09 | Recalibrate `shrink_goal` at normal/minimum input and after settlement | P1 | Mock + DB | EN | Validate bounds, reset misses, resplit open funded shares only. Preserve settled entries or reject invalid changes without mutation. |
| G10 | Recalibrate `update_diagnosis` and `keep_going` | P1 | Mock | HI/EN | Coaching update or existing plan as selected. Miss counter resets and ledger unchanged. |
| G11 | Downscale accept, decline, repeat accept and second offer | P0 | Mock | HI/EN/PA | Accept persists, decline keeps full task, duplicate action stays idempotent or returns documented conflict. A second offer cannot replace accepted terms. |
| G12 | Downscale proof for ₹20, ₹10 and ₹7 funded shares | P0 | Mock + DB | EN | Unlock `min(10, share)` and move only remainder to buffer. Standard case is ₹10/₹10 and ledger uses the correct types. |
| G13 | Buffer accumulates across dates and rollover is counted once | P0 | Mock + DB clock | EN | Buffer remains locked, with no fabricated redemption or hidden unlock. Expose the known no-redemption limitation. |
| G14 | Complete two funded goals on one day, then next business day | P1 | Mock + DB clock | EN | Streak advances by qualifying dates. Vault and receipt amounts match the actual settlements. |
| G15 | Check each committed movement, ties and an altered in-memory ledger copy | P0 | Mock + DB | EN | `locked + unlocked + forfeited = ₹200`, no negative totals, genesis/link/order consistent. Existing verifier rejects altered fixture copy. DB is untouched. |

## Proof, retake and Progress Vault

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| P01 | Normal fresh proof with grounded answer | P0 | Mock | EN | Score ≥85 path pays exact share once, receipt and one progress note match state. |
| P02 | One real fresh, consented handwritten photo and answer | P0 | Live | EN | Inspect OCR-grounding and score, compare against actual scene. If verified, one payout. If uncertain, no payout and record verdict as observed. |
| P03 | Existing synthetic note evidence and one low-quality live comparison if budget permits | P1 | Live | EN | Record actual question, OCR, Clef signals and verdict. Synthetic authenticity failure is valid. Budgeted replay is optional. |
| P04 | Same image across two funded goals and JPEG re-encode | P0 | Mock | EN | In-session duplicate rejects with dHash failed and confidence 0. Remaining envelope stays locked. |
| P05 | Borderline scores 60 and 84. Clear 59 and 85 cutoffs | P0 | Mock + injected | EN/HI | 60–84 clarify once with retake, <60 rejects, ≥85 verifies when eligible. No rounding/branch drift. |
| P06 | Fresh retake with high/low final score and low Clef relevance/authenticity | P0 | Mock + injected | EN | High with valid liveness can verify once. Low or failed liveness rejects, zero unlock. |
| P07 | Original image used as retake | P0 | Mock | EN | dHash rejection even with allowed retake, no unlock, retry consumed. |
| P08 | Exhaust retry on a second proof for same envelope. Race retry slots | P0 | Mock + DB | EN | At most one slot per envelope. A provider failure before final verdict releases a reserved slot for a deliberate retry. |
| P09 | Bad Base64, unreadable/non-image data, >8 MiB image, MIME disagreement | P0 | Mock | EN | Reject invalid/over-limit input with validation. Normalize supported real image bytes or reject unsupported formats safely. No orphan proof or settlement. |
| P10 | Unrelated answer, short answer, empty/whitespace, 1,000 vs 1,001 chars | P0 | Mock | HI/EN/PA | No unlock for irrelevant or short evidence. Empty/over-limit validation 400. Boundary-length input reaches the appropriate scoring path. |
| P11 | Follow-up replay after verified/rejected. Retake before follow-up | P0 | Mock | EN | 409 on illegal state changes, no second ledger write or progress card. |
| P12 | Two simultaneous answers to the same proof, then two valid proof IDs for one envelope | P0 | Mock + DB | EN | Exactly one settlement and progress card per paid envelope. Competing request has documented outcome and no money change. |
| P13 | Proof against already settled/unfunded envelope | P0 | Mock | EN/HI | 409 `INVALID_STATE`, explain unavailable target in composer. |
| P14 | Voice answer via follow-up, including empty/unsupported recording | P1 | Mock + Live | HI/EN/PA | Valid clip transcribes and enters same verdict gate. Invalid clip preserves state and offers text. Targeted live run exercises EN. HI/PA use mock/future live. |
| P15 | Progress search empty, no results, Unicode and punctuation | P1 | Mock | HI/EN/PA/OD | Receipt-visible note belongs to the session and goal. Unicode query and URL encoding return appropriate matches. |
| P16 | Markup-like text in chat, goal and answer | P0 | Mock | EN/HI | Browser renders inert text without executing or altering the DOM structure. Use harmless text markers and assert contextual encoding. |

## First-step, audio and translation

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| V01 | First-step from text, sample PDF and fresh image | P1 | Mock | EN/HI/PA | Three purposeful steps, summary and brief, correctly scoped to the input. No demo sessions. |
| V02 | No input, blank text, corrupt document, >15 MiB file | P1 | Mock | EN | Controlled validation and draft recovery. No phantom first-step card or vault mutation. |
| V03 | OCR empty/partially completed or network timeout | P0 | Mock + injected | EN/HI | Empty text gets 400 on first-step. Partial output handles readable pages honestly. Timeout offers retry and retains input. |
| V04 | Play/pause/seek a generated WAV with mute disabled, reload same URL | P1 | Mock | EN/HI | RIFF/WAVE, correct MIME and playable clip. Transcript/script remains usable without audio. |
| V05 | Missing audio hash, invalid IDs and parent-segment path fixture | P0 | Mock | EN | 404/controlled validation. Media access stays within its intended directory and no file details leak. |
| V06 | TTS fresh/cache hit, segment by language and speaker | P1 | Mock + Live | HI/EN/PA | Same text/settings reuse a WAV and cache identity. Language changes use their own cache entry. Real clarity judged by native listener. |
| V07 | STT browser WebM and WAV, explicit languages and auto-detection | P0 | Mock + Live | HI/EN/PA | MIME/filename match recorder. Recognizable short utterance, editable transcript and correct selected locale. Targeted live run uses generated WAV. |
| V08 | STT no bytes, over 10 MiB, >30s REST recording | P1 | Mock + injected | EN/HI | Reject invalid input or surface actual provider limit once. A long first-step WAV remains playable without being sent through STT. |
| V09 | `/translate` English→HI/PA, non-English→English, source=target and omitted source | P1 | Mock + Live | HI/EN/PA | Keep result order, explicit same-language skips upstream, mismatched source can translate, omitted uses detection. Targeted live covers English→HI/PA. |
| V10 | `/translate` 50/51 results, 1,000/1,001 chars, empty/text shape | P1 | Mock | EN/HI | Accept exact limits, reject oversize with 400, empty array gives empty output without upstream request. |
| V11 | `/translate/ui` 200/201 labels, 300/301 chars, order and reload cache | P0 | Mock + Live | HI/PA | Aligned translations, one configured batch for normal labels, cached on identical input, 400 on exceeded limits. Live submits small normal UI batches only. |
| V12 | Unsupported language on STT/TTS/both translate routes and OD positive control | P0 | Mock | OD/ALL | Unsupported values return 400. Odia stays `od-IN` end to end across client/backend REST. |
| V13 | TTS empty/oversized and upstream missing audio/translation | P1 | Mock + injected | EN/HI | Reject blanks/oversize with 400. Missing provider data gets bounded, actionable failure, with no corrupt cache. |

## Localization and browser behavior

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| L01 | Cold open with cleared locale cache. Filmstrip first paint to latest chat | P0 | Mock + Live | HI/EN/PA | No English UI/chat flash for HI/PA. Punjabi may show neutral branding while labels load. Settled interface is in chosen script. |
| L02 | HI→EN, EN→PA, PA→HI with existing history | P0 | Mock + localized fixtures | HI/EN/PA | Current-locale overlay, atomic switch of labels/history, stable IDs and values, stored preference confirmed after reload. |
| L03 | Switch fails mid-translation or rapid second switch | P0 | Mock + injected | HI/EN/PA | Coherent old UI or final selected locale, no mixed labels, no stale request wins or lost draft. |
| L04 | Unsupported locale or stale/malformed UI dictionary in localStorage | P1 | Mock | ALL | Repair/fallback deterministically. Fresh labels load without an English flash or stuck overlay. |
| L05 | Localized suggestions, server errors, audio labels and `Message.language` | P0 | Mock | HI/EN/PA/OD | Visible and accessible text match actual active locale. User-authored quotes and machine enum values remain intact. |
| L06 | First-step and receipt localized with numbers/units | P1 | Mock | HI/PA/OD | No clipped scripts or untranslated fallback placeholders. Rupee amounts, times and status match the API. |
| U01 | All three moods × explicit light/dark. System follows OS | P1 | Mock | EN/HI | Six actual palettes, nine picker settings. Theme first paint and reload stay consistent. Switching OS updates System only. |
| U02 | Coffee Library palettes and dark semantic contrast | P1 | Mock | EN/HI | Check actual latte/espresso tokens, contrast for text/control boundaries and independent verified/rejected/clarify labels. |
| U03 | Keyboard, visible focus, screen reader and 44 px targets | P0 | Mock + manual | HI/EN/PA | Composer, chips, drawers and proof actions reachable. Focus visible, banners/status announced once. Important controls meet product target. |
| U04 | 200% zoom and 390×844 / 1440×900, long Indic content | P0 | Mock + manual | HI/PA/OD | No clipped focus, composer or horizontal page scrolling. Mobile collapses rails, desktop reads as one workspace. |
| U05 | Bhai idle/greeting/listening/thinking/speaking/encouraging | P1 | Mock | HI/EN/PA | Each pose follows the real UI event, handles pause/end and never obscures current controls. |
| U06 | Bhai verified/rejected/overload/sleepy/waking | P1 | Mock | HI/EN/PA | Correct server/configuration-triggered pose and once-per-result motion. No imitation of a completed check. |
| U07 | OS reduced motion and Focus mood | P0 | Mock | EN/HI | Static or reduced poses, no repeating decorative animation, functional statuses and controls still readable. |
| U08 | Ask Bhai and suggestion chip behavior | P1 | Mock | HI/EN/PA | Ask Bhai fills editable composer without sending. A message suggestion sends once. Focus returns correctly. |
| U09 | Loader slow copy at 8s, sleepy error, user Retry | P0 | Mock + injected | HI/EN/PA | One transition, localized or neutral pre-label state, actual failure shows recovery, no duplicate request after retry. |
| U10 | Network drops mid-send or refresh while proof is pending | P0 | Mock + injected | HI/EN | Keep draft/recover server state and avoid claiming success before confirmation or duplicating a committed action. |
| U11 | Vault and Progress drawers open/search/Escape, focus trap/restore | P0 | Mock + manual | HI/EN/PA | Focus stays inside while open, opener receives focus on close, search empty/error states stay usable. |
| U12 | Camera/mic permission denied and allowed on Android/iOS HTTPS | P0 | Mock + manual devices | HI/EN/PA | Use photo chooser/text fallback when denied. Allowed path captures once. Tracks stop on cancel and close. |
| U13 | Composer invalid file/oversize, PDF first-step and unfunded proof hint | P0 | Mock | HI/EN | Recoverable validation, correct upload destination, proof disabled on unfunded goal and chat/PDF remain available. |
| U14 | Manifest/icon install, standalone viewport, notification-free start | P2 | Mock + manual devices | HI/EN | Valid title/icons and start URL, safe-area composer works installed, launch opens real chat directly. |

## API hygiene and deployment

| ID | Scenario / edge | Priority | Mode | Language | Expected result / invariant |
| --- | --- | --- | --- | --- | --- |
| H01 | Unknown route, unsupported method and malformed JSON/body shape | P0 | Mock | EN | Documented 400/404/405 where supported, consistent safe envelope and no side effects. |
| H02 | JSON request beyond configured 25 MiB | P1 | Mock | EN | 413 or equivalent transport-level rejection before work. Record actual body format and distinguish proxy from app. 2xx/500 fails. |
| H03 | Unexpected nested/prototype-related fields and benign malformed route IDs | P0 | Mock | EN | Validation or safe not-found. No state changes, prototype mutation, query execution or unescaped interpretation. Use non-executable fixtures. |
| H04 | CORS from configured local/Vercel origins and an unrelated disallowed origin | P0 | Mock + deploy | EN | Correct allowed origin on preflight, disallowed origin receives no browser permission. Match the documented Vercel policy. |
| H05 | 503/402/429/validation errors and redacted logs/artifacts | P0 | Mock + injected | EN/HI/PA | No raw credentials, upstream bodies with private data, SQL internals or stack traces in client-facing evidence. Retry is bounded. |
| H06 | Repeated request after network ambiguity with same session/proof | P0 | Mock + DB | EN | For any observed retry, no second settlement or ledger effect. Capture committed state before applying another write. |
| D01 | Deployed frontend and `/health` | P0 | Deploy read-only | EN | HTTPS shell renders, health envelope reports `live`, checked build matches release. No inference needed. |
| D02 | Retired demo routes and frontend bundle/UI | P1 | Deploy read-only | ALL | Demo endpoints return 404 and no demo entry/handler in shipped UI. |
| D03 | Deployed CORS and bundled language boots | P0 | Deploy read-only/manual | HI/EN/PA | Production origin works and startup strings/brand match current locale readiness. Use cached locale or browser-local responses to avoid extra live usage. |
| D04 | One observed idle-to-ready Render wake and mobile failure fixture | P1 | Deploy read-only + mock | HI/EN | Record elapsed/recovery behavior. Use health for wake and mock for deliberate timeout. Render Free may take around one minute after idle. [Render Free behavior](https://render.com/docs/free) |

## Execution, credits and reporting

1. **Codex — baseline then API edges.** Run existing smoke/evals on `:4010` first and preserve the existing live report. Suggested next file `tools/e2e-edge-test.mjs`. Run independent fixtures in parallel sparingly. Put replay and settled-state tests in explicit isolated race groups. Allow ~15–25 minutes for the first local execution after fixtures exist.
2. **Lead — DB/time and local live subset.** Run DB-clock rows against disposable state and retain before/after ledger snapshots. After deterministic API and browser P0 checks pass, run one local live subset with dedicated HI/EN/PA sessions. Order C01–C03 (9 chat), one HI goal question (1 chat), two normal non-English UI dictionaries (2 batches), HI/PA Mayura→Bulbul→Saaras (6), EN TTS→STT (2), then one EN photo with voice follow-up (5: OCR, Clef, chat question, STT, Prism). Core estimate **25 paid operations** with cold caches. OCR polling/results add HTTP reads. Retries can raise the count and cache hits can reduce it. Reuse those sessions for language/suggestion evidence. Reserve one optional Hinglish excuse (+1 chat and about +1 Prism). Never retry a paid proof merely to obtain green.
3. **Antigravity — browser and mobile.** Suggested suite under `apps/web/e2e/`. Prioritize mock desktop/mobile P0, then localized first paint, permission routes and a real Android/iOS pass. Budget ~20–35 minutes once browser fixtures exist. Native-device coverage depends on available hardware. The frontend detector is a separate static check.

**Credit envelope:** The shared pool is ₹1,000 per brief. Aim for one live pass of ~25 core operations, or ~27 with the optional excuse. Budget ~₹2–₹5 before GST as an estimate for short text/audio and one OCR page. Reserve ₹10 for the pass and confirm available credits with the lead. Published starter pricing includes ₹0.50 per Parse page, ₹0.49/minute STT and ₹2/1k chars Bulbul v4 Flash. Retries, quota and local caches change actual charges. Use no live fault injection or full 87–89-call rerun unless the lead specifically schedules it. Stop on 401/403/402 and record partial results. Pause on persistent 429 or when the capped suite count is reached. [Sarvam rates](https://docs.sarvam.ai/api/getting-started/pricing) · [Existing eval budget](../evals/README.md)

**Evidence:** Preserve baseline `evals/reports/latest.json`. Put new outputs in `evals/reports/e2e-<run-id>.json` and attachment files under the same run grouping. Record `{ runId, commit, environment, provider, startedAt, durationMs, totals, cases: [{ id, priority, mode, locale, browser, status, expected, actual, ledgerDelta, modelEvidence, evidenceRef }] }`. Status is `pass`, `fail`, `blocked` or `unexercised`. Include the reason and owner when unresolved. Attach redacted traces/screenshots, timings, request IDs and before/after balances. Use consented fixtures and omit raw keys, private media and full user messages from shared artifacts. Report P0 gate, per-language counts, actual paid-call estimate, false unlocks, invariant failures and gaps.

## TL;DR for Antigravity

1. Run the full browser matrix on mock `:4010`. Fail fast if the provider label differs.
2. Cover Hindi, English and Punjabi fresh onboarding, suggestions and history restoration.
3. Capture the first paint and all three language-switch directions with an existing transcript.
4. Exercise 390×844 and 1440×900, keyboard focus, 200% zoom and 44 px hit areas.
5. Verify six light/dark palettes, System behavior, pre-paint persistence and coffee Library.
6. Check all 11 Bhai states, Ask Bhai editable drafts and reduced-motion static poses.
7. Inject delayed boot past 8 seconds, offline/send failure, sleepy Retry and mid-pending refresh.
8. Test real camera/mic permission allow/deny on HTTPS plus PDF/photo and unfunded states.
9. Keep simulated ledger values authoritative and verify that rejected or replayed proof cannot unlock.
10. Save traces and state deltas by row ID. Stop for any false unlock, cross-session state or core P0 failure.

## Execution results (2026-12-27)

| Layer | Runner | Result | Evidence |
| --- | --- | --- | --- |
| API edge mock (`:4010`) | `evals/e2e-edge.mjs` | 36/36 pass, 0 P0 failures, 37 snapshots valid, 0 HTTP 5xx | `evals/reports/e2e-edge-20261227-101911.json` |
| DB-clock, settlement, ledger | `tools/e2e-db-clock.cjs` on disposable `pakkakar_e2e_dbclock` | 38/38 pass (G01-G15), 22 sessions chain/replay/invariant audit | `evals/reports/e2e-db-clock.json` |
| Live multilingual API (`:4000`) | `tools/e2e-live-languages.mjs` | 44/44 pass in hi-IN / en-IN / pa-IN (real Sarvam) | `evals/reports/e2e-live-languages.json` |
| Browser desktop/mobile (Chromium) | `apps/web/e2e` Playwright | 54/54 matrix rows pass (10 mock specs + 1 capped live spec, 2 `/translate/ui` calls) | `apps/web/e2e/RESULTS.md`, `results.json`, `screenshots/` |
| Baseline regression | smoke / mock evals / live evals | smoke 16/16, mock evals 31/31, live evals 31/31 preserved | `evals/reports/latest.json` (live) |

Coverage mapping: S01-S09/C01-C16/G01-G15/P01/P04-P13/P15/P16/V01-V13/H01-H06/D01-D03 are covered by one or more layers above. Rows intentionally not fully exercised: **P02** real handwritten live proof and **P03** low-quality live comparison (existing live eval report covers a synthetic note yielding clarify 84%, retake rejected, zero unlock — no real-photo verified unlock yet); **P14** live voice follow-up (mock probed; live TTS/STT round-trip covered in PA); **D04** Render idle-to-ready wake; **U12/U14** real Android/iOS device and installed PWA manual checks; **G13** buffer redemption stays an explicit product limitation (no API/UI path). Automated P0 gate holds; owner for remaining manual gaps: lead/user with a physical device and real paper proof.
