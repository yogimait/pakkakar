# PakkaKar Design System ("Mission Control Bento + Bhai Co-pilot")

## 1. Visual Direction & Architecture

**Direction:** **Mission Control Bento + Docked Bhai Co-pilot** — replaces the generic 3-column chatbot template with a dedicated anti-procrastination ritual instrument inspired by **Opal**, **Sunsama**, **Amie**, **Things 3**, and Indian passbook stationery.

- **Center stage = Mission, not chat bubbles:** When a goal is active, the primary viewport is dominated by an asymmetric **Bento Mission Control Board**: a high-contrast dark jewel **Hero Deadline & Stake Card** (radial SVG countdown dial + giant tabular `₹` stake + reactive Bhai + primary `Send proof photo` CTA), **Today's Execution Checklist**, **Semicircular Practicality Arc Gauge**, **10-Day Digital Passbook Ticket** (perforated dashed rule + 10 visual day-stamp slots), and **Quick Coach Actions**.
- **Onboarding = Ritual Setup Studio:** Before a goal is locked, the center stage hosts a dramatic jewel **Bhai Spotlight Hero**, 3-step protocol preview (`01` → `02` → `03`), empty checklist & disabled proof action, and editable starter chips.
- **Chat = Docked Co-pilot:** Bhai Coach sits in a dedicated right co-pilot rail (`376–408px` on `xl+`, full viewport on mobile/tablet) with all 7 inline cards, suggestion pills, and floating elevated composer dock.

**Responsive Shell (`h-dvh`):**
- **Desktop (`>= 1280px`):** Single toolbar `<header>` (with live unlocked `₹` pill + `2px` integrated bottom ledger bar) above 3 panes: `248px` Left Portfolio Rail (`WorkspaceSidebar`) | `flex-1` Center Bento Mission Control Board (`ExecutionPane`) | `376–408px` Right Docked Bhai Coach Co-pilot (`<main>` + `<footer>`).
- **Tablet/Laptop (`1024–1279px`):** Left Portfolio Rail + full-width Coach stream; Mission Control opens via drawer trigger.
- **Mobile (`< 1024px`):** Slim header, single-line compact balance strip, drawer trigger pills for Portfolio and Bento Mission Control, full-width Coach stream + floating composer.

## 2. Color Tokens & Hero Jewel Identity (6 Modes, WCAG 2.2 AA)

| Mode | Canvas / rail / surface | Ink / accent / on-accent | Hero Jewel (`bg` → `end`) / active ring / done ring |
|---|---|---|---|
| Passbook light | `#F6F4EF` / `#EFECE4` / `#FFFFFF` | `#161513` / `#1B3166` / `#FFFFFF` | `#111C36` → `#1E3363` / `#F4BE4F` / `#4AE3A4` |
| Passbook dark | `#0D1016` / `#090C11` / `#141923` | `#F5F3EE` / `#93B3FF` / `#0D1220` | `#162344` → `#0F172D` / `#F4BE4F` / `#5DE3A8` |
| Focus light | `#F3F2EE` / `#EAE9E2` / `#FDFCFA` | `#1C241C` / `#264D38` / `#FFFFFF` | `#172E22` → `#244734` / `#E8BE6C` / `#7BE0A7` |
| Focus dark | `#131915` / `#0F1411` / `#1B241F` | `#EDF4EE` / `#9BCDAD` / `#141C17` | `#1E3528` → `#132119` / `#E8C279` / `#84DBA6` |
| Library light (latte) | `#F3E9DD` / `#E9DCCB` / `#FCF7EF` | `#281C15` / `#6F4E37` / `#FFFFFF` | `#2E1D14` → `#4A3022` / `#E8B06D` / `#78D69F` |
| Library dark (espresso) | `#1B1410` / `#140F0C` / `#241A14` | `#F5E9DC` / `#D9A066` / `#1E140F` | `#3B261A` → `#22160F` / `#E7B373` / `#8FD3A8` |

## 3. Typography (Self-Hosted Offline Stack)

- **Display Serif (`--font-display`):** `@fontsource/source-serif-4` (`600`) for hero `₹` stake, goal titles, onboarding headline, gauge readouts, wordmark, and card headings.
- **Interface Sans (`--font-ui`):** `@fontsource/ibm-plex-sans` (`400`, `500`, `600`) + per-script Noto Sans fallbacks for clean rendering across all 11 supported languages.
- **Monospace (`--font-mono`):** Strictly for live countdown clocks, SHA-256 hashes, protocol numbers, and `PK-...` receipt codes.
- **Tabular Figures:** Applied to every rupee amount, timer, fraction, score, and timestamp.

## 4. Signature Components

- **Hero Deadline & Stake Card (`.mission-hero-surface`):** Dark jewel gradient tile with radial spotlight glow, `148px` SVG `CountdownDial` (`--hero-ring-active` amber, `--hero-ring-urgent` coral `<2h`, `--hero-ring-done` emerald settled), living interactive `Bhai`, giant `₹` stake hero, and primary `Send proof photo` CTA.
- **Practicality Arc Gauge (`PracticalityGauge`):** Precision SVG semicircular arc meter (`0–100%`).
- **10-Day Digital Passbook Ticket:** Visual 10-slot stamp strip, dashed perforated divider, tabular balance trio, `Notes` / `Vault` triggers.
- **Interactive Bhai Mascot (`Bahi.tsx`):** Preserves folded cloth tab silhouette & all 11 states with cloth highlight sheen, inner fold crease shadow, pointer-tracking eyes & tilt (`interactive`), tap squash-bounce & wink, idle blink, animated equalizer bars (`listening` / `speaking`), state halo (`showAura`), and celebration sparkles. Strictly disabled under `focus` mood and `prefers-reduced-motion`.
- **Single-Surface Cards (`MessageCard.tsx`):** All 7 cards flattened with hairline dividers instead of nested boxes; `verification_result` includes an **80% threshold marker notch** on the proof score bar.

## 5. Accessibility & Contracts

- WCAG 2.2 AA contrast, `44×44px` minimum primary touch targets, unrestricted zoom, `2px` `:focus-visible` outlines, dialog focus traps + Escape restoration, `aria-live="polite"` updates.
- All E2E semantic landmarks (`<header>`, `<aside>` #1 portfolio rail, `<aside>` #2 mission board with `role="region"` checklist & live countdown, `<main>` coach stream, `<footer>` composer with zero `rounded-full` buttons) preserved intact.
- Complete 11-language localization (`POST /api/v1/translate/ui`, canonical source sync, atomic switch overlay) untouched.
