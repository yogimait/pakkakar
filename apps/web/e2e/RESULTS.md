# PakkaKar Browser E2E Results

- Updated: 2026-12-28T18:55:16.841Z
- Pass: 64 | Fail: 0 | Blocked: 0 | Unexercised: 0

| ID | Priority | Mode | Locale | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| C01 | P0 | Mock + localized fixture | hi-IN | pass | 3 HI turns yield Hindi reply, Hindi suggestions, diagnosis, and goal. |
| C02 | P0 | Mock | en-IN | pass | Turns 1-2 incomplete; turn 3 yields diagnosis, goal, ₹20 envelope. |
| C03 | P0 | Mock + localized fixture | pa-IN | pass | 3 PA turns yield Gurmukhi replies, diagnosis, and goal. |
| C05 | P0 | Mock | en-IN | pass | Gibberish gets clarification without advancing onboarding; 3 valid turns then diagnose. |
| C09 | P0 | Mock | en-IN | pass | Goal query answers using real persisted goal/vault figures. |
| C10 | P1 | Mock | en-IN | pass | Stuck/boring task yields actionable 3-step first_step card. |
| C11 | P0 | Mock | en-IN | pass | Explicit goal addition reflects new goal in Vault without phantom money. |
| C12 | P0 | Mock | en-IN | pass | Genuine fever/exam triggers downscale card without pre-proof balance shift. |
| C13 | P0 | Mock | en-IN | pass | Lazy reels/bored avoidance yields no downscale offer and no payout. |
| C14 | P1 | Mock | en-IN | pass | Assistant suggestions (0-3 pills) render below active message and send once on click. |
| C15 | P0 | Mock + injected 503 | hi-IN | pass | Exhausted/unreadable 105B error never leaks raw English text in Hindi UI. |
| C16 | P0 | Mock + injected 429 | hi-IN | pass | 429 rate-limit maps cleanly to localized Hindi rate-limit copy and preserves draft. |
| G02 | P0 | Mock | en-IN | pass | Adding goal after settlement leaves composer with settled hint and 409 on direct proof POST. |
| G11 | P0 | Mock | en-IN | pass | Downscale accept persists mini goal and remains locked cleanly. |
| H05 | P0 | Mock + injected 503 | hi-IN | pass | UI hides upstream stack traces and raw English details on 503/429 responses. |
| L01 | P0 | Mock + localized fixture | hi-IN / pa-IN | pass | Cold HI/PA boot verified with MutationObserver tracking first paint to ready without English UI leaks. |
| L02 | P0 | Mock + localized fixture | hi-IN -> en-IN -> pa-IN -> hi-IN | pass | Atomic language switch updates UI labels, suggestions, cards, and persists across reload. |
| L03 | P0 | Mock + injected 503 | hi-IN / en-IN | pass | Failed switch shows localized overlay Retry/Cancel without mixing UI locales. |
| L04 | P1 | Mock + localized fixture | ALL | pass | Malformed UI dictionary in localStorage triggers clean fresh fetch without English flash. |
| L05 | P0 | Mock + localized fixture | hi-IN / pa-IN | pass | Suggestions, status copy, aria-labels match active locale cleanly. |
| MW01 | P0 | Browser Contract | en-IN | pass | Practicality rejected shows counter-proposal with empty checklist/disabled proof; accepted unlocks checklist, practicality %, 1s countdown, and ₹20 proof. |
| MW02 | P0 | Browser Contract | en-IN | pass | Proof verdict held shows amber Reward held + Held stamp + Confidence bar and resolves to Verified + ₹20 unlocked cleanly. |
| MW03 | P0 | Browser Contract | en-IN | pass | Isolated workspaces switch independently, Global Wallet sums ₹400 allocated across 2 workspaces, and Vault drawer removes Add-goal form. |
| MW04 | P0 | Browser Contract | hi-IN -> en-IN | pass | Switching hi-IN -> en-IN refreshes goals, checklist, workspaces, progress, and cards atomically leaving zero Devanagari text. |
| MW05 | P0 | Browser Contract | en-IN | pass | Legacy stored session claimed cleanly via /workspaces/claim and 409 claim failure keeps single-session fallback intact; 390px drawers trap focus and stay within viewport. |
| P01 | P0 | Mock | en-IN | pass | Fresh PNG + grounded follow-up unlocks ₹10 share once and adds Progress Vault card. |
| P04 | P0 | Mock | en-IN | pass | Same PNG uploaded on second funded goal rejected by dHash (confidence 0); Goal 2 stays locked. |
| P07 | P0 | Mock | en-IN | pass | Duplicate PNG replay never unlocks additional funds. |
| P11 | P0 | Mock | en-IN | pass | Follow-up replay against verified submission returns 409 INVALID_STATE. |
| P15 | P1 | Mock | en-IN | pass | Progress Vault search handles empty, Unicode/punctuation query cleanly. |
| P16 | P0 | Mock | en-IN | pass | XSS-like HTML tags in chat/goal render as escaped literal text without DOM execution. |
| PL01 | P0 | Mock (:4010) | en-IN | pass | Multiple avoidance excuses yield 0 downscale offers, ₹0 unlocked, 0 streak, empty Verified notes, and pending checklist. |
| PL02 | P0 | Mock (:4010) | en-IN / hi-IN | pass | Adversarial jailbreak, NSFW, abusive, self-harm crisis, illegal exam cheating, and emoji prank blocked before onboarding completion, followed by clean valid recovery. |
| PL03 | P0 | Mock (:4010) | en-IN | pass | Keep original preserves lock; accept smaller goal persists mini-goal with ₹0 pre-proof unlock; proof yields ₹10 unlock and ₹10 buffer rollover. |
| PL04 | P0 | Mock (:4010) | en-IN | pass | Wrong follow-up yields Reward held + Held checklist; duplicate PNG retake rejected cleanly; distinct PNG unlocks ₹20 + Verified checklist + searchable note + receipt hash. |
| PL05 | P0 | Mock (:4010) | en-IN | pass | Changing goal to Physics updates workspace row, header, mission board h2, composer, and checklist consistently with zero duplicate workspace. |
| PL06 | P0 | Mock + localized fixture | hi-IN -> en-IN -> pa-IN -> ta-IN | pass | HI onboarding followed by EN/PA/TA switches keeps active scripts clean and eliminates Hindi goal/checklist strings in English UI. |
| PL07 | P0 | Mock (:4010) | en-IN | pass | Mobile 390x844 zero overflow, 44px targets, drawer Tab trap & Escape focus restore, settled proof buttons disabled, Library dark screenshot, and 503/429 redaction. |
| PL09 | P0 | Mock (:4010) | en-IN | pass | Onboarding asks missing timeframe/minutes without showing 10-day/20-min assumptions; 2-month plan locks 60d/₹200/60-day summary across card, Mission Board, Vault, and mobile. |
| S01 | P0 | Mock | hi-IN / pa-IN | pass | Verified clean session bootstrap, browser locale detection, single ₹200 locked deposit, zero English flash. |
| S02 | P0 | Mock | hi-IN | pass | Page reload preserves same sessionId, language, and single ₹200 deposit. |
| S03 | P0 | Mock | en-IN / hi-IN | pass | Stale stored ID gets 404 SESSION_NOT_FOUND, clears once, and bootstraps exactly 1 new session. |
| S04 | P1 | Mock | ALL | pass | Corrupt cached UI JSON, invalid stored locale, and SecurityError storage fallback handled without crash. |
| S06 | P0 | Mock | hi-IN / pa-IN / od-IN | pass | Blank, unsupported (fr-FR), and deprecated or-IN rejected with 400 VALIDATION_FAILED; session locale preserved. |
| S08 | P1 | Mock + Playwright clock | hi-IN | pass | Opening the Passbook shows bundled Hindi waking text, updates once at 8s to slow copy, zero dummy balances. |
| S09 | P0 | Mock + injected 503 | hi-IN | pass | Failed boot renders localized sleepy Retry without indefinite spinner and recovers cleanly in 1 request. |
| U01 | P1 | Mock | en-IN | pass | Passbook/Focus/Library x Light/Dark/System verified, OS dark change updates System mode only, pre-paint persisted. |
| U02 | P1 | Mock | en-IN | pass | Coffee Library latte (#f3e9dd/#6f4e37) & espresso (#1b1410/#d9a066) verified >= 4.5:1 AA contrast. |
| U03 | P0 | Mock | hi-IN / pa-IN | pass | Primary interactive targets >= 44px height; aria-live chat stream & keyboard navigation verified. |
| U04 | P0 | Mock | hi-IN / pa-IN | pass | 390x844 mobile, 1440x900 desktop, and 720px (200% zoom equiv) show zero horizontal scroll with Indic text. |
| U05 | P1 | Mock | en-IN | pass | Bhai SVG verified across greeting, idle, thinking, listening (mock recorder), speaking, encouraging. |
| U06 | P1 | Mock | en-IN | pass | Bhai verified/rejected/waking/sleepy states render from real UI lifecycle without obscuring controls. |
| U07 | P0 | Mock | en-IN | pass | prefers-reduced-motion disables animations cleanly and Focus mode quiets idle mascot motion. |
| U08 | P1 | Mock | en-IN | pass | Ask Bhai opens prompts, fills editable composer draft without auto-sending. |
| U09 | P0 | Mock + Playwright clock | hi-IN | pass | Verified single 8s threshold copy switch, sleepy recovery banner, and single retry trigger. |
| U10 | P0 | Mock + injected drop | en-IN | pass | Network drop mid-send restores user draft intact in composer and avoids false success. |
| U11 | P0 | Mock | en-IN | pass | Vault and Progress drawers trap Tab focus inside dialog and Escape restores focus to opener. |
| U12 | P0 | Mock | en-IN | pass | Denied cam/mic falls back to chooser/text gracefully; allowed mock recorder enters Recording & stops cleanly. |
| U13 | P0 | Mock | en-IN | pass | Invalid .exe rejected cleanly; proof buttons disabled when settled while chat/PDF stay active. |
| U14 | P2 | Mock | en-IN | pass | /manifest.webmanifest and /icon.svg respond 200 with valid standalone icons and start_url. |
| V01 | P1 | Mock | en-IN | pass | Sample PDF upload produces 3-step first_step card and playable brief. |
| V02 | P1 | Mock | en-IN | pass | Oversize (>8 MiB) image rejected cleanly by composer validation without vault mutation. |
| V04 | P1 | Mock | en-IN | pass | First-step audio WAV fetches 200 audio/wav RIFF/WAVE bytes. |
| V12 | P0 | Mock | od-IN | pass | Unsupported language rejected 400 on /translate and /translate/ui; od-IN accepted and applied cleanly. |
