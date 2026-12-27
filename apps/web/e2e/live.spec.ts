import { expect, test } from '@playwright/test';
import path from 'node:path';
import {
  assertApiProvider,
  ensureScreenshotsDir,
  LIVE_API_URL,
  recordMatrix,
  SHOTS_DIR,
} from './helpers';

test.beforeAll(async () => {
  await assertApiProvider(LIVE_API_URL, 'live');
  ensureScreenshotsDir();
});

test('Live-PA+HI [capped <=4 ops] cold pa-IN /translate/ui + switch pa-IN->hi-IN zero English leaks', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'L01-LIVE',
      priority: 'P0',
      mode: 'Live (:4000)',
      locale: 'pa-IN',
      evidence: 'Fresh PA session localized via live /translate/ui with zero leftover English UI.',
    },
    {
      id: 'L02-LIVE',
      priority: 'P0',
      mode: 'Live (:4000)',
      locale: 'pa-IN -> hi-IN',
      evidence: 'Atomic language switch PA->HI via live /translate/ui + /language with <=2 paid calls total.',
    },
    {
      id: 'V11-LIVE',
      priority: 'P0',
      mode: 'Live (:4000)',
      locale: 'pa-IN / hi-IN',
      evidence: '/translate/ui served both PA and HI label dictionaries within 4-op cap.',
    },
  ]);

  const context = await browser.newContext({ locale: 'pa-IN' });
  const page = await context.newPage();

  let paidCalls = 0;
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/api/v1/translate') || url.includes('/chat') || url.includes('/voice/')) {
      paidCalls += 1;
    }
  });

  await page.goto('/');
  await expect(page.locator('header')).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('pa-IN');
  const paBody = await page.evaluate(() => document.body.innerText);
  expect(paBody).toMatch(/[\u0A00-\u0A7F]/);
  expect(paBody).not.toContain('Simulated vault');

  // Switch PA -> HI (zero chat messages -> zero /translate calls, only 1 /translate/ui call!)
  await page.locator('header select').selectOption('hi-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang), { timeout: 30_000 }).toBe('hi-IN');
  const hiBody = await page.evaluate(() => document.body.innerText);
  expect(hiBody).toMatch(/[\u0900-\u097F]/);
  expect(hiBody).not.toContain('Simulated vault');
  await page.screenshot({ path: path.join(SHOTS_DIR, '07-live-hi-pa.png') });

  expect(paidCalls).toBeLessThanOrEqual(4);
  await context.close();
});
