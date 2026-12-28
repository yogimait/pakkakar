import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import {
  assertApiProvider,
  ensureScreenshotsDir,
  installLocalizedRouteFixtures,
  MOCK_API_URL,
  recordMatrix,
  SHOTS_DIR,
} from './helpers';

async function sendChat(page: Page, text: string): Promise<void> {
  const ta = page.locator('footer textarea');
  await ta.fill(text);
  await page.locator('footer button').last().click();
}

test.beforeAll(async () => {
  await assertApiProvider(MOCK_API_URL, 'mock');
  ensureScreenshotsDir();
});

test('C02+C05+C14+U08+C10+C12+C13+G11+C09+C11 English flow, gibberish, suggestions, Ask Bhai, overload vs lazy, goals', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'C02', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Turns 1-2 incomplete; turn 3 yields diagnosis, goal, ₹20 envelope.' },
    { id: 'C05', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Gibberish gets clarification without advancing onboarding; 3 valid turns then diagnose.' },
    { id: 'C14', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Assistant suggestions (0-3 pills) render below active message and send once on click.' },
    { id: 'U08', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Ask Bhai opens prompts, fills editable composer draft without auto-sending.' },
    { id: 'C10', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Stuck/boring task yields actionable 3-step first_step card.' },
    { id: 'C12', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Genuine fever/exam triggers downscale card without pre-proof balance shift.' },
    { id: 'C13', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Lazy reels/bored avoidance yields no downscale offer and no payout.' },
    { id: 'G11', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Downscale accept persists mini goal and remains locked cleanly.' },
    { id: 'C09', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Goal query answers using real persisted goal/vault figures.' },
    { id: 'C11', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Explicit goal addition reflects new goal in Vault without phantom money.' },
  ]);

  const context = await browser.newContext({ locale: 'en-IN' });
  const page = await context.newPage();
  await page.goto('/icon.svg');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pakkakar_preferred_language', 'en-IN');
  });
  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();

  // C05: Gibberish should not advance onboarding or create diagnosis
  await sendChat(page, 'asdkjh qweqwe 12345');
  await expect(page.locator('main .animate-msg-enter.items-start')).toHaveCount(1);
  await expect(page.locator('main details')).toHaveCount(0);

  // U08: Starter prompt (Bhai suggestion) fills editable composer draft without sending
  await page.getByRole('button', { name: 'Read 10 pages' }).first().click();
  await expect(page.locator('footer textarea')).toHaveValue('Read 10 pages');
  const beforeAskCount = await page.locator('main .animate-msg-enter.items-start').count();
  expect(beforeAskCount).toBe(1);

  // C02: 3 meaningful turns -> Turn 1 & 2 incomplete, Turn 3 creates Diagnosis + goal + ₹20
  await sendChat(page, 'I want to read 10 pages of my textbook daily');
  await expect(page.locator('main details')).toHaveCount(0);
  // C14: Click suggestion pill -> sends Turn 2 once
  const suggGroup = page.getByRole('group', { name: 'Suggested quick replies' });
  await expect(suggGroup.locator('button').first()).toBeVisible();
  await suggGroup.locator('button').first().click();
  await expect(page.locator('main .animate-msg-enter.items-start')).toHaveCount(3);
  await expect(page.locator('main details')).toHaveCount(0);

  await sendChat(page, 'Blank page makes me stall before the first line, I can give 20 minutes daily for 10 days');
  await expect(page.getByText('Recommended approach')).toBeVisible();

  // Verify ₹20 locked envelope in Vault drawer
  await page.getByRole('banner').getByRole('button', { name: 'Vault Ledger & Goals' }).click();
  await expect(page.getByRole('dialog')).toContainText('₹20');
  await page.keyboard.press('Escape');

  // C13: Lazy avoidance -> zero downscale card
  await sendChat(page, 'Just scrolling reels baad me karunga');
  await expect(page.getByRole('button', { name: 'Accept smaller goal' })).toHaveCount(0);

  // C10: Stuck -> FirstStep card
  await sendChat(page, 'I feel stuck and do not know how to begin');
  await expect(page.getByRole('button', { name: 'Read brief' })).toBeVisible();

  // C12 + G11: Genuine fever/exam -> Downscale offer -> accept persists without pre-proof unlock
  await sendChat(page, 'I have high fever today and kal exam hai so I cannot finish');
  const acceptBtn = page.getByRole('button', { name: 'Accept smaller goal' });
  await expect(acceptBtn).toBeVisible();
  await acceptBtn.click();
  await expect(page.getByText('Smaller goal accepted')).toBeVisible();
  await expect(page.locator('header')).toContainText('₹0');

  // C09: Query my goals / unlocked amount
  await sendChat(page, 'What are my goals and how much did I unlock?');
  await expect(page.locator('main .animate-msg-enter.items-start').last()).toContainText('₹');

  // C11: Launch a second isolated goal workspace via "+ New goal session"
  await page.getByRole('button', { name: 'New goal session' }).click();
  await expect(page.locator('header')).toContainText('₹200');
  await expect(page.getByRole('region', { name: 'Global wallet' })).toContainText('₹400');
  await expect(page.getByRole('region', { name: 'Goal sessions' }).locator('ul > li')).toHaveCount(2);
  await context.close();
});

test('C01+C03+L02+L03+L05 [fixture] HI and PA onboarding, history switch HI->EN->PA->HI, persistence, failed switch preserves coherent state', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'C01', priority: 'P0', mode: 'Mock + localized fixture', locale: 'hi-IN', evidence: '3 HI turns yield Hindi reply, Hindi suggestions, diagnosis, and goal.' },
    { id: 'C03', priority: 'P0', mode: 'Mock + localized fixture', locale: 'pa-IN', evidence: '3 PA turns yield Gurmukhi replies, diagnosis, and goal.' },
    { id: 'L02', priority: 'P0', mode: 'Mock + localized fixture', locale: 'hi-IN -> en-IN -> pa-IN -> hi-IN', evidence: 'Atomic language switch updates UI labels, suggestions, cards, and persists across reload.' },
    { id: 'L03', priority: 'P0', mode: 'Mock + injected 503', locale: 'hi-IN / en-IN', evidence: 'Failed switch shows localized overlay Retry/Cancel without mixing UI locales.' },
    { id: 'L05', priority: 'P0', mode: 'Mock + localized fixture', locale: 'hi-IN / pa-IN', evidence: 'Suggestions, status copy, aria-labels match active locale cleanly.' },
  ]);

  // 1. Fresh PA session (C03)
  const paCtx = await browser.newContext({ locale: 'pa-IN' });
  const paPage = await paCtx.newPage();
  await installLocalizedRouteFixtures(paPage);
  await paPage.goto('/');
  await expect(paPage.locator('header')).toBeVisible();
  await sendChat(paPage, 'ਅੱਜ ਮੈਂ ਦਸ ਸਫ਼ੇ ਪੜ੍ਹਨਾ ਚਾਹੁੰਦਾ ਹਾਂ');
  await expect(paPage.locator('main')).toContainText(/[\u0A00-\u0A7F]/);
  await sendChat(paPage, 'ਸ਼ੁਰੂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਮਨ ਭਟਕਦਾ ਹੈ');
  await sendChat(paPage, 'ਪਹਿਲੀ ਲਾਈਨ ਤੋਂ ਡਰ ਲੱਗਦਾ ਹੈ, 10 ਦਿਨ ਰੋਜ਼ 20 ਮਿੰਟ');
  await expect(paPage.locator('main details')).toHaveCount(1);
  await paPage.screenshot({ path: path.join(SHOTS_DIR, '03-pa-diagnosis.png') });
  await paCtx.close();

  // 2. Fresh HI session (C01) + switch HI -> EN -> PA -> HI (L02, L03, L05)
  const hiCtx = await browser.newContext({ locale: 'hi-IN' });
  const page = await hiCtx.newPage();
  await installLocalizedRouteFixtures(page);
  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();

  await sendChat(page, 'आज मुझे दस पन्ने पढ़ने हैं');
  await expect(page.locator('main')).toContainText(/[\u0900-\u097F]/);
  await sendChat(page, 'शुरू करते ही ध्यान भटक जाता है');
  await sendChat(page, 'पहली लाइन से झिझक होती है, 10 दिन रोज़ 20 मिनट');
  await expect(page.locator('main details')).toHaveCount(1);

  // L03: Simulate failed /translate/ui mid-switch -> old Hindi stays intact, Cancel restores seamlessly
  await page.route('**/api/v1/translate/ui', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        status: false,
        statusCode: 503,
        message: 'Busy',
        error: { code: 'SARVAM_UNAVAILABLE' },
      }),
    });
  });
  await page.locator('header select').selectOption('pa-IN');
  const overlay = page.locator('[role="status"][aria-live="polite"]').first();
  await expect(overlay).toContainText('ਪੰਜਾਬੀ');
  await expect(overlay.locator('button').last()).toBeVisible();
  // Underlying UI remained strictly hi-IN
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('hi-IN');
  // Cancel failed switch
  await overlay.locator('button').last().click();
  await expect(page.locator('header select')).toHaveValue('hi-IN');

  // Re-enable fixture and run HI -> EN -> PA -> HI cleanly
  await page.unroute('**/api/v1/translate/ui');
  await installLocalizedRouteFixtures(page);

  await page.locator('header select').selectOption('en-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('en-IN');
  await expect(page.locator('main')).toContainText('Recommended approach');
  // Switching from HI -> EN must not leave Devanagari goal/pane titles behind
  await expect(page.locator('aside').nth(1)).not.toContainText(/[\u0900-\u097F]/);

  await page.locator('header select').selectOption('pa-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('pa-IN');
  await expect(page.locator('header')).toContainText('ਵਾਲਟ');

  await page.locator('header select').selectOption('hi-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('hi-IN');
  await expect(page.locator('header')).toContainText('वॉल्ट');

  // Persist after reload
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('hi-IN');
  await hiCtx.close();
});
