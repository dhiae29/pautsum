import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// The one-file build must work from a double-click: file:// address, no server, nothing loaded from anywhere else.
const url = pathToFileURL('release/UltraSim-NDT.html').href;

test('one-file version: every page computes when opened straight from disk', async ({ page }) => {
  const errors: string[] = [], requests: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && r.url().split('#')[0] !== url) requests.push(r.url()); });
  await page.goto(url);
  await page.getByTestId('preset-straight-bw').click();
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  await page.getByTestId('nav-tofd').click();
  await expect(page.getByTestId('tofd-ascan')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await page.getByTestId('nav-paut').click();
  await expect(page.getByTestId('paut-scan-image')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.getByTestId('paut-field')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.locator('.legacy')).toHaveCount(0);
  await page.getByTestId('nav-tfm').click();
  await expect(page.getByTestId('tfm-image')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await page.getByTestId('nav-validation').click();
  await expect(page.getByText('61 pass')).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
});

test('one-file version inside a sandboxed frame (as on claude.ai): computes, and saves through the host', async ({ page }) => {
  // The frame has no storage, no downloads and a strict policy; the host offers window.claude instead.
  await page.addInitScript(() => {
    const w = window as unknown as { claude: unknown; saved: string[]; refuse: boolean };
    w.saved = []; w.refuse = false;
    w.claude = { use: async () => ({ save: async (f: { filename: string; data: string }) => { if (w.refuse) throw { code: 'unavailable' }; w.saved.push(f.filename, f.data); } }) };
  });
  const csp = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:";
  const body = await readFile('release/UltraSim-NDT.html', 'utf8');
  await page.route('https://host.test/**', (r) => r.request().url().endsWith('/frame')
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', headers: { 'content-security-policy': csp }, body })
    : r.fulfill({ contentType: 'text/html', body: '<iframe src="/frame" sandbox="allow-scripts" style="width:100%;height:2000px;border:0"></iframe>' }));
  await page.goto('https://host.test/');
  const f = page.frameLocator('iframe'), frame = page.frames()[1]!;
  await f.getByTestId('preset-straight-bw').click();
  await expect(f.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  await f.getByTestId('ut-save').click();
  await expect.poll(() => frame.evaluate(() => (window as unknown as { saved: string[] }).saved[0])).toBe('ultrasim-ut-setup.json');
  await expect(f.getByRole('alert')).toHaveCount(0);
  await frame.evaluate(() => { (window as unknown as { refuse: boolean }).refuse = true; });
  await f.getByTestId('ut-save').click();
  await expect(f.getByRole('alert')).toContainText('The file was not saved.');
  await f.getByTestId('nav-tfm').click();
  await expect(f.getByTestId('tfm-image')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
});
