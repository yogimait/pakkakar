# PakkaKar UI Refinement v4 — Mobile Responsive Overhaul

**Owner:** Vidhit (UI only — `apps/web/**`, `docs/vidhit-changes/**`)

## Mobile Pain Points Fixed
1. **Header wrapping on phones (`320px–390px`):** Language `<select>` and utility buttons risked wrapping onto a second line and eating vertical height.
2. **Hero Mission & Bhai hidden on phones:** On `< xl`, the jewel Mission hero, countdown dial, and interactive `onDark` Bhai only lived in the desktop center pane (and Bhai was hidden inside the compact drawer).
3. **iOS input auto-zoom:** Composer textarea, proof follow-up input, and progress search input used `<16px` text, which triggers Safari zoom on focus.
4. **Tight drawer & card ergonomics:** Drawers needed safe-area bottom padding, `Send proof photo` needed full-width thumb reach, `CameraCaptureModal` fits better as a native bottom sheet on mobile, and proof follow-up controls needed clean narrow-screen wrapping.

## Key Changes
- **`VaultHeader.tsx`:** Fits `Pakkaकर`, native language picker (`max-w-[92px] sm:max-w-[126px]`), `Theme`, `Vault`, and `Notes` (`44×44px` icon targets on `< sm`, labeled on `sm+`) cleanly on **one single row** at `390px`. Compact balance strip stays tight (`px-3 py-1.5 text-[11.5px]`).
- **`PakkaKarApp.tsx`:** Upgraded mobile quick-trigger bar (`xl:hidden`) so `todaysChecklist` renders as a sleek high-contrast jewel pill with live countdown clock + `done/total` right beside the truncated workspace switcher. Zero extra chrome bloat.
- **`ExecutionPane.tsx`:** Responsive Hero Jewel card (`p-5 sm:p-9`, `38px` mobile stake hero), compact `112px` radial countdown dial on phones, **interactive `onDark` Bhai visible inside mobile drawer too** (`size={54}`), full-width thumb-friendly `Send proof photo` button, safe-area padding.
- **`ChatStream.tsx`:** Mobile empty state uses the signature dark jewel spotlight card with **interactive `onDark` `Bhai` (`68px`)** so phone users experience the full flip-leap hero immediately on load!
- **`ChatComposer.tsx`, `MessageCard.tsx`, `ProgressDrawer.tsx`:** `text-[16px] sm:text-[14/15px]` on editable inputs/textarea (stops iOS auto-zoom), crisp mobile card padding (`p-4 sm:p-5`), stacked/wrapped narrow-screen proof buttons, safe-area bottom insets on all drawers and composer.
- **`CameraCaptureModal.tsx`:** Native bottom-sheet presentation on phones (`items-end rounded-t-3xl`), centered modal on desktop.
- **`WorkspaceSidebar.tsx` / `VaultDrawer.tsx`:** `pb-[max(1rem,env(safe-area-inset-bottom))]` safe-area footing, clean `w-[min(100vw,360px)]` drawer widths preventing overflow even at `320px`.

## Unchanged Scope
- Zero backend, API, `apps/web/src/lib/**`, or existing `docs/**` edits.
- All E2E selectors, `44×44px` targets, focus traps, and `scrollWidth <= innerWidth` invariants preserved.
- Did NOT run `next build` to avoid overwriting `.next/` while the user's `next dev` server is running.
