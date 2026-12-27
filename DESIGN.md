# PakkaKar Design System ("Passbook Ledger")

## 1. Visual Direction, Stitch Concepts & Design Research

**Direction:** **Passbook Ledger + Bhai Companion** — synthesizes the Stitch concepts (**Niyam Passbook**, **Kagaz Studio**, **Dastavez Modern**, **Vault Ledger & Goals**) with product research in `docs/Design-Research.md` and `docs/Mascot-Research.md`. Warm paper surfaces, quiet ink-indigo accents, thin `1px` rules, tabular rupee alignment, six light/dark mood palettes, and **Bhai (`भाई`)**, an interactive folded cloth ledger index tab companion (pronounced like Hindi *भाई* = friendly companion).

**Stitch MCP Reference (`PakkaKar Mobile Accountability Redesign`, Project `3791390151067423629`):**
- `009a5e17c1084dc0be8fc639ad6ef659` (**Niyam Passbook Chat**): passbook balance strip, dashed receipt dividers, 5-step audit list.
- `5d4ad5cc421c41a8a5e8dffd6af786c4` (**Kagaz Studio**): composer target-goal pill, clean inline audio brief player.
- `3f3b7e2267ce48d29c99dcee0692f8eb` (**Dastavez Modern**): ink-indigo trust anchor (`#1D3557` / `#243D73`) and segmented ledger bar in header.
- `674367f3af994b81b682c9a2f19282bb` (**Vault Ledger & Goals**): 10-day segmented progress bar, stamped envelope chips, SHA-256 hash chain drill-down.

**Viewport & Responsive Shell:**
- Edge-to-edge open layout on mobile (`< 768px`), `100dvh` height, `env(safe-area-inset-bottom)` composer padding, unrestricted pinch-zoom, Bhai (`48px`) in empty greeting and (`22px`) in active pending status.
- Fluid `900–1199px` tablet/laptop layout: left Bhai companion rail (`216px`), open central chat column (`max-width: 704px`), folded active-goal bar above the stream.
- Agentic desktop shell (`>= 1200px`, `max-width: 1280px` centered grid): `216px` left Bhai companion rail (`BahiRail`), seamless central chat column (`max-width: 704px`, soft gutter fades — no boxed borders), and `236px` right ledger context rail (`ContextRail`).
- Side drawers open full-width sheet on mobile and `max-width: 420px` on `>= 768px`.
- `overflow-x: clip` on `html` and `body`.

## 2. Color Tokens & Themes (`:root` + 6 Mood/Brightness Modes, WCAG 2.2 AA Checked)

Three moods (**Passbook** default, **Focus**, **Library**) × three brightness settings (**System** default, **Light**, **Dark**), applied pre-paint via inline script (`THEME_PREPAINT_SCRIPT`) and persisted to `localStorage` (`pakkakar_theme_mood`, `pakkakar_theme_brightness`). Focus mode quiets decorative ambient mascot motion and secondary tips. All accent primary actions pair `--accent-primary` with `--on-accent` (`#FFFFFF` light / `#171A24` dark).

| Mode | Background / surface / ink | Accent / on-accent | Verified / rejected / clarify | Mascot cloth / fold / stitch |
|---|---|---|---|---|
| Passbook light | `#F7F3EA` / `#FFFCF7` / `#222018` | `#243D73` / `#FFFFFF` | `#1F6845` / `#96332C` / `#815313` | `#243D73` / `#F6E7CB` / `#A34E42` |
| Passbook dark | `#171922` / `#222633` / `#F4F1E8` | `#AFC4FF` / `#171A24` | `#8AD7AA` / `#FFAAA0` / `#F0C783` | `#AFC4FF` / `#DCE5FA` / `#B56355` |
| Focus light | `#F3F2EE` / `#FBFAF6` / `#222820` | `#345B46` / `#FFFFFF` | `#206244` / `#8F332C` / `#7D5218` | `#345B46` / `#D6E5DA` / `#8C5341` |
| Focus dark | `#171D1A` / `#243029` / `#EDF4EE` | `#9BCDAD` / `#171A24` | `#8AD7AA` / `#FFAAA0` / `#F0C783` | `#9BCDAD` / `#C9E5D3` / `#A66F50` |
| Library light (latte) | `#F3E9DD` / `#FBF4EA` / `#2B1E17` | `#6F4E37` / `#FFFFFF` | `#2E6B4F` / `#9B3A2E` / `#8A5A1F` | `#6F4E37` / `#E8D3BC` / `#A0522D` |
| Library dark (espresso) | `#1B1410` / `#271C16` / `#F5E9DC` | `#D9A066` / `#1E140F` | `#8FD3A8` / `#FFA79C` / `#E8C07A` | `#D9A066` / `#F0D9BE` / `#B5653A` |

Library contrast: latte primary ink `12.6:1`, coffee brown accent `7.54:1` on `--on-accent`, border `#8C7463` `3.66:1`; espresso crema ink `12.9:1`, caramel accent `8.3:1` on `#1E140F`, border `#9A7F6B` `4.88:1`.

## 3. Typography (Self-Hosted Offline Stack)

- **Display Serif (`--font-display`):** Self-hosted `@fontsource/source-serif-4` (`600`) with `Georgia`, `'Nirmala UI'`, `'Noto Sans Devanagari'`, serif fallback for first-run headline (`28px` mobile / `32px` desktop), wordmark, card titles (`18px`), and drawer headings.
- **Interface Sans (`--font-ui`):** Self-hosted `@fontsource/ibm-plex-sans` (`400`, `500`, `600`) with `'Segoe UI'`, `'Nirmala UI'`, and per-script Noto Sans fallbacks (Devanagari, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Gurmukhi, Oriya) for zero build-time network reliance and clean Indic rendering (`15px`–`16px` body, `1.58–1.6` line-height).
- **Monospace (`--font-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` strictly for expanded SHA-256 ledger hashes and receipt reference codes (`Ref: PK-...`).
- **Tabular Figures:** All rupee balances (`₹`), scores, durations, and `<time>` stamps use `font-variant-numeric: tabular-nums`.

## 4. Component Anatomy

1. **Sticky Header (`VaultHeader`)**:
   - Row 1: Bilingual `Pakkaकर` + mini `24px` Bhai wordmark (`BrandWordmark`, `aria-label="PakkaKar"`, `Source Serif 4` Latin + Devanagari sans), 11-language switcher (`hi-IN`..`od-IN`, `en-IN`, native language names only, updates `<html lang>`), `AppearancePopover` (Passbook / Focus / Coffee Library + System / Light / Dark), `Vault`, and `Notes` (`44px` minimum height, wraps cleanly on narrow screens).
   - Row 2 (`Simulated vault`): `Unlocked` as primary `24px` tabular anchor, quieter `Locked` / `Forfeited` values, plain `N-day streak` text when `streak > 0` (neutral `—` placeholders during boot), and thin `3px` segmented ledger progress track.
2. **Bhai Mascot (`Bahi.tsx`), Side Rails & Stream (`ChatStream`)**:
   - **Bhai (`भाई`)**: Inline `48×48` folded cloth index tab (`tab`, `fold`, `face`, `cue` groups; simplified body+fold at `<= 20px` and `app/icon.svg`), driven strictly by lifecycle events across 11 states (`idle`, `greeting`, `listening`, `thinking`, `speaking`, `encouraging`, `celebrating`, `rejected`, `concerned`, `sleepy`, `waking`). Left rail `"Ask Bhai"` opens editable goal-aware prompts in the composer.
   - First-run card: `Source Serif 4` headline *"What's one thing you want to finish today?"* + editable prefill chips (`Read 10 pages`, `Clear my desk`).
   - Quick-reply suggestion pills (`ChatMessage.suggestions`): 0–3 contextual pill buttons (`44px` height) rendered under the active assistant message; tapping sends immediately.
   - Message grouping: consecutive turns grouped by sender; `Pakkaकर` label (`aria-label="PakkaKar"`) on first assistant item only; `<time>` at end of each group.
   - Smart scroll: auto-scrolls only when near bottom; shows `"New message"` jump pill when reading history.
   - Honest pending row: single `aria-busy="true"` status row with `22px` Bhai and real operation status without fake checkmarks.
3. **6 Inline Cards (`MessageCard`) — One Surface Per Card**:
   - `verification_result`: Outcome line (`Verified · ₹20 unlocked`, `Another check needed`, `Proof rejected`), restrained rectangular seal (`animate-stamp-pop`), reason immediately below, numeric `Proof score` meter (`85-point verification threshold`, or `"Proof score unavailable"` on dHash early reject), and `<details>` (`View 5 checks`) expanded on latest receipt and collapsed on older cards.
   - `diagnosis`: `18px` display title, plain observation, `Recommended approach` ruled row, and expandable `Pattern details`.
   - `first_step`: Goal heading, summary, `Play brief` audio player (keyboard-seekable, `44px` play/pause), 3 timed steps (step 1 weighted), and `Read brief` script toggle.
   - `downscale`: Struck original goal, smaller goal heading, `If verified` split (`₹10 unlock` + `₹10 to buffer` or `No rollover`), primary `Accept smaller goal` / secondary `Keep original`, locked via `payload.accepted` or vault envelope (`downscaleAccepted` / non-`locked`).
   - `proof_request`: Left indigo border focus accent; follow-up puts exact question first with inline input + `44px` Voice + `44px` Reply; retake puts framing instruction first with `Take photo` / `Upload photo`.
   - `recalibrate`: `"Let's make the next step easier"`, daily budget shift row, primary `"Try the smaller target"`, `"Change coaching style"` (inline 4-style picker), and `"Keep current plan"`.
4. **Bottom Composer (`ChatComposer`)**:
   - Shows `Proof for: <Goal> (₹...)` when funded, multi-goal selector when `> 1` funded goal, or `"Today's envelope is settled. No funded goal left today."` while disabling proof actions and keeping PDF starter, mic (`Record` / `Stop` / `Cancel` / `Transcribing…`), and text chat active. `44×44px` control targets.
5. **Drawers**:
   - **Vault Ledger & Goals (`VaultDrawer`)**: Plan summary + 10-day segments, active goals (`No stake today` when unfunded), envelopes (`Buffer · still locked`), and ledger grouped by IST date with expandable SHA-256 `Receipt hash`.
   - **Verified notes (`ProgressDrawer`)**: Searchable cards with 2-line preview, `Read full note` toggle, and distinct loading / no-match / empty states.

## 5. Motion & Accessibility Rules

- Animate only `transform` and `opacity` (no `transition: all`, no `width`/`height`/`top`/`left` transitions).
- Timings: `160ms` message enter, `180ms` stamp pop, `220ms` drawer slide (`cubic-bezier(0.2, 0.8, 0.2, 1)`), disabled under `@media (prefers-reduced-motion: reduce)`.
- WCAG 2.2 AA: `>= 4.5:1` text contrast, `>= 3:1` control outlines, `44×44px` targets, unrestricted zoom, `2px` `:focus-visible` outlines, dialog focus management with Escape & focus restoration, `aria-live="polite"` chat stream & pending status.

## 6. End-to-End Localization, Opening the Passbook Splash & Error Mapping

- **UI Dictionary (`apps/web/src/lib/i18n.ts`)**: Single `EN_UI_LABELS` dictionary covers every visible label, button, status, error, theme option, Bhai copy, and `aria-label`. Non-English sessions translate deduplicated labels in one `POST /api/v1/translate/ui` call (with retry backoff) and cache per language in memory + `localStorage` (`pakkakar_ui_labels_v3_<lang>`).
- **Opening the Passbook Splash Gate**: Bundles `hi-IN` and `en-IN` critical boot/recovery strings so cold boot shows the `Pakkaकर` + mini Bhai lockup, waking Bhai (`88px`), and native `Opening your passbook…` (`आपका पासबुक खुल रहा है…`) immediately, switches once after `~8s` to `Still connecting. The server may be waking up.`, and falls back to sleepy Bhai + localized Retry on failure (never raw English parser errors).
- **Error Code Mapping (`localizeAppError`)**: Deterministic API error codes map to localized UI strings (`VALIDATION_FAILED`, `NOT_FOUND`, `INVALID_STATE`, `DUPLICATE_RESOURCE`, `RATE_LIMITED`, `SARVAM_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`, `INTERNAL_ERROR`), preventing raw backend/network English errors from leaking in non-English UI.
- **Atomic Language Switch**: Changing the header language opens a blocking status overlay with waking Bhai over the existing chat in the old language while fetching target `UiLabels`, translating non-matching messages/card/suggestion strings grouped by `message.language` via `/api/v1/translate` (skipping IDs/enums/URLs), and persisting `POST /api/v1/sessions/:id/language` before swapping UI and history atomically.
