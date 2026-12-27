# PakkaKar Web Browser E2E (`@playwright/test`)

Playwright Chromium suite covering the Antigravity rows in `docs/E2E-Test-Plan.md`.

## Prerequisites

1. **Mock API running on port `4010`** (`SARVAM_PROVIDER=mock`):
   ```powershell
   $env:SARVAM_PROVIDER='mock'; $env:PORT='4010'; node apps/api/dist/main.js
   ```
   Verify `http://localhost:4010/health` returns `"sarvamProvider": "mock"`.
2. **Playwright Chromium installed:**
   ```powershell
   npx playwright install chromium
   ```
3. **Web server (`http://localhost:3100`):**
   - `npm run e2e --workspace @pakkakar/web` automatically starts `next dev -p 3100` with `NEXT_PUBLIC_API_URL=http://localhost:4010`.
   - Or pre-build and run `next start -p 3100` targeting `:4010` and pass `PW_REUSE_SERVER=1`.

## Run Commands

- Full mock matrix:
  ```powershell
  npm run e2e --workspace @pakkakar/web
  ```
- Targeted live check (at most 4 paid operations, live `:4000` required):
  ```powershell
  $env:PW_LIVE='1'; npx playwright test e2e/live.spec.ts
  ```

## Outputs

- `apps/web/e2e/results.json` — structured case records (`pass` / `fail` / `blocked` / `unexercised`)
- `apps/web/e2e/RESULTS.md` — Markdown summary matrix (`ID | Status | Evidence`)
- `apps/web/e2e/screenshots/` — captured key UI state PNGs
