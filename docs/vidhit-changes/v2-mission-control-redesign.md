# PakkaKar UI Redesign v2 — Mission Control Bento + Bhai Co-pilot

**Owner:** Vidhit (UI only — `apps/web/**`, `DESIGN.md`, `docs/vidhit-changes/**`)  
**Supersedes:** v1 layout order in `ui-redesign-plan.md` (retains v1 tokens, interactive Bhai mascot, flattened cards, and zero-border philosophy).

## Why v1 Still Felt Like a Chatbot

Even after flattening borders and refining typography, v1 kept the classic ChatGPT template: left sidebar of threads, wide center chat feed, and right inspector. Users experienced PakkaKar as a messaging app instead of a high-stakes daily anti-procrastination instrument.

## Research Findings Applied

- **Sunsama:** Structured daily planning ritual with explicit realism/time checks lowers initiation paralysis.
- **Amie:** Tactile, fast, visually light mission surfaces make opening the workspace inviting.
- **Opal:** High-contrast dark focal instrument card creates immediate focus urgency and stakes clarity.
- **Post-Chat Agentic Workspaces (Cursor / Replit / Bento Dashboards):** Primary viewport belongs to the live operational canvas (countdown dial, stake at risk, execution checklist, precision gauges, passbook stamps). Chat moves into a docked co-pilot panel for dialogue, coaching cards, proof follow-ups, and interventions.

## Structural Restructuring

### Desktop (`>= 1280px`)
1. **Left Portfolio Rail (`WorkspaceSidebar`, `244px`):** Commitment portfolio with interactive Bhai stage + status dot + `Ask Bhai` tray, `+ New goal session` CTA, goal mission tiles with progress micro-bars & live countdowns, and anchored **Global Wallet** dock.
2. **Center Hero Stage (`ExecutionPane` → Bento Mission Control Board, `flex-1`):**
   - **Active goal state:**
     - **Hero Stake & Deadline Dial (dark jewel card):** Sculpted SVG circular countdown ring ticking toward 03:00 AM IST, giant tabular `₹20` stake readout, serif goal title, living reactive **Bhai (`68px`)**, and primary **`Send proof photo`** CTA.
     - **Today's Execution Checklist Card:** Progress ratio (`done/total`), horizontal fill meter, clean hairline-divided mission rows with status icons and proof requirements.
     - **Practicality Arc Gauge Card:** Sculpted SVG semicircular gauge displaying the practicality score (`0–100%`) with clean scale markers.
     - **10-Day Digital Passbook Ticket:** Perforated dashed divider, 10 visual day-stamp slots (verified/locked/upcoming), tabular `Unlocked` / `Locked` / `Forfeited` figures, streak indicator, and direct Vault Ledger / Verified Notes actions.
     - **Quick Coach Actions Row:** One-tap pills that prefill the Coach composer (`Help me start`, `Make goal smaller`, proof guidance).
   - **Onboarding state (no locked goal yet):**
     - Dramatic **Ritual Setup Studio**: dark jewel **Bhai Spotlight Hero** (`84px` interactive companion), clean **3-step protocol strip** (`01` → `02` → `03`), locked `₹200` escrow summary ticket, empty checklist state, and editable starter chips.
3. **Right Docked Co-pilot (`Bhai Coach`, `380–408px`):**
   - Dedicated slim Coach header with live indicator dot.
   - Scrollable stream (`<main>`) rendering all 7 rich inline cards (`diagnosis`, `practicality`, `first_step`, `downscale`, `proof_request`, `verification_result`, `recalibrate`), suggestion pills, and traveling shimmer pending state.
   - Floating elevated composer dock (`<footer>`).

### Mobile & Tablet (`< 1280px`)
- Compact top toolbar + sleek single-line balance readout + accessible drawer triggers (`goalSessions` and `todaysChecklist`) that open the upgraded Portfolio drawer and Bento Mission Control drawer cleanly with zero horizontal overflow.

## Color Identity Upgrade

Introduces dedicated **Hero Jewel Tokens** (`--hero-bg`, `--hero-bg-end`, `--hero-ink`, `--hero-muted`, `--hero-border`, `--hero-ring-track`, `--hero-ring-active`, `--hero-ring-urgent`, `--hero-cta-bg`, `--hero-cta-ink`) across all 6 mood × brightness palettes:

- **Passbook Light (default):** Crisp warm alabaster (`#f6f4ef`), pure white Bento tiles (`#ffffff`), **deep midnight-indigo jewel hero (`#111c36` → `#1f3362`)** with warm amber-gold countdown ring (`#f4b942`), vibrant emerald verified glow (`#45e0a2`), and crisp vermilion urgency (`#ff715b`).
- **Passbook Dark:** Deep velvet obsidian (`#0c0f15`), sleek `#141923` Bento tiles, deep sapphire-slate hero (`#162344` → `#0f1830`), luminous sky-indigo accent (`#8fb0ff`).
- **Focus Light/Dark & Library Light/Dark:** Preserve exact required `--bg-canvas` hexes (`#f3f2ee`, `#f3e9dd`, `#1b1410`) and WCAG 2.2 AA contrast while adding matching Botanical Forest and Roasted Espresso jewel hero cards.

## Compatibility & Unchanged Scope
- Zero changes to `apps/api/**`, database schema, `apps/web/src/lib/**`, or existing `docs/**` files.
- Preserves all E2E semantic landmarks (`<header>`, `<aside>` #1 portfolio rail with live status line, `<aside>` #2 mission board with `role="region"` checklist & ticking clock, `<main>` coach stream, `<footer>` composer with zero `rounded-full` buttons, focus traps, Escape handlers, 44px touch targets, reduced-motion suppression).
