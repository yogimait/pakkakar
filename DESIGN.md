# PakkaKar Design System

## 1. Visual Direction

**Concept:** Warm-neutral mobile-first accountability chat ("WhatsApp meets GPay"). Trustworthy, calm, tactile ledger clarity on paper-warm surfaces—never dark gambling UI or decorative clutter.

**Viewport & Shell:**
- Mobile-first single-column app shell: `100dvh` height, `max-width: 480px` centered on desktop over a warm stone outer canvas (`--bg-desktop`), full width edge-to-edge on viewports `<= 480px`.
- Internal scroll restricted to the chat message stream and slide-over drawers; top vault strip and bottom composer stay pinned.
- `overflow-x: clip` on `html` and `body`.

## 2. Color Tokens (`:root`)

| Token | Hex | Role |
|---|---|---|
| `--bg-desktop` | `#EAE3D5` | Outer desktop viewport surround |
| `--bg-canvas` | `#F8F4EC` | Main chat stream canvas |
| `--bg-surface` | `#FFFFFF` | Cards, assistant bubbles, drawers, header |
| `--bg-subtle` | `#EFE9DD` | Secondary pills, demo strip, input well |
| `--bg-user-bubble` | `#E4EFE9` | User chat bubble (soft sage-cream) |
| `--border-hairline` | `#E2DACB` | Card and header dividers |
| `--border-strong` | `#C9BFA9` | Focus / interactive borders |
| `--ink-primary` | `#181613` | Primary copy and rupee amounts |
| `--ink-secondary` | `#575046` | Supporting copy, metadata, timestamps |
| `--ink-muted` | `#7A7164` | Subtle placeholders and secondary labels |
| `--accent-primary` | `#155778` | Primary buttons, focus rings, active tabs |
| `--accent-primary-hover` | `#10445E` | Primary button hover state |
| `--accent-soft` | `#E6F0F5` | Selected pill / active highlight wash |
| `--state-verified` | `#157A4C` | Verified stamp, unlocked reward, passed steps |
| `--state-verified-bg` | `#E8F5EE` | Verified badge and reward pill surface |
| `--state-warn` | `#9A5B13` | Borderline clarify / downscale / buffer |
| `--state-warn-bg` | `#FDF2E2` | Clarify / downscale badge surface |
| `--state-danger` | `#B82828` | Rejected stamp, forfeited amount, failed steps |
| `--state-danger-bg` | `#FDECEC` | Rejected badge surface |

## 3. Typography

- **Primary UI Stack:** `'Plus Jakarta Sans', 'Segoe UI', 'Nirmala UI', 'Noto Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif` (system/self-hosted fallback ensures zero build-time network reliance and full Indic glyph support across all 10 languages).
- **Monospace Stack:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for hash chains and verification telemetry keys.
- **Scale:**
  - Vault Rupee Figures: `15px`–`18px`, weight `700`, `font-variant-numeric: tabular-nums`.
  - Card Title: `15px`, weight `600`, line-height `1.35`.
  - Body / Chat Message: `14.5px`, weight `400`, line-height `1.5`.
  - Secondary / Step Detail: `13px`, weight `400`–`500`, line-height `1.45`.
  - Micro Labels / Timestamps / Hashes: `11.5px`–`12px`, weight `500`, sentence case (no tracked uppercase spam).

## 4. Component Anatomy

1. **Sticky Top Vault Strip (`VaultHeader`)**:
   - Row 1: Brand mark ("PakkaKar"), Language selector (10 Indian languages + English in native script), Drawer triggers (`Vault`, `Notes`).
   - Row 2: Compact 4-metric balance bar (`Locked`, `Unlocked`, `Forfeited`, `Streak`) with semantic colors and tabular rupee values.
   - Row 3 (collapsible): "Try Live Demo" horizontal quick-preset bar displaying the 4 judge scenarios.
2. **Chat Stream (`ChatStream`)**:
   - User bubbles right-aligned (`--bg-user-bubble`), assistant bubbles left-aligned (`--bg-surface` with hairline border).
   - Inline structured cards (`cardType`) anchored inside assistant message groups; never nested double-cards.
   - Cold-start progress indicator rendered inside a pending assistant bubble with sequential step ticks.
3. **6 Inline Interactive Card Layouts**:
   - `diagnosis`: Pattern badge, confidence %, summary, and highlighted "Daily approach" callout.
   - `first_step`: Goal header + duration chip, extracted summary, 3 numbered timed micro-steps, inline audio player, expandable script.
   - `downscale`: Overload indicator, struck original goal -> highlighted mini-goal, ₹10 unlock + ₹10 buffer split, Accept / Keep full goal buttons.
   - `proof_request`: Mode-aware (`followup` shows question + inline text answer + voice recorder; `retake` shows instruction + photo/camera retake upload).
   - `verification_result`: Verdict stamp (`Verified +₹20`, `Partial +₹10`, `Borderline`, `Rejected`), Prism confidence bar (`0–100%`), reason, 5-step pipeline checklist (`dhash`, `clef`, `document_ai`, `followup`, `prism`).
   - `recalibrate`: Consecutive misses summary, budget shift (`current -> suggested`), and single-tap option buttons (`shrink_goal`, `update_diagnosis`, `keep_going`).
4. **Bottom Composer (`ChatComposer`)**:
   - Multi-goal selector pill bar when `> 1` active goal exists.
   - Attachment popover (`Camera photo`, `Upload image`, `Upload PDF`), Voice Mic toggle (Saaras v4 transcription), auto-resizing text input, Send button.
5. **Slide-Over Drawers**:
   - **Drawer 1 (Vault & Goals):** Deposit summary, active goals + quick goal creator, daily/buffer envelopes with status chips, hash-chained ledger entries.
   - **Drawer 2 (Progress Vault):** Debounced search input + extracted note cards with title, language tag, and timestamp.

## 5. Motion & Accessibility Rules

- Animate only `transform` and `opacity` (no `transition: all`, no `width`/`height`/`top`/`left` transitions).
- Micro-enter duration: `180ms cubic-bezier(0.2, 0.8, 0.2, 1)`; drawer slide: `220ms cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Respect `@media (prefers-reduced-motion: reduce)` by disabling entrance and spinner animations.
- Every interactive control provides visible `:focus-visible` outlines (`2px solid var(--accent-primary)`), `>= 44px` or comfortable touch targets, explicit `aria-label`s, and `aria-live="polite"` on the chat stream and cold-start status block.
