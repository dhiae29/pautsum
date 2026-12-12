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
  // 75 mm to the hole centre minus its 1.5 mm radius; depth 2·25 − 73.5·cos 60°; surface 73.5·sin 60°.
  await expect(page.getByTestId('ut-a-s')).toHaveText('73.50 mm');
  await expect(page.getByTestId('ut-a-depth')).toHaveText('13.25 mm');
  await expect(page.getByTestId('ut-a-surface')).toHaveText(/^63\.6[56] mm$/);
});

test('UT DAC and TCG: two holes recorded, TCG brings the deeper one to the DAC level', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('preset-straight-sdh').click();
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
  await page.getByTestId('ut-dac-record').click();
  await page.getByTestId('gateA-start').fill('30');
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^34\.0\d mm$/);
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
  await expect(page.getByTestId('ut-a-s')).toHaveText('73.50 mm');
  await page.getByTestId('ut-load').setInputFiles({ name: 'setup.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('ut-a-s')).toHaveText(/^100\.0\d mm$/);
  await expect(page.getByTestId('ut-kind')).toHaveValue('straight');
});

test('typing digit by digit gives the typed number; leaving the field applies the limits', async ({ page }) => {
  await page.goto('./#tofd');
  const type = async (id: string, text: string): Promise<void> => { const f = page.getByTestId(id); await f.click(); await f.press('ControlOrMeta+a'); await f.pressSequentially(text); };
  await type('tofd-angle', '45');
  await expect(page.getByTestId('tofd-angle')).toHaveValue('45');
  await type('tofd-thickness', '25');
  await expect(page.getByTestId('tofd-thickness')).toHaveValue('25');
  await expect(page.getByTestId('pcs-out')).toHaveText('33.33 mm'); // 2 · (2/3) · 25 · tan 45°
  await type('tofd-thickness', '2'); // below the 5 mm limit
  await expect(page.getByTestId('pcs-out')).toHaveText('33.33 mm');
  await page.getByTestId('tofd-thickness').blur();
  await expect(page.getByTestId('tofd-thickness')).toHaveValue('5');
  await expect(page.getByTestId('pcs-out')).toHaveText('6.67 mm');
});

test('a setup file with bad values is refused with a message and changes nothing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#ut');
  await page.getByTestId('ut-thickness').fill('40');
  const buffer = Buffer.from(JSON.stringify({ format: 'ultrasim-ut-setup', version: 1, state: { materialId: 'steel' } }));
  await page.getByTestId('ut-load').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('ut-load-error')).toBeVisible();
  await expect(page.getByTestId('ut-thickness')).toHaveValue('40');
  await page.getByTestId('preset-angle-60').click();
  await expect(page.getByTestId('ut-a-s')).toHaveText('73.50 mm');
  expect(errors).toEqual([]);
});

test('settings survive a change of tab', async ({ page }) => {
  await page.goto('./#ut');
  await page.getByTestId('ut-thickness').fill('40');
  await page.getByTestId('nav-tofd').click();
  await page.getByTestId('tofd-thickness').fill('30');
  await page.getByTestId('nav-ut').click();
  await expect(page.getByTestId('ut-thickness')).toHaveValue('40');
  await page.getByTestId('nav-tofd').click();
  await expect(page.getByTestId('tofd-thickness')).toHaveValue('30');
});

test('an impossible wedge clears the A-scan instead of keeping the old one', async ({ page }) => {
  await page.goto('./#ut');
  await expect(page.getByTestId('ut-a-s')).toHaveText('73.50 mm');
  const colours = (): Promise<number> => page.getByTestId('ut-ascan').evaluate((c: HTMLCanvasElement) => new Set(new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer)).size);
  expect(await colours()).toBeGreaterThan(1);
  await page.getByTestId('ut-material').selectOption('copper');
  await page.getByTestId('ut-angle').fill('85');
  await expect(page.getByTestId('ut-a-none')).toBeVisible();
  await expect.poll(colours).toBe(1);
});

test('clicking the same example twice gives the same gain, and a later edit leaves the gain alone', async ({ page }) => {
  await page.goto('./#ut');
  const gain = page.getByTestId('ut-gain'), preset = page.getByTestId('preset-straight-bw');
  await preset.click();
  await expect(page.getByTestId('ut-a-amp')).toHaveText(/^(7[5-9]|8[0-5]) %$/);
  const first = await gain.inputValue();
  await preset.click();
  await expect(gain).toHaveValue(first);
  await page.getByTestId('ut-frequency').fill('4');
  await expect(page.getByTestId('ut-near-field')).toHaveText('16.95 mm'); // D² f / 4c
  await expect(gain).toHaveValue(first);
});

test('TOFD on a 100 mm wall: PCS 230.94 mm, no block to lengthen', async ({ page }) => {
  await page.goto('./#tofd');
  await page.getByTestId('tofd-thickness').fill('100');
  await expect(page.getByTestId('pcs-out')).toHaveText('230.94 mm');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('French: field limits are translated and not rounded', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('language').selectOption('fr');
  await page.getByTestId('nav-ut').click();
  await expect(page.locator('label', { has: page.getByTestId('ut-frequency') })).toContainText('0,5 à 20 MHz');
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

test('TOFD dead zones: 11.58 / 3.57 mm at 5 MHz, lateral one shrinks to 8.11 mm at 10 MHz', async ({ page }) => {
  // Hand values: S = 28.868 mm, tau = 0.758 us (5 MHz, 60 %), d = sqrt((S + c tau/2)^2 - S^2), c = 5900 m/s.
  await page.goto('./#tofd');
  await expect(page.getByTestId('tofd-dz-lateral')).toHaveText('11.58 mm');
  await expect(page.getByTestId('tofd-dz-backwall')).toHaveText('3.57 mm');
  await page.getByTestId('tofd-frequency').fill('10');
  await expect(page.getByTestId('tofd-dz-lateral')).toHaveText('8.11 mm');
});

test('TOFD flaw readings: centred crack reads true, 10 mm off-centre reads 13.69 mm', async ({ page }) => {
  await page.goto('./#tofd');
  await expect(page.getByTestId('flaw-0-measured')).toHaveText('13.00 mm');
  await expect(page.getByTestId('flaw-0-height')).toHaveText('5.00 mm');
  // Off-centre by 10 mm: half path = (|(S+10, 13)| + |(S-10, 13)|)/2 = 31.951 mm, depth = sqrt(31.951^2 - S^2) = 13.69 mm.
  await page.getByTestId('flaw-0-offset').fill('10');
  await expect(page.getByTestId('flaw-0-measured')).toHaveText('13.69 mm');
});

test('TOFD D-scan: clicking places the cursor and reads a depth inside the wall', async ({ page }) => {
  await page.goto('./#tofd');
  const cv = page.getByTestId('tofd-dscan');
  await expect(page.getByTestId('tofd-bw-amp')).toHaveText(/%$/);
  const box = await cv.boundingBox();
  if (!box) throw new Error('no D-scan');
  // Upper quarter of the plot: between the lateral wave and the back wall.
  await cv.click({ position: { x: box.width * 0.5, y: box.height * 0.25 } });
  await expect(page.getByTestId('tofd-cursor-time')).toHaveText(/µs$/);
  const depth = parseFloat((await page.getByTestId('tofd-cursor-depth').textContent()) ?? '');
  expect(depth).toBeGreaterThan(0);
  expect(depth).toBeLessThan(25);
});

test('TOFD shadowing: a crack reaching the back wall hides the back-wall echo under it', async ({ page }) => {
  await page.goto('./#tofd');
  await page.getByTestId('flaw-0-depth').fill('17');
  await page.getByTestId('flaw-0-size').fill('8');
  const amp = async (): Promise<number> => parseFloat((await page.getByTestId('tofd-bw-amp').textContent()) ?? 'NaN');
  await page.getByTestId('tofd-position').fill('0.075');
  await expect(page.getByTestId('tofd-bw-amp')).toHaveText(/^\d+ %$/);
  await expect.poll(amp).toBeGreaterThan(20);
  const away = await amp();
  await page.getByTestId('tofd-position').fill('0.04');
  await expect.poll(amp).toBeLessThan(away * 0.2);
});

test('TOFD in Arabic: right-to-left with no horizontal scrolling', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('language').selectOption('ar');
  await page.getByTestId('nav-tofd').click();
  await expect(page.getByTestId('pcs-out')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('PAUT: sector scan reads the hole at its near edge; a click and the button choose the beam', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#paut');
  await expect(page.getByTestId('paut-scan-image')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.getByTestId('paut-field')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.getByTestId('paut-natural')).toHaveText('54.6°'); // asin(sin 36° · 3230/2330)
  // hole centre (28, 15) mm, exit point 7.00 mm: hypot(21, 15) − 1 = 24.81 mm
  await expect(page.getByTestId('paut-a-s')).toHaveText(/^24\.[789]\d mm$/);
  await page.getByTestId('paut-scan-image').click({ position: { x: 60, y: 120 } });
  await expect(page.getByTestId('paut-beam-name')).not.toHaveText('55.0°');
  await page.getByTestId('paut-strongest').click();
  await expect(page.getByTestId('paut-a-amp')).toHaveText(/^(79|80|81) %$/);
  expect(errors).toEqual([]);
});

test('PAUT: a coarse array warns about grating lobes; the second leg is read as leg 2', async ({ page }) => {
  await page.goto('./#paut');
  await page.getByTestId('arr-preset-grating').click();
  await expect(page.getByRole('alert')).toContainText('Grating lobes');
  await page.getByTestId('arr-preset-leg2').click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByTestId('paut-scan-image')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await page.getByTestId('paut-strongest').click();
  await expect(page.getByTestId('paut-a-leg')).toHaveText('2');
});

test('TFM: same set-up as PAUT, the hole is imaged at its near edge, cost is shown', async ({ page }) => {
  await page.goto('./#paut');
  await page.getByTestId('arr-elements').fill('24');
  await page.getByTestId('nav-tfm').click();
  await expect(page.getByTestId('arr-elements')).toHaveValue('24');
  await expect(page.getByTestId('tfm-signals')).toHaveText('576');
  await expect(page.getByTestId('tfm-image')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await expect(page.getByTestId('tfm-spot-0-z')).toHaveText(/^14\.\d\d mm$/);
  await expect(page.getByTestId('tfm-time')).toHaveText(/ s$/);
});

test('PAUT and TFM in Arabic: right-to-left with no horizontal scrolling', async ({ page }) => {
  await page.goto('./#settings');
  await page.getByTestId('language').selectOption('ar');
  for (const r of ['paut', 'tfm']) {
    await page.getByTestId(`nav-${r}`).click();
    await expect(page.getByTestId('arr-elements')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), r).toBeLessThanOrEqual(0);
  }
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
  await expect(summary).toContainText('61 pass');
});

test('no horizontal scrolling on the main screens', async ({ page }) => {
  for (const r of ['ut', 'tofd', 'paut', 'tfm', 'validation', 'settings']) {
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
  for (const r of ['ut', 'tofd', 'paut', 'tfm', 'validation']) await page.goto(`./#${r}`);
  await page.goto('./legacy/index.html');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
});
