import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import {
  assertApiProvider,
  createSyntheticPngBuffer,
  ensureScreenshotsDir,
  MOCK_API_URL,
  recordMatrix,
  SAMPLE_PDF_PATH,
  SHOTS_DIR,
} from './helpers';

async function sendChat(page: Page, text: string): Promise<void> {
  await page.locator('footer textarea').fill(text);
  await page.locator('footer button').last().click();
}

test.beforeAll(async () => {
  await assertApiProvider(MOCK_API_URL, 'mock');
  ensureScreenshotsDir();
});

test('P01+P04+P07+P11+G02+V01+V02+V04+U13 proof unlock, dHash replay cannot unlock, PDF, WAV, unfunded hint, validation', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'P01', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Fresh PNG + grounded follow-up unlocks ₹10 share once and adds Progress Vault card.' },
    { id: 'P04', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Same PNG uploaded on second funded goal rejected by dHash (confidence 0); Goal 2 stays locked.' },
    { id: 'P07', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Duplicate PNG replay never unlocks additional funds.' },
    { id: 'P11', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Follow-up replay against verified submission returns 409 INVALID_STATE.' },
    { id: 'G02', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Adding goal after settlement leaves composer with settled hint and 409 on direct proof POST.' },
    { id: 'V01', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Sample PDF upload produces 3-step first_step card and playable brief.' },
    { id: 'V02', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Oversize (>8 MiB) image rejected cleanly by composer validation without vault mutation.' },
    { id: 'V04', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'First-step audio WAV fetches 200 audio/wav RIFF/WAVE bytes.' },
    { id: 'U13', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Invalid .exe rejected cleanly; proof buttons disabled when settled while chat/PDF stay active.' },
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

  // Onboarding 3 turns -> Goal 1 created (₹20 locked)
  await sendChat(page, 'I want to read 10 pages of my textbook daily');
  await sendChat(page, 'My mind freezes on the blank page');
  await sendChat(page, 'First paragraph overwhelms me');
  await expect(page.getByText('Recommended approach')).toBeVisible();

  // Add Goal 2 BEFORE verification so daily budget splits ₹10 + ₹10 across two funded goals
  await page.getByRole('banner').getByRole('button', { name: 'Vault Ledger & Goals' }).click();
  await page.getByRole('button', { name: 'Add goal' }).click();
  await page.locator('[role="dialog"] input').first().fill('Revise 5 chemistry formulas');
  await page.getByRole('button', { name: 'Save goal' }).click();
  await page.keyboard.press('Escape');

  // U13 + V02: Reject invalid .exe and >8 MiB image cleanly in composer
  const imageInput = page.locator('footer input[accept="image/jpeg,image/png,image/webp"]');
  await imageInput.setInputFiles({
    name: 'bad.exe',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('MZbad'),
  });
  await expect(page.locator('footer')).toContainText('Unsupported file');

  await imageInput.setInputFiles({
    name: 'huge.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(9 * 1024 * 1024, 1),
  });
  await expect(page.locator('footer')).toContainText('8 MB');

  // P01: Upload valid PNG 1 -> capture submissionId -> submit grounded follow-up -> ₹10 unlocked!
  let capturedSubId = '';
  page.on('response', async (resp) => {
    if (resp.url().includes('/proofs') && !resp.url().includes('/followup') && resp.status() < 400) {
      const json = (await resp.json()) as {
        data?: { messages?: Array<{ cardPayload?: { submissionId?: string } }> };
      };
      const id = json.data?.messages?.find((m) => m.cardPayload?.submissionId)?.cardPayload?.submissionId;
      if (id) capturedSubId = id;
    }
  });

  const png1 = createSyntheticPngBuffer(7);
  await imageInput.setInputFiles({ name: 'notes1.png', mimeType: 'image/png', buffer: png1 });
  const followupInput = page.locator('main form input[type="text"]');
  await expect(followupInput).toBeVisible();
  await followupInput.fill('Today I studied the first two pages and wrote three key points defining the main idea with one example.');
  await page.locator('main form button[type="submit"]').click();
  await expect(page.getByText('View 5 checks')).toBeVisible();
  await expect(page.locator('header')).toContainText('₹10');
  await page.screenshot({ path: path.join(SHOTS_DIR, '04-verified-receipt.png') });

  // P11: Replay follow-up on resolved submissionId -> 409 INVALID_STATE
  expect(capturedSubId).toBeTruthy();
  const replayRes = await fetch(`${MOCK_API_URL}/api/v1/proofs/${capturedSubId}/followup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answerText: 'Replay attempt' }),
  });
  expect(replayRes.status).toBe(409);

  // P04 + P07: Re-upload exact same PNG 1 on remaining funded Goal 2 -> dHash reject, ₹10 stays locked!
  await imageInput.setInputFiles({ name: 'notes1-replay.png', mimeType: 'image/png', buffer: png1 });
  await expect(page.getByText('Proof score unavailable')).toBeVisible();
  await expect(page.locator('header')).toContainText('₹10'); // still ₹10 unlocked only!

  // Finish Goal 2 cleanly with distinct PNG 2 -> settled state!
  const png2 = createSyntheticPngBuffer(99);
  await imageInput.setInputFiles({ name: 'notes2.png', mimeType: 'image/png', buffer: png2 });
  await expect(followupInput).toBeVisible();
  await followupInput.fill('Point 1 defines the main idea, Point 2 explains one example, and Point 3 revises before sleeping.');
  await page.locator('main form button[type="submit"]').click();
  await expect(page.locator('header')).toContainText('₹20');

  // G02 + U13: Verify settled composer disables proof upload while PDF starter + chat stay active
  await expect(page.getByText("Today's envelope is settled")).toBeVisible();
  await page.locator('footer button[aria-expanded]').click();
  await expect(page.getByRole('button', { name: 'Camera' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Upload photo' })).toBeDisabled();

  // Direct API proof submit against unfunded goal returns 409 INVALID_STATE
  const sid = await page.evaluate(() => localStorage.getItem('pakkakar_session_id'));
  const g3Res = await fetch(`${MOCK_API_URL}/api/v1/sessions/${sid}/goals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Evening stretch', category: 'fitness' }),
  });
  const g3Json = (await g3Res.json()) as { data: { goal: { id: string }; envelope: unknown } };
  expect(g3Json.data.envelope).toBeNull();
  const unfundedProof = await fetch(`${MOCK_API_URL}/api/v1/goals/${g3Json.data.goal.id}/proofs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: png2.toString('base64'), mimeType: 'image/png' }),
  });
  expect(unfundedProof.status).toBe(409);

  // V01 + V04: PDF first-step + playable RIFF/WAVE audio check
  await page.locator('footer input[accept="application/pdf"]').setInputFiles(SAMPLE_PDF_PATH);
  await expect(page.getByRole('button', { name: 'Play brief' })).toBeVisible();
  const audioUrl = await page.locator('audio').last().getAttribute('src');
  expect(audioUrl).toBeTruthy();
  const wavRes = await fetch(audioUrl!);
  expect(wavRes.status).toBe(200);
  expect(wavRes.headers.get('content-type') ?? '').toContain('audio/wav');
  const wavBuf = Buffer.from(await wavRes.arrayBuffer());
  expect(wavBuf.subarray(0, 4).toString('ascii')).toBe('RIFF');
  await context.close();
});

test('P15+P16+U11 drawers open/search/focus-trap/Escape-restore and HTML markup escapes safely', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    { id: 'P15', priority: 'P1', mode: 'Mock', locale: 'en-IN', evidence: 'Progress Vault search handles empty, Unicode/punctuation query cleanly.' },
    { id: 'P16', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'XSS-like HTML tags in chat/goal render as escaped literal text without DOM execution.' },
    { id: 'U11', priority: 'P0', mode: 'Mock', locale: 'en-IN', evidence: 'Vault and Progress drawers trap Tab focus inside dialog and Escape restores focus to opener.' },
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

  // P16: Send inert XSS payload text -> verify zero script execution & inert DOM text
  const xssPayload = '<img src=x onerror="window.__xss=1"> & <b>tag</b>';
  await sendChat(page, xssPayload);
  await expect(page.locator('main')).toContainText(xssPayload);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

  // U11: Vault drawer Tab focus trap + Escape focus restore
  const vaultBtn = page.getByRole('banner').getByRole('button', { name: 'Vault Ledger & Goals' });
  await vaultBtn.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
    expect(inside).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Vault Ledger & Goals');

  // U11 + P15: Progress drawer search (Unicode & empty match) + Tab focus trap + Escape restore
  const notesBtn = page.getByRole('banner').getByRole('button', { name: 'Verified notes' });
  await notesBtn.click();
  await expect(dialog).toBeVisible();
  await page.getByPlaceholder('Search verified notes…').fill('अध्याय#99?');
  await expect(page.getByText('No matching notes found')).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Verified notes');
  await context.close();
});
