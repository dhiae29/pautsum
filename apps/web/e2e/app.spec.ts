import { test, expect } from '@playwright/test';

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

test('UT probe calculator: Ø10 mm, 5 MHz steel near field is 21.19 mm', async ({ page }) => {
  await page.goto('./#ut');
  await expect(page.getByTestId('near-field')).toHaveText('21.19 mm');
});

test('units toggle converts at the UI edge', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('units').selectOption('inch');
  await page.getByTestId('nav-ut').click();
  await expect(page.getByTestId('near-field')).toHaveText('0.834 in');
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
});

test('Validation page runs the cases in a worker with no failures', async ({ page }) => {
  await page.goto('./#validation');
  const summary = page.getByTestId('val-summary');
  await expect(summary).toBeVisible({ timeout: 30_000 });
  await expect(summary).toHaveAttribute('data-fail', '0');
  await expect(summary).toContainText('21 pass');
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
