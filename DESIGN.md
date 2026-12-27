# PakkaKar Design System ("Passbook Ledger")

## 1. Visual Direction, Stitch Concepts & Design Research

**Direction:** **Passbook Ledger** — synthesizes the Stitch concepts (**Niyam Passbook**, **Kagaz Studio**, **Dastavez Modern**, **Vault Ledger & Goals**) with the product research in `docs/Design-Research.md`. Warm paper surfaces, quiet ink-indigo primary accents, thin `1px` rules, tabular rupee alignment, and a restrained verification receipt seal—built to feel like a calm Indian study companion and ledger, never a dark gambling UI or noisy chatbot.

**Stitch MCP Reference (`PakkaKar Mobile Accountability Redesign`, Project `3791390151067423629`):**
- `009a5e17c1084dc0be8fc639ad6ef659` (**Niyam Passbook Chat**): passbook balance strip, dashed receipt dividers, 5-step audit list.
- `5d4ad5cc421c41a8a5e8dffd6af786c4` (**Kagaz Studio**): composer target-goal pill, clean inline audio brief player.
- `3f3b7e2267ce48d29c99dcee0692f8eb` (**Dastavez Modern**): ink-indigo trust anchor (`#1D3557` / `#243D73`) and segmented ledger bar in header.
- `674367f3af994b81b682c9a2f19282bb` (**Vault Ledger & Goals**): 10-day segmented progress bar, stamped envelope chips, SHA-256 hash chain drill-down.

**Viewport & Responsive Shell:**
- Edge-to-edge full width on mobile (`< 768px`), `100dvh` height, `env(safe-area-inset-bottom)` composer padding, unrestricted pinch-zoom.
- Roomy `max-width: 760px` centered column on desktop (`>= 768px`) over `--bg-desktop` (`#EAE3D7`), `~64ch` reading measure on messages.
- Side drawers open full-width sheet on mobile and `max-width: 420px` on `>= 768px`.
- `overflow-x: clip` on `html` and `body`.

## 2. Color Tokens (`:root`, WCAG 2.2 AA Checked)

| Token | Hex | Contrast / Role |
|---|---|---|
| `--bg-desktop` | `#EAE3D7` | Quiet warm surround on desktop |
| `--bg-canvas` | `#F7F3EA` | Warm paper chat canvas |
| `--bg-surface` | `#FFFCF7` | Active cards, assistant bubbles, drawers, sticky header |
| `--bg-subtle` | `#ECE5D8` | Secondary panels and segmented meter tracks |
| `--bg-user-bubble` | `#E4E9F2` | Soft ink-blue wash for user bubbles |
| `--border-user-bubble` | `#C5D1E3` | User bubble hairline border |
| `--border-hairline` | `#DED4C3` | Decorative 1px structural rules |
| `--border-strong` | `#8E7F70` | Interactive control outlines (`>= 3.09:1` on paper/canvas/subtle) |
| `--ink-primary` | `#222018` | Primary ink (`14.73:1` on canvas) |
| `--ink-secondary` | `#5E5650` | Secondary prose (`6.49:1` on canvas) |
| `--ink-muted` | `#6D6258` | Muted metadata & timestamps (`5.36:1` on canvas) |
| `--accent-primary` | `#243D73` | Ink indigo primary actions & focus ring (`10.55:1` with white) |
| `--accent-primary-hover` | `#1D305C` | Primary hover state |
| `--accent-soft` | `#EAF0FC` | Selected fill (`9.23:1` with `--accent-primary`) |
| `--state-verified` | `#1F6845` | Verified seal & unlocked balances (`5.80:1` on wash) |
| `--state-verified-bg` | `#E6F1E8` | Verified wash |
| `--state-warn` | `#815313` | Clarify, downscale, streak & buffer (`5.74:1` on wash) |
| `--state-warn-bg` | `#F8EEDB` | Clarify / buffer wash |
| `--state-danger` | `#96332C` | Rejected stamp & forfeited balances (`6.37:1` on wash) |
| `--state-danger-bg` | `#F8EAE5` | Rejected wash |

## 3. Typography (Self-Hosted Offline Stack)

- **Display Serif (`--font-display`):** Self-hosted `@fontsource/source-serif-4` (`600`) with `Georgia`, `'Nirmala UI'`, `'Noto Sans Devanagari'`, serif fallback for first-run headline (`28px` mobile / `32px` desktop), wordmark, card titles (`18px`), and drawer headings.
- **Interface Sans (`--font-ui`):** Self-hosted `@fontsource/ibm-plex-sans` (`400`, `500`, `600`) with `'Segoe UI'`, `'Nirmala UI'`, and per-script Noto Sans fallbacks (Devanagari, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Gurmukhi, Oriya) for zero build-time network reliance and clean Indic rendering (`15px`–`16px` body, `1.58–1.6` line-height).
- **Monospace (`--font-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` strictly for expanded SHA-256 ledger hashes and receipt reference codes (`Ref: PK-...`).
- **Tabular Figures:** All rupee balances (`₹`), scores, durations, and `<time>` stamps use `font-variant-numeric: tabular-nums`.

## 4. Component Anatomy

1. **Sticky Header (`VaultHeader`)**:
   - Row 1: `PakkaKar` wordmark (`Source Serif 4`), 11-language switcher (`hi-IN`..`od-IN`, `en-IN`, native language names only, updates `<html lang>`), `Vault`, and `Notes` (`44px` minimum height, wraps cleanly on narrow screens).
   - Row 2 (`Simulated vault`): `Unlocked` as primary `24px` tabular anchor, quieter `Locked` / `Forfeited` values, plain `N-day streak` text when `streak > 0` (neutral `—` placeholders during boot), and thin `3px` segmented ledger progress track.
2. **Chat Stream (`ChatStream`)**:
   - First-run card: `Source Serif 4` headline *"What's one thing you want to finish today?"* + two editable prefill chips (`Read 10 pages`, `Clear my desk`).
   - Message grouping: consecutive turns grouped by sender; `PakkaKar` label on first assistant item only; `<time>` at end of each group.
   - Smart scroll: auto-scrolls only when near bottom; shows `"New message"` jump pill when reading history.
   - Honest pending row: single `aria-busy="true"` status row without fake checkmarks.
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

## 6. End-to-End Localization & No-English-Flash Gate

- **UI Dictionary (`apps/web/src/lib/i18n.ts`)**: Single `EN_UI_LABELS` dictionary covers every visible label, button, status, error, and `aria-label`. Non-English sessions translate chunks of 25 strings in parallel via `POST /api/v1/translate` (`sourceLanguage: 'en-IN'`) and cache per language in memory + `localStorage` (`pakkakar_ui_labels_v1_<lang>`).
- **Boot Splash Gate**: Before rendering header, stream, or composer for a non-`en-IN` language without cached labels, `PakkaKarApp` shows a centered warm-paper splash with spinner and native language name only (zero English text); failed translation renders native retry controls.
- **Atomic Language Switch**: Changing the header language opens a blocking status overlay over the existing chat in the old language while fetching target `UiLabels`, translating non-matching messages/card strings grouped by `message.language` via `/api/v1/translate` (skipping IDs/enums/URLs), and persisting `POST /api/v1/sessions/:id/language` before swapping UI and history atomically.
