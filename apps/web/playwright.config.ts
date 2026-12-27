import { defineConfig, devices } from '@playwright/test';

const isLiveMode = process.env.PW_LIVE === '1';

export default defineConfig({
  testDir: './e2e',
  testMatch: isLiveMode ? ['**/live.spec.ts'] : ['**/*.spec.ts'],
  testIgnore: isLiveMode ? [] : ['**/live.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['./e2e/results-reporter.ts'],
  ],
  outputDir: './test-results',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.PW_SKIP_WEBSERVER === '1'
    ? undefined
    : {
        command: process.env.PW_WEB_COMMAND ?? 'npx next dev -p 3100',
        url: 'http://localhost:3100/icon.svg',
        reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
        timeout: 90_000,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_URL:
            process.env.NEXT_PUBLIC_API_URL ??
            (isLiveMode ? 'http://localhost:4000' : 'http://localhost:4010'),
        },
      },
});
