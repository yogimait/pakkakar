# PakkaKar UI Refinement v3 — True Minimalism & Expressive Interactive Bhai

**Owner:** Vidhit (UI only — `apps/web/**`, `DESIGN.md`, `docs/vidhit-changes/**`)

## Feedback Addressed
1. **Make it truly minimal:** v2 solved the chatbot layout via the Mission Control Bento structure, but still felt visually busy — repeating Bhai across three panes, layering extra pills, chunky rings, heavy shadows, and duplicate `"Ask Bhai"` rows.
2. **Make Bhai clearly alive and interactive:** v1/v2 mascot motion was too subtle (`±1.9px` eye shift, tiny `2px` breath) to notice at a glance.

## Key Changes

### 1. Radical Decluttering (Linear / Things 3 Calm)
- **Single hero Bhai presence:** Removed duplicate boxed Bhai companion cards from the left rail and extra decorative badges so the eye lands immediately on ONE prominent interactive Bhai centerpiece on the Mission Board (with a clean 1-line live status line preserved in the portfolio rail for context and accessibility).
- **Minimal left Portfolio Rail (`WorkspaceSidebar`):** Pure workspace switcher — primary `+ New goal` action, clean borderless goal titles with slim completion dots/bars and subtle ticking clocks, quiet anchored `Global Wallet` balance footer.
- **Minimal Center Mission Board (`ExecutionPane`):**
  - **Hero tile:** Refined calm midnight surface with razor-thin `4px` radial countdown ring (down from chunky `7px`), crisp `₹` stake, serif goal title, **one** primary action button (`Send proof photo`), and **large `76px` interactive Bhai** (zero pill soup!).
  - **Open Checklist & Unified Summary:** Checklist sits cleanly with subtle icon + right status text (no noisy colored badges behind every row). Practicality `%`, 10-day stamp dots, and Vault balances merge into one serene summary card with quiet `Notes` / `Ledger` links.
  - **Removed redundant bottom prompt pill row** so negative space breathes cleanly.
  - **Minimal Onboarding Stage:** One dramatic hero spotlight tile + clean 1-line protocol caption + quiet empty checklist row (eliminates 3 extra onboarding Bento boxes).
- **Feather-light elevation:** Dialed back shadows to whisper-quiet depth and increased internal breathing room (`p-7`, `gap-5`).

### 2. One Big Signature Interactive Bhai Animation (`Bahi.tsx`)
- **Expanded pointer tracking:** Pupils shift up to `±3.6px`, tab body leans/drifts toward cursor (`±10deg` tilt + `±4px` drift), clearly visible across the viewport.
- **No tiny blink:** Removed subtle eyelid blink; replaced with unmistakable `7px` floating bob + `±5deg` sway and periodic wide cloth-fold breeze flap.
- **Hover reaction:** Scales up (`1.12×`) with attentive round eyes + highlight glint, rosy cheeks, lifted fold, and brightened aura.
- **One unified big click/tap reaction (`bahi-big-leap`):** Full 1.05s choreography — anticipation squash, `-22px` rocket jump with **360° mid-air flip**, double expanding shockwave rings, 4-corner radial star burst, juicy spring landing bounce, big crescent grin, and rosy cheeks.
- **Expressive working states:** Side-to-side pondering glance (`thinking`), tall equalizer bars (`listening`/`speaking`), bold leap (`celebrating`).
- **Accessibility preserved:** `data-mood="focus"` and `prefers-reduced-motion: reduce` strictly suppress all animations (`animation: none !important`).

## Unchanged Scope
- Zero backend, API, `apps/web/src/lib/**`, or existing `docs/**` edits.
- All E2E semantic landmarks and `>= 44px` touch targets preserved.
