# PakkaKar Design System ("Quiet Luxury Passbook")

## 1. Visual Direction & Design Principles

**Direction:** **Quiet Luxury Agentic Workspace + Interactive Bhai Companion** — evolves the Passbook Ledger foundation into a calm, borderless 3-pane productivity workspace (Linear / Things 3 / Craft clarity with warm stationery tactility).

- **Tonal layering over box soup:** Full-height recessed side rails (`--bg-rail`), open reading canvas (`--bg-canvas`), elevated action cards (`--bg-elevated`), and whisper hairlines (`--border-hairline`, `--border-subtle`) replace nested 4-sided borders.
- **Zero redundant desktop chrome:** Desktop top bar is a single sleek toolbar (`~56px`) with a `2px` integrated ledger progress line along its bottom edge. Balance figures live cleanly in the left Global Wallet dock and right Session Vault footer (and in a compact single-line strip strictly below `xl` viewports).
- **Agentic feel:** Live state dot beside Bhai, traveling top shimmer beam on pending work, smooth top/bottom scroll edge fade masks, floating elevated translucent composer dock, and interactive cursor-tracking Bhai companion.

**Responsive Shell:**
- **Desktop (`>= 1280px`):** Full-viewport `h-dvh` 3-pane workspace — `258px` left rail (`WorkspaceSidebar`), open fluid center column (`max-w-[680px]` content measure), `288px` right inspector (`ExecutionPane`).
- **Laptop (`1024–1279px`):** Left rail + open center column; right inspector collapses into accessible drawer.
- **Mobile/Tablet (`< 1024px`):** Single `100dvh` open column, compact single-line balance strip, sleek drawer trigger pills, `env(safe-area-inset-bottom)` floating composer padding.
- Drawers slide over with subtle blurred backdrops (`max-w-[432px]` on `>= 768px`, full sheet on mobile).

## 2. Color Tokens & Themes (6 Mood/Brightness Modes, WCAG 2.2 AA)

Three moods (**Passbook** default, **Focus**, **Library**) × three brightness settings (**System** default, **Light**, **Dark**), applied pre-paint via `THEME_PREPAINT_SCRIPT` and persisted in `localStorage`.

| Mode | Canvas / rail / surface | Ink / accent / on-accent | Verified / warn / danger | Mascot cloth / fold / stitch |
|---|---|---|---|---|
| Passbook light | `#F8F5EF` / `#F1ECE2` / `#FFFDFA` | `#1C1B16` / `#1F3564` / `#FFFFFF` | `#1B6543` / `#835112` / `#942E29` | `#1F3564` / `#F5E6C9` / `#B15143` |
| Passbook dark | `#12151D` / `#0D1017` / `#1A1F2B` | `#F4F1EA` / `#A8C0FF` / `#111520` | `#88D8A9` / `#F0C882` / `#FFA69C` | `#A8C0FF` / `#E2E9FC` / `#CC7464` |
| Focus light | `#F3F2EE` / `#EBEAE4` / `#FBFAF7` | `#20261E` / `#2F5842` / `#FFFFFF` | `#1F6043` / `#7D5218` / `#8F332C` | `#2F5842` / `#D7E6DB` / `#965A46` |
| Focus dark | `#151B17` / `#101613` / `#1E2822` | `#EDF4EE` / `#9BCDAD` / `#141C17` | `#8AD7AA` / `#F0C783` / `#FFAAA0` | `#9BCDAD` / `#D2EADB` / `#B37A5B` |
| Library light (latte) | `#F3E9DD` / `#EBDFD0` / `#FBF5EC` | `#281C15` / `#6F4E37` / `#FFFFFF` | `#2B684C` / `#8A5A1F` / `#9B3A2E` | `#6F4E37` / `#EBD8C2` / `#AA5831` |
| Library dark (espresso) | `#1B1410` / `#150F0C` / `#241A14` | `#F5E9DC` / `#D9A066` / `#1E140F` | `#8FD3A8` / `#E8C07A` / `#FFA79C` | `#D9A066` / `#F2DFC8` / `#BC6B3F` |

Shared semantic tokens across all modes: `--bg-elevated`, `--bg-hover`, `--border-hairline`, `--border-subtle`, `--border-strong`, `--accent-gold`, `--mascot-glow`, `--shadow-card`, `--shadow-pill`, `--shadow-composer`, `--shadow-overlay`.

## 3. Typography (Self-Hosted Offline Stack)

- **Display Serif (`--font-display`):** Self-hosted `@fontsource/source-serif-4` (`600`) with `Georgia`, `'Nirmala UI'`, `'Noto Sans Devanagari'`, serif fallback. Used for empty-state hero (`30px`–`38px`, `-0.02em`), wordmark, card titles (`20px`–`21px`), and drawer headers.
- **Interface Sans (`--font-ui`):** Self-hosted `@fontsource/ibm-plex-sans` (`400`, `500`, `600`) with per-script Noto Sans fallbacks for clean Indic rendering across all 11 languages.
- **Monospace (`--font-mono`):** Used strictly for live countdown clocks, SHA-256 ledger hashes, and receipt reference codes.
- **Tabular Figures:** All rupee amounts, countdown timers, scores, and timestamps use `font-variant-numeric: tabular-nums`.

## 4. Component Anatomy

1. **Top Toolbar (`VaultHeader`)**: Single sleek row with `Pakkaकर` + mini Bhai wordmark, active goal title (`>= lg`), 11-language selector, `AppearancePopover` (with mood swatch dots), `Vault`, and `Notes`. Bottom edge carries a `2px` proportional ledger bar. Compact balance micro-strip renders strictly below `xl`.
2. **Left Rail (`WorkspaceSidebar`)**: Interactive `Bhai` companion stage (`46px`, cursor-tracking eyes, poke bounce, ambient state aura, live status dot) + collapsible `"Ask Bhai"` tray, primary `+ New goal session` button, borderless workspace list rows with active left indicator & checklist progress bar, and anchored **Global Wallet** footer dock with 3-segment proportional bar.
3. **Center Column (`ChatStream` + `ChatComposer`)**: Open editorial assistant prose (no bubble boxes), rounded right-aligned user pills, single-surface elevated inline cards, vertical scroll edge fade masks, living `76px` Bhai greeting empty state, floating translucent composer dock (`rounded-[22px]`), and traveling top shimmer on pending status rows.
4. **Right Inspector (`ExecutionPane`)**: Large tabular **3:00 AM IST countdown** hero, active goal + `Practicality %` precision meter, hairline-divided **Today's Checklist** with status icons, `Send proof photo` CTA with funded amount, and anchored **Session Vault** proportional bar + streak + quick links.
5. **7 Inline Cards (`MessageCard`) — One Surface Per Card**:
   - `practicality`: Hero score badge, slim meter, left-ruled summary, hairline-divided checklist preview, or warm counter-proposal strip.
   - `verification_result`: Outcome header, stamp seal, reason, proof score meter with **80% threshold marker notch**, expandable 5-step audit list, and `PK-...` ref.
   - `diagnosis`, `first_step` (with pill `AudioPlayer`), `downscale`, `proof_request`, `recalibrate`: single hairline rules instead of nested boxes.
6. **Drawers, Camera Modal & Splash**: Tonal drawers with blurred backdrops, hairline-divided lists, focus traps, Escape handlers, and frameless **Opening the Passbook** splash (`96px` waking Bhai + ambient glow).

## 5. Interactive Mascot (`Bahi.tsx`)

- Preserves the iconic folded cloth index tab silhouette across all 11 states (`idle`, `greeting`, `listening`, `thinking`, `speaking`, `encouraging`, `celebrating`, `rejected`, `concerned`, `sleepy`, `waking`).
- Adds subtle cloth sheen highlight, inner fold crease shadow, ruled face accent line, periodic idle blink, animated equalizer bars (`listening` / `speaking`), minimalist celebration sparkles, ambient state halo (`showAura`), pointer-tracking eyes + tilt (`interactive`), and playful tap squash-bounce with wink (visual only).
- `data-mood="focus"` and `@media (prefers-reduced-motion: reduce)` strictly disable all decorative animations (`animation: none !important`).

## 6. Accessibility & Localization

- WCAG 2.2 AA contrast (`>= 4.5:1` text, `>= 3:1` control boundaries), `44×44px` minimum primary touch targets, unrestricted pinch-zoom, visible `2px` `:focus-visible` outlines, dialog focus traps with Escape restoration, `aria-live="polite"` stream & status updates.
- Complete 11-language localization (`POST /api/v1/translate/ui`, canonical source sync, atomic swap overlay, native-name selector, localized error codes) preserved untouched.
