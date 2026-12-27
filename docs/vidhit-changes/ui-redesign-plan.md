# PakkaKar UI Redesign Plan — Quiet Luxury Agentic Workspace

**Owner:** Vidhit (UI only — `apps/web/**`, `DESIGN.md`, `docs/vidhit-changes/**`)  
**Scope:** Strictly frontend visual redesign. Zero changes to `apps/api/**`, database schema, API endpoints, request/response contracts, or business logic.

## Diagnosis of the Current UI

Inspecting the current desktop and mobile captures (`docs/screenshots/x-post/*.png`) surfaced five visual issues that hold the product back:

1. **Nested border soup:** Structured cards wrap bordered boxes around bordered checklist rows around bordered pills. Sidebars nest bordered sub-cards inside bordered cards. This reads like a rigid form instead of a calm productivity tool.
2. **Repeated data across three panes:** Unlocked, Locked, Forfeited, and Streak appear simultaneously in the top header strip, the left Global Wallet, and the right Session Vault. The Practicality meter and Today's Checklist appear simultaneously in the center card and the right pane.
3. **Excessive header and mobile chrome:** On desktop, Row 2 of the sticky header consumes ~76px showing balances already visible in both sidebars. On mobile, the stacked header, balance strip, and drawer triggers push the first content card down ~240px.
4. **Hard clipping and flat hierarchy:** The center stream clips abruptly under the header and above the composer. Uniform 12–14px bordered text weakens the focal point and limits breathing room.
5. **Under-utilized mascot:** Bhai sits inside a small boxed card with duplicate prompt copy rather than acting as a living, responsive agent companion.

## Design Direction

**Quiet Luxury Agentic Workspace** — blending Linear / Things 3 / Craft clarity with PakkaKar's stationery soul and Bhai mascot:

- Borderless tonal layering instead of heavy 4-sided borders.
- Generous negative space and crisp serif + tabular sans hierarchy.
- Subtle agentic motion cues (ambient glow, live state dot, traveling shimmer while working, smooth top/bottom scroll fades).
- Floating elevated composer dock over an open chat reading column.
- Full preservation of all 6 mood × brightness palettes (**Passbook**, **Focus**, **Library** × System / Light / Dark), WCAG 2.2 AA contrast, 44×44px minimum touch targets, 11-language Indic wrapping, dialog focus traps, and `prefers-reduced-motion`.

## File-by-File Changes

### 1. Design System & Styles (`DESIGN.md`, `apps/web/src/app/globals.css`, `apps/web/src/app/layout.tsx`)
- Add layered surface and elevation tokens (`--bg-rail`, `--bg-elevated`, `--border-subtle`, `--shadow-card`, `--shadow-composer`, `--mascot-glow`) across all 6 mood/brightness themes while keeping required canvas hexes and AA contrast intact (including coffee Library latte `#f3e9dd` and espresso `#1b1410`, Focus light `#f3f2ee`).
- Upgrade Passbook light to crisp gallery warmth (`#f8f5ef` canvas, `#fffdfa` elevated cards, refined ink-indigo `#1e335f`, warm brass highlight accent) and Passbook dark to calm obsidian slate (`#11131a` canvas, `#191d27` elevated surface, luminous periwinkle `#a9c0ff`).
- Add subtle keyframe animations for Bhai (idle eye blink, gentle floating breath, corner fold flutter, poke squash-bounce, soundwave bars, ambient aura pulse) and a sleek agentic thinking shimmer.
- Ensure `data-mood="focus"` and `@media (prefers-reduced-motion: reduce)` strictly suppress decorative animations (`animation: none`).
- Add subtle scroll edge fade masks (`.stream-fade-mask`) and thin unobtrusive scrollbars.

### 2. Interactive Bhai Mascot (`apps/web/src/components/Bahi.tsx`)
- Keep the signature folded cloth ledger tab silhouette and all 11 lifecycle states (`idle`, `greeting`, `listening`, `thinking`, `speaking`, `encouraging`, `celebrating`, `rejected`, `concerned`, `sleepy`, `waking`).
- Add subtle tactile polish: layered highlight edge, inner crease shadow on the diagonal corner fold, soft ambient state halo, and refined facial geometry.
- Add **pointer-tracking eyes and gentle perspective tilt** (disabled under reduced motion and focus mood) on interactive instances (`interactive` prop) so Bhai follows your cursor subtly.
- Add **click/tap playful poke reaction**: spring bounce, fold flutter, and quick wink when tapped in calm states (purely visual — never mutates vault or stake state).
- Add **periodic idle blink** in calm states so Bhai feels alive without becoming distracting.
- Add crisp animated soundwave bars during `listening` / `speaking` and a smooth pencil-rule sweep during `thinking` / `waking`.

### 3. Single-Row Agentic Header (`apps/web/src/components/VaultHeader.tsx`)
- Collapse desktop header to a single clean `56px` row (removing the duplicate Row-2 balance bar on desktop where both sidebars already display live balances).
- Show a razor-thin `2px` integrated ledger progress line along the bottom edge of the header (unlocked + forfeited ratios).
- On mobile/tablet (`< 1024px`), retain a crisp single-line compact balance readout so users always see `Unlocked`, `Locked`, `Forfeited`, and streak without losing a third of the viewport.
- Replace hard-bordered header buttons with whisper-clean tonal controls. Keep exact accessible names/labels for `Theme`, `Vault`, `Notes`, and the native language `<select>`.

### 4. Borderless Left Companion & Workspace Rail (`apps/web/src/components/WorkspaceSidebar.tsx`)
- Render as a quiet full-height tinted rail (`--bg-rail`) separated by one vertical hairline — no nested floating card borders.
- Integrate the interactive `Bhai` companion (`58px`, cursor tracking + poke reaction) cleanly with a live status indicator dot and collapsible `"Ask Bhai"` agent prompt tray.
- Clean `+ New goal session` button.
- Flat borderless workspace list rows with elevated active pill, left accent indicator, allocated `₹`, checklist ratio, and ticking countdown.
- Anchor the **Global Wallet** summary quietly at the bottom of the rail with a proportional 3-segment balance bar and aligned tabular figures.

### 5. Minimal Right Execution Inspector (`apps/web/src/components/ExecutionPane.tsx`)
- Quiet full-height tinted inspector rail (`--bg-rail`) separated by one vertical hairline.
- Elevate the live **3:00 AM IST countdown** into a sharp tabular hero readout with a subtle linear time-remaining track and calm urgency styling.
- Flat hairline-separated **Practicality score** bar.
- Hairline-divided **Today's Checklist** rows with crisp status dots/icons and clean proof hints (no nested bordered boxes).
- Clean `Send proof photo` CTA paired with today's funded stake, plus compact Session Vault proportional bar, streak, and Verified Notes / Ledger links.

### 6. Open Reading Column & Floating Composer (`apps/web/src/components/ChatStream.tsx`, `apps/web/src/components/ChatComposer.tsx`, `apps/web/src/components/PakkaKarApp.tsx`)
- Assistant prose sits openly on the canvas (editorial style) with subtle `Pakkaकर` sender header; user turns use a refined soft-tinted rounded pill.
- Structured cards sit on a single elevated surface (`--bg-elevated` + whisper hairline + diffused shadow).
- Upgraded **first-run empty state**: large editorial `Source Serif 4` headline, interactive `72px` Bhai centerpiece with ambient halo, and clean editable starter prompt cards.
- Smooth vertical fade edges inside the chat scroll container so messages disappear gently behind the header and floating composer.
- Floating elevated composer dock with soft translucent blur, integrated target-goal pill, refined icon controls (`44×44px`), and subtle recording indicator.
- Sleek traveling agentic shimmer inside the pending status row.
- Minimal frameless **Opening the Passbook** splash loader centered directly on the canvas with waking `96px` Bhai.
- Mobile quick-trigger bar collapsed into sleek tonal pills so the chat column stays roomy.

### 7. Flat Editorial Inline Cards (`apps/web/src/components/cards/MessageCard.tsx`, `apps/web/src/components/AudioPlayer.tsx`)
- Flatten all 7 card types (`diagnosis`, `practicality`, `first_step`, `downscale`, `proof_request`, `verification_result`, `recalibrate`) to one surface each using hairline dividers instead of inner boxes.
- Add a crisp **80% threshold marker notch** to the `verification_result` proof score meter.
- Give `practicality` a hero percentage readout, slim meter, left-ruled summary, and clean hairline checklist preview.
- Refine `AudioPlayer` into a sleek rounded pill bar with tactile play button and clean range track.

### 8. Drawers, Popover & Camera Modal (`VaultDrawer.tsx`, `ProgressDrawer.tsx`, `AppearancePopover.tsx`, `CameraCaptureModal.tsx`)
- Replace nested card borders inside drawers with hairline-divided lists, clean tonal headers, and soft blurred backdrops.
- Add color swatch dots inside `AppearancePopover` so users preview Passbook / Focus / Library mood palettes at a glance.
- Keep all focus traps, Escape handlers, `aria-modal`, and opener focus restoration intact.

## Out of Scope / Unchanged
- `apps/api/**` (zero backend changes)
- `apps/web/src/lib/api.ts`, `types.ts`, `helpers.ts`, `i18n.ts`, `languages.ts`, `themes.ts` (zero API/state/localization logic changes)
- `docs/**` existing files (only this new `docs/vidhit-changes/` folder is added)
- Root configs, `evals/**`, `prisma/**`

## Verification Plan
- `npm run typecheck --workspace @pakkakar/web`
- `npm run lint --workspace @pakkakar/web`
- `npm run test --workspace @pakkakar/web` (Vitest)
- `npm run build --workspace @pakkakar/web`
- Impeccable detector (`apps/web`)
- Playwright E2E checks (confirming themes, AA contrast, reduced motion, 44px targets, dialogs, multi-workspace flows, and zero horizontal overflow)
- Visual screenshot inspection at `1440px` light/dark and `390px` mobile.
