import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* ignore */ } });
});

test('first screen shows the planning-aid disclaimer and the four workspaces', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByTestId('disclaimer')).toContainText('Planning and training aid only');
  for (const k of ['ut', 'tofd', 'paut', 'tfm']) await expect(page.getByTestId(`nav-${k}`)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('UT straight beam: Ø10 mm 5 MHz near field 21.19 mm, back wall gated at 100 mm and set to 80 %', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('preset-straight-bw').click();
  await expect(page.getByTestId('ut-near-field')).toHaveText('21.19 mm');
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
});

test('UT angle beam: 60° shear from acrylic, hole read on the second leg', async ({ page }) => {
  await page.goto('./#ut');
  // Library acrylic is 2750 m/s (cited), so the wedge angle is asin(sin 60° · 2750/3230) = 47.5°.
  await expect(page.getByTestId('ut-wedge-angle')).toHaveText('47.5°');
  await expect(page.getByTestId('ut-crit1')).toHaveText('27.8°');
  await expect(page.getByTestId('ut-crit2')).toHaveText('58.4°');
  await expect(page.getByTestId('ut-a-s')).toHaveText('75.00 mm');
  await expect(page.getByTestId('ut-a-depth')).toHaveText('12.50 mm');
  await expect(page.getByTestId('ut-a-surface')).toHaveText('64.95 mm');
});

test('UT DAC and TCG: two holes recorded, TCG brings the deeper one to the DAC level', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('preset-straight-sdh').click();
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
  await page.getByTestId('ut-dac-record').click();
  await page.getByTestId('gateA-start').fill('30');
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^35\.0\d mm$/);
  await page.getByTestId('ut-dac-record').click();
  await expect(page.getByTestId('ut-a-dac')).toHaveText(/^[+-]0\.0 dB$/);
  const before = await page.getByTestId('ut-a-amp').textContent();
  await page.getByTestId('ut-tcg').check();
  await expect(page.getByTestId('ut-a-amp')).not.toHaveText(before ?? '');
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
});

test('UT V1 block: 60° probe on the R100 centre reads the arc at 100 mm', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('preset-v1-r100').click();
  await expect(page.getByTestId('ut-block')).toHaveValue('v1-iso2400');
  await expect(page.getByTestId('ut-block-note')).toContainText('1.5 or 3.0 mm');
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^(99\.9\d|100\.0\d) mm$/);
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
});

test('UT library: a rectangular angle-probe record sets the probe; editing it returns to custom', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('ut-library').selectOption('generic-angle-2MHz-20x22-S45');
  await expect(page.getByTestId('ut-shape')).toHaveValue('rect');
  await expect(page.getByTestId('ut-crystal-b')).toBeVisible();
  await expect(page.getByTestId('ut-angle')).toHaveValue('45');
  await page.getByTestId('ut-diameter').fill('12');
  await expect(page.getByTestId('ut-library')).toHaveValue('');
});

test('UT setup file: save, change, load back', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('preset-straight-bw').click();
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ut-save').click()]);
  // Read from Playwright's short temp path: test output paths here can pass the Windows 260-character limit.
  const buffer = await readFile(await dl.path());
  expect(JSON.parse(buffer.toString('utf8')).format).toBe('ultrasim-ut-setup');
  await page.getByTestId('preset-angle-60').click();
  await expect(page.getByTestId('ut-a-s')).toHaveText('75.00 mm');
  await page.getByTestId('ut-load').setInputFiles({ name: 'setup.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  await expect(page.getByTestId('ut-kind')).toHaveValue('straight');
});

test('units toggle converts at the UI edge', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('units').selectOption('inch');
  await page.getByTestId('nav-ut').click();
  await page.getByTestId('preset-straight-bw').click();
  await expect(page.getByTestId('ut-near-field')).toHaveText('0.834 in');
});

test('TOFD: 25 mm, 60° gives PCS 57.74 mm and lateral 9.79 µs', async ({ page }) => {
  await page.goto('./#tofd');
  await expect(page.getByTestId('pcs-out')).toHaveText('57.74 mm');
  await expect(page.getByTestId('t-lateral')).toHaveText('9.79 µs');
});

test('Arabic switches the page to right-to-left', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByTestId('nav-ut').click();
  await expect(page.getByTestId('ut-a-s')).toBeVisible();
  const utOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(utOverflow).toBeLessThanOrEqual(0);
});

test('Validation page runs the cases in a worker with no failures', async ({ page }) => {
  await page.goto('./#validation');
  const summary = page.getByTestId('val-summary');
  await expect(summary).toBeVisible({ timeout: 30_000 });
  await expect(summary).toHaveAttribute('data-fail', '0');
  await expect(summary).toContainText('44 pass');
});

test('no horizontal scrolling on the main screens', async ({ page }) => {
  for (const r of ['ut', 'tofd', 'validation', 'settings']) {
    await page.goto(`./#${r}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, r).toBeLessThanOrEqual(0);
  }
});

test('works offline after the service worker installs', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('disclaimer')).toBeVisible();
  await page.goto('./#validation');
  await expect(page.getByTestId('val-summary')).toHaveAttribute('data-fail', '0', { timeout: 30_000 });
  await context.setOffline(false);
});

test('no requests leave the site (no fonts, analytics or third-party scripts)', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url()); });
  for (const r of ['ut', 'tofd', 'validation']) await page.goto(`./#${r}`);
  await page.goto('./legacy/index.html');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
});
