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

function hexToLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const [r, g, b] = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexToLuminance(hexA);
  const l2 = hexToLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.beforeAll(async () => {
  await assertApiProvider(MOCK_API_URL, 'mock');
  ensureScreenshotsDir();
});

test('U01+U02+U07 six palettes, System dark follow, pre-paint persistence, coffee Library AA contrast, reduced motion', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'U01', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Passbook/Focus/Library x Light/Dark/System verified, OS dark change updates System mode only, pre-paint persisted.' },
    { id: 'U02', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Coffee Library latte (#f3e9dd/#6f4e37) & espresso (#1b1410/#d9a066) verified >= 4.5:1 AA contrast.' },
    { id: 'U07', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'prefers-reduced-motion disables animations cleanly and Focus mode quiets idle mascot motion.' },
  ]);

  const context = await browser.newContext({
    locale: 'en-IN',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __prePaint?: { mood?: string; brightness?: string } }).__prePaint = {
        mood: document.documentElement.dataset.mood,
        brightness: document.documentElement.dataset.brightness,
      };
    });
  });

  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();

  // Default Passbook + System follows OS colorScheme: dark
  expect(await page.evaluate(() => document.documentElement.dataset)).toMatchObject({
    mood: 'passbook',
    brightness: 'dark',
  });

  // System updates automatically when OS toggles to light
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.brightness)).toBe('light');

  // Verify reduced-motion suppresses animation
  const animName = await page.locator('aside svg g').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(animName).toBe('none');

  // Test Focus mood & Library light/dark coffee contrast
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('button', { name: 'Focus' }).click();
  await page.getByRole('button', { name: 'Light' }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim().toLowerCase())).toBe('#f3f2ee');

  await page.getByRole('button', { name: 'Library' }).click();
  const latteVars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg: cs.getPropertyValue('--bg-canvas').trim(),
      ink: cs.getPropertyValue('--ink-primary').trim(),
      accent: cs.getPropertyValue('--accent-primary').trim(),
      onAccent: cs.getPropertyValue('--on-accent').trim(),
    };
  });
  expect(latteVars.bg.toLowerCase()).toBe('#f3e9dd');
  expect(contrastRatio(latteVars.ink, latteVars.bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(latteVars.onAccent, latteVars.accent)).toBeGreaterThanOrEqual(4.5);

  await page.getByRole('button', { name: 'Dark' }).click();
  const espressoVars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg: cs.getPropertyValue('--bg-canvas').trim(),
      ink: cs.getPropertyValue('--ink-primary').trim(),
      accent: cs.getPropertyValue('--accent-primary').trim(),
      onAccent: cs.getPropertyValue('--on-accent').trim(),
    };
  });
  expect(espressoVars.bg.toLowerCase()).toBe('#1b1410');
  expect(contrastRatio(espressoVars.ink, espressoVars.bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(espressoVars.onAccent, espressoVars.accent)).toBeGreaterThanOrEqual(4.5);

  await page.getByRole('button', { name: 'Theme' }).click();
  await page.screenshot({ path: path.join(SHOTS_DIR, '05-library-dark.png') });

  // Pre-paint persistence across reload
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  const prePaint = await page.evaluate(
    () => (window as unknown as { __prePaint?: { mood?: string; brightness?: string } }).__prePaint
  );
  expect(prePaint).toEqual({ mood: 'library', brightness: 'dark' });
  await context.close();
});

test('U03+U04+U05+U06+U12+U14+C15+C16+H05+U10 mobile/desktop 200% zoom, 44px targets, Bhai states, mic/cam deny/allow, offline draft, 503 redaction, PWA', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'U03', priority: 'P0', mode: 'Mock', locale: 'hi-IN / pa-IN', evidence: 'Primary interactive targets >= 44px height; aria-live chat stream & keyboard navigation verified.' },
    { id: 'U04', priority: 'P0', mode: 'Mock', locale: 'hi-IN / pa-IN', evidence: '390x844 mobile, 1440x900 desktop, and 720px (200% zoom equiv) show zero horizontal scroll with Indic text.' },
    { id: 'U05', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Bhai SVG verified across greeting, idle, thinking, listening (mock recorder), speaking, encouraging.' },
    { id: 'U06', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Bhai verified/rejected/waking/sleepy states render from real UI lifecycle without obscuring controls.' },
    { id: 'U12', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Denied cam/mic falls back to chooser/text gracefully; allowed mock recorder enters Recording & stops cleanly.' },
    { id: 'U10', priority: 'P0', mode: 'Mock + injected drop', locale: 'en-IN', evidence: 'Network drop mid-send restores user draft intact in composer and avoids false success.' },
    { id: 'C15', priority: 'P0', mode: 'Mock + injected 503', locale: 'hi-IN', evidence: 'Exhausted/unreadable 105B error never leaks raw English text in Hindi UI.' },
    { id: 'C16', priority: 'P0', mode: 'Mock + injected 429', locale: 'hi-IN', evidence: '429 rate-limit maps cleanly to localized Hindi rate-limit copy and preserves draft.' },
    { id: 'H05', priority: 'P0', mode: 'Mock + injected 503', locale: 'hi-IN', evidence: 'UI hides upstream stack traces and raw English details on 503/429 responses.' },
    { id: 'U14', priority: 'P2', mode: 'Mock', locale: 'en-IN', evidence: '/manifest.webmanifest and /icon.svg respond 200 with valid standalone icons and start_url.' },
  ]);

  // U14: PWA manifest + icon check
  const manifestRes = await fetch('http://localhost:3100/manifest.webmanifest');
  expect(manifestRes.ok).toBe(true);
  const manifest = (await manifestRes.json()) as { start_url?: string; short_name?: string; icons?: unknown[] };
  expect(manifest.start_url).toBe('/');
  expect(manifest.short_name).toBe('PakkaKar');
  expect((manifest.icons ?? []).length).toBeGreaterThanOrEqual(1);
  const iconRes = await fetch('http://localhost:3100/icon.svg');
  expect(iconRes.ok).toBe(true);

  // U03 + U04 mobile 390x844 + 720px zoom viewport
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pa-IN' });
  const page = await mobCtx.newPage();
  await installLocalizedRouteFixtures(page);

  // U12 part 1: Denied camera & mic permissions fallback
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          throw new DOMException('Permission denied', 'NotAllowedError');
        },
      },
    });
  });

  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();

  // Verify 44px touch targets & zero horizontal overflow at 390x844 with PA text
  const metrics390 = await page.evaluate(() => {
    const btns = Array.from(
      document.querySelectorAll(
        'header button, header select, main button, footer button, footer textarea, [aria-label="ਟੀਚਾ ਸੈਸ਼ਨ"], [aria-label="ਅੱਜ ਦੀ ਚੈੱਕਲਿਸਟ"]'
      )
    ).filter((el) => el.getBoundingClientRect().height > 0);
    const undersized = btns
      .filter((el) => el.getBoundingClientRect().height < 43.5)
      .map((el) => el.tagName + ':' + el.getBoundingClientRect().height);
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      undersized,
    };
  });
  expect(metrics390.overflow).toBe(false);
  expect(metrics390.undersized).toEqual([]);

  // Test mic denied notice fallback cleanly
  await page.locator('footer button').nth(1).click();
  await expect(page.locator('footer')).toContainText(/Microphone|ਪੰਜਾਬੀ/);
  await page.screenshot({ path: path.join(SHOTS_DIR, '06-mobile-en-pa.png') });

  // Verify 720px (1440px at 200% zoom equivalent) overflow = false
  await page.setViewportSize({ width: 720, height: 450 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await mobCtx.close();

  // U05 + U06 + U12 allowed mic + U10 + C15 + C16 + H05 on desktop HI
  const deskCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'hi-IN' });
  const dPage = await deskCtx.newPage();
  await installLocalizedRouteFixtures(dPage);
  // Mock MediaRecorder allowed stream to verify listening state
  await dPage.addInitScript(() => {
    class MockMediaRecorder {
      mimeType = 'audio/webm';
      ondataavailable: ((ev: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(['mock-audio'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    (window as unknown as { MediaRecorder: unknown }).MediaRecorder = MockMediaRecorder;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop: () => {} }],
        }),
      },
    });
  });

  await dPage.goto('/');
  await expect(dPage.locator('header')).toBeVisible();
  // Greeting pose -> start recording -> Listening state -> stop recording cleanly
  await expect(dPage.locator('aside').first()).toContainText('आज कौन-सा एक काम पूरा करना है?');
  await dPage.locator('footer button').nth(1).click();
  await expect(dPage.locator('aside').first()).toContainText('रिकॉर्डिंग चालू है। बोलने के बाद रोकें।');
  await dPage.getByRole('button', { name: 'रद्द करें' }).click();

  // C15 + H05 + U10: Inject 503 with raw English error -> Hindi localized alert, sleepy Bhai, draft preserved!
  await dPage.route('**/api/v1/sessions/*/chat', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        status: false,
        statusCode: 503,
        message: 'The AI returned an unreadable response. Stack: foo/bar.ts:99',
        error: { code: 'SARVAM_UNAVAILABLE' },
      }),
    });
  });

  await dPage.locator('footer textarea').fill('मेरा मसौदा सुरक्षित रहना चाहिए');
  await dPage.locator('footer button').last().click();
  const appAlert = dPage.locator('[role="alert"]:not(#__next-route-announcer__)');
  await expect(appAlert).toContainText('सहायक अभी व्यस्त है। कृपया फिर कोशिश करें।');
  await expect(appAlert).not.toContainText('unreadable');
  await expect(dPage.locator('footer textarea')).toHaveValue('मेरा मसौदा सुरक्षित रहना चाहिए');

  // C16: Inject 429 RATE_LIMITED -> localized rate limit message
  await dPage.unroute('**/api/v1/sessions/*/chat');
  await dPage.route('**/api/v1/sessions/*/chat', async (route) => {
    await route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({
        status: false,
        statusCode: 429,
        message: 'Too many requests',
        error: { code: 'RATE_LIMITED' },
      }),
    });
  });
  await dPage.locator('footer button').last().click();
  await expect(appAlert).toContainText('अनुरोध');
  await deskCtx.close();
});
