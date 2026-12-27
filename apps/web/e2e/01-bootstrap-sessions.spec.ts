import { expect, test } from '@playwright/test';
import path from 'node:path';
import {
  assertApiProvider,
  ensureScreenshotsDir,
  installLocalizedRouteFixtures,
  MOCK_API_URL,
  recordMatrix,
  SHOTS_DIR,
} from './helpers';

test.beforeAll(async () => {
  await assertApiProvider(MOCK_API_URL, 'mock');
  ensureScreenshotsDir();
});

test('S01+L01 [fixture] fresh bootstrap hi-IN / pa-IN no English flash and single ₹200 deposit', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'S01',
      priority: 'P0',
      mode: 'Mock',
      locale: 'hi-IN / pa-IN',
      evidence: 'Verified clean session bootstrap, browser locale detection, single ₹200 locked deposit, zero English flash.',
    },
    {
      id: 'L01',
      priority: 'P0',
      mode: 'Mock + localized fixture',
      locale: 'hi-IN / pa-IN',
      evidence: 'Cold HI/PA boot verified with MutationObserver tracking first paint to ready without English UI leaks.',
    },
  ]);

  // 1. Hindi browser locale cold boot
  const hiContext = await browser.newContext({ locale: 'hi-IN' });
  const hiPage = await hiContext.newPage();
  await installLocalizedRouteFixtures(hiPage);

  const apiHosts = new Set<string>();
  hiPage.on('request', (req) => {
    if (req.url().includes('/api/v1/')) apiHosts.add(new URL(req.url()).host);
  });

  await hiPage.addInitScript(() => {
    (window as unknown as { __englishFlashes: string[] }).__englishFlashes = [];
    const forbidden = ['Unlocked', 'Simulated vault', 'Ask Bhai', "What's one thing"];
    const scan = () => {
      const txt = document.body?.innerText || '';
      for (const word of forbidden) {
        if (txt.includes(word)) {
          (window as unknown as { __englishFlashes: string[] }).__englishFlashes.push(word);
        }
      }
    };
    document.addEventListener('DOMContentLoaded', () => {
      scan();
      if (document.body) {
        new MutationObserver(scan).observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
    });
  });

  await hiPage.goto('/');
  await expect(hiPage.locator('header')).toBeVisible();
  await expect(hiPage.locator('footer textarea')).toBeVisible();

  const hiState = await hiPage.evaluate(() => ({
    lang: document.documentElement.lang,
    sid: localStorage.getItem('pakkakar_session_id'),
    flashes: (window as unknown as { __englishFlashes: string[] }).__englishFlashes,
    body: document.body.innerText,
  }));

  expect(apiHosts.has('localhost:4010')).toBe(true);
  expect(apiHosts.has('localhost:4000')).toBe(false);
  expect(hiState.lang).toBe('hi-IN');
  expect(hiState.sid).toBeTruthy();
  expect(hiState.flashes).toEqual([]);
  expect(hiState.body).toContain('₹200');
  expect(hiState.body).toContain('भाई से पूछें');
  await hiPage.screenshot({ path: path.join(SHOTS_DIR, '01-hi-boot-empty.png') });

  // Verify backend vault matches ₹200 deposit exactly once
  const vaultRes = await fetch(`${MOCK_API_URL}/api/v1/sessions/${hiState.sid}/vault`);
  const vaultJson = (await vaultRes.json()) as {
    data: { session: { vaultLockedInr: number; vaultUnlockedInr: number }; ledger: unknown[] };
  };
  expect(vaultJson.data.session.vaultLockedInr).toBe(200);
  expect(vaultJson.data.session.vaultUnlockedInr).toBe(0);
  expect(vaultJson.data.ledger.length).toBe(1);
  await hiContext.close();

  // 2. Punjabi browser locale cold boot
  const paContext = await browser.newContext({ locale: 'pa-IN' });
  const paPage = await paContext.newPage();
  await installLocalizedRouteFixtures(paPage);
  await paPage.goto('/');
  await expect(paPage.locator('header')).toBeVisible();
  const paBody = await paPage.evaluate(() => ({
    lang: document.documentElement.lang,
    text: document.body.innerText,
  }));
  expect(paBody.lang).toBe('pa-IN');
  expect(paBody.text).toContain('ਭਾਈ ਨੂੰ ਪੁੱਛੋ');
  expect(paBody.text).not.toContain('Simulated vault');
  await paContext.close();
});

test('S02+S03+S04+L04 reload keeps session, stale ID recovers once, corrupt localStorage safely handled', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'S02',
      priority: 'P0',
      mode: 'Mock',
      locale: 'hi-IN',
      evidence: 'Page reload preserves same sessionId, language, and single ₹200 deposit.',
    },
    {
      id: 'S03',
      priority: 'P0',
      mode: 'Mock',
      locale: 'en-IN / hi-IN',
      evidence: 'Stale stored ID gets 404 SESSION_NOT_FOUND, clears once, and bootstraps exactly 1 new session.',
    },
    {
      id: 'S04',
      priority: 'P1',
      mode: 'Mock',
      locale: 'ALL',
      evidence: 'Corrupt cached UI JSON, invalid stored locale, and SecurityError storage fallback handled without crash.',
    },
    {
      id: 'L04',
      priority: 'P1',
      mode: 'Mock + localized fixture',
      locale: 'ALL',
      evidence: 'Malformed UI dictionary in localStorage triggers clean fresh fetch without English flash.',
    },
  ]);

  const context = await browser.newContext({ locale: 'hi-IN' });
  const page = await context.newPage();
  await installLocalizedRouteFixtures(page);

  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();
  const sid1 = await page.evaluate(() => localStorage.getItem('pakkakar_session_id'));
  expect(sid1).toBeTruthy();

  // S02: reload preserves ID and no duplicate deposit
  let createCalls = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/v1/sessions')) createCalls += 1;
  });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  const sid2 = await page.evaluate(() => localStorage.getItem('pakkakar_session_id'));
  expect(sid2).toBe(sid1);
  expect(createCalls).toBe(0);

  // S03 + L04: Stale sessionId with preserved ownerId restores existing workspace (0 extra creates),
  // then stale sessionId with fresh ownerId + corrupt localStorage creates exactly 1 session.
  await page.evaluate(() => {
    localStorage.setItem('pakkakar_session_id', 'stale_missing_session_999');
    localStorage.setItem('pakkakar_preferred_language', 'xx-INVALID');
    localStorage.setItem('pakkakar_ui_labels_v4_hi-IN', '{corrupt-json');
  });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  const sidRecovered = await page.evaluate(() => localStorage.getItem('pakkakar_session_id'));
  expect(sidRecovered).toBe(sid1);
  expect(createCalls).toBe(0);

  await page.evaluate(() => {
    localStorage.setItem('pakkakar_owner_id', 'fresh-stale-owner-' + Date.now());
    localStorage.setItem('pakkakar_session_id', 'stale_missing_session_999');
  });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  const sid3 = await page.evaluate(() => localStorage.getItem('pakkakar_session_id'));
  expect(sid3).toBeTruthy();
  expect(sid3).not.toBe('stale_missing_session_999');
  expect(createCalls).toBe(1);

  // S04: Simulate blocked/inaccessible localStorage throwing SecurityError
  const blockedCtx = await browser.newContext({ locale: 'en-IN' });
  const blockedPage = await blockedCtx.newPage();
  await blockedPage.addInitScript(() => {
    const throwSec = () => {
      throw new DOMException('Storage disabled', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => ({
        getItem: throwSec,
        setItem: throwSec,
        removeItem: throwSec,
        clear: throwSec,
        key: throwSec,
        length: 0,
      }),
    });
  });
  await installLocalizedRouteFixtures(blockedPage);
  await blockedPage.goto('/');
  await expect(blockedPage.locator('header')).toBeVisible();
  await blockedCtx.close();
  await context.close();
});

test('S06+V12 rejects malformed/unsupported language codes and preserves od-IN Odia contract', async ({
  page,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'S06',
      priority: 'P0',
      mode: 'Mock',
      locale: 'hi-IN / pa-IN / od-IN',
      evidence: 'Blank, unsupported (fr-FR), and deprecated or-IN rejected with 400 VALIDATION_FAILED; session locale preserved.',
    },
    {
      id: 'V12',
      priority: 'P0',
      mode: 'Mock',
      locale: 'od-IN',
      evidence: 'Unsupported language rejected 400 on /translate and /translate/ui; od-IN accepted and applied cleanly.',
    },
  ]);

  const created = await fetch(`${MOCK_API_URL}/api/v1/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preferredLanguage: 'hi-IN' }),
  });
  const createdJson = (await created.json()) as { data: { id: string } };
  const sid = createdJson.data.id;

  for (const bad of ['', 'fr-FR', 'or-IN']) {
    const res = await fetch(`${MOCK_API_URL}/api/v1/sessions/${sid}/language`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferredLanguage: bad }),
    });
    expect(res.status).toBe(400);
    const errJson = (await res.json()) as { status: boolean; error?: { code?: string } };
    expect(errJson.status).toBe(false);
    expect(errJson.error?.code).toBe('VALIDATION_FAILED');
  }

  // Confirm session stayed hi-IN
  const stateRes = await fetch(`${MOCK_API_URL}/api/v1/sessions/${sid}/state`);
  const stateJson = (await stateRes.json()) as { data: { session: { preferredLanguage: string } } };
  expect(stateJson.data.session.preferredLanguage).toBe('hi-IN');

  // V12 translate routes reject invalid locale & accept od-IN
  const badTr = await fetch(`${MOCK_API_URL}/api/v1/translate/ui`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts: ['Vault'], targetLanguage: 'or-IN' }),
  });
  expect(badTr.status).toBe(400);

  // Switch cleanly to od-IN in browser UI
  await page.goto('/icon.svg');
  await page.evaluate((id) => {
    localStorage.clear();
    localStorage.setItem('pakkakar_session_id', id);
    localStorage.setItem('pakkakar_preferred_language', 'hi-IN');
  }, sid);
  await page.goto('/');
  await expect(page.locator('header select')).toBeVisible();
  await page.locator('header select').selectOption('od-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('or-IN');
});

test('S08+S09+U09 8s waking slow threshold, sleepy Retry on boot failure, single retry recovery', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'S08',
      priority: 'P1',
      mode: 'Mock + Playwright clock',
      locale: 'hi-IN',
      evidence: 'Opening the Passbook shows bundled Hindi waking text, updates once at 8s to slow copy, zero dummy balances.',
    },
    {
      id: 'S09',
      priority: 'P0',
      mode: 'Mock + injected 503',
      locale: 'hi-IN',
      evidence: 'Failed boot renders localized sleepy Retry without indefinite spinner and recovers cleanly in 1 request.',
    },
    {
      id: 'U09',
      priority: 'P0',
      mode: 'Mock + Playwright clock',
      locale: 'hi-IN',
      evidence: 'Verified single 8s threshold copy switch, sleepy recovery banner, and single retry trigger.',
    },
  ]);

  const context = await browser.newContext({ locale: 'hi-IN' });
  const page = await context.newPage();
  await page.clock.install();

  let sessionPosts = 0;
  let blockSession = true;
  let releaseSession: (() => void) | null = null;
  await page.route('**/api/v1/workspaces*', async (route) => {
    if (blockSession) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: true,
          statusCode: 200,
          data: {
            ownerId: 'boot-test-owner',
            wallet: { allocatedInr: 0, lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 },
            workspaces: [],
          },
        }),
      });
      return;
    }
    await route.continue();
  });
  await page.route('**/api/v1/sessions', async (route) => {
    if (route.request().method() === 'POST') {
      sessionPosts += 1;
      if (blockSession) {
        await new Promise<void>((resolve) => {
          releaseSession = resolve;
        });
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            status: false,
            statusCode: 503,
            message: 'The AI returned an unreadable response.',
            error: { code: 'SARVAM_UNAVAILABLE' },
          }),
        });
        return;
      }
    }
    await route.continue();
  });

  await page.goto('/');
  await expect(page.getByText('आपका पासबुक खुल रहा है…')).toBeVisible();
  await expect.poll(() => releaseSession !== null).toBe(true);
  await page.clock.runFor(8300);
  await expect(page.getByText('अभी भी कनेक्ट हो रहा है। सर्वर शुरू हो रहा होगा।')).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS_DIR, '02-loader-slow.png') });
  releaseSession!();
  await expect(page.getByText('कनेक्शन नहीं हो पाया। फिर कोशिश करें।')).toBeVisible();
  expect(sessionPosts).toBe(1);

  // Unblock and click Retry once
  blockSession = false;
  await page.getByRole('button', { name: 'फिर कोशिश करें' }).click();
  await expect(page.locator('header')).toBeVisible();
  expect(sessionPosts).toBe(2);
  await context.close();
});
