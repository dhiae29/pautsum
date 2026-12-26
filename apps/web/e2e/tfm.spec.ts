import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

// This project starts the browser with WebGPU on. Without a graphics card the browser makes one in software,
// so the GPU sum and the processor sum can be compared here. Speed on a real GPU is not measured here.
let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Plate, TFM/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
test.afterEach(() => expect(problems).toEqual([]));

const panel = (page: Page) => page.locator('section[aria-label="TFM"]');
const done = (page: Page) =>
  expect(panel(page).locator('[aria-busy=false] canvas').first()).toBeVisible({ timeout: 90_000 });
const numbers = (text: string) =>
  [...text.replace(/−/g, '-').matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));

test('the GPU and the processor give the same picture, and a hole shows where it is', async ({ page }) => {
  test.setTimeout(240_000);
  await done(page);
  const check = panel(page).getByText(/they differ by/);
  await expect(check).toBeVisible();
  // ARCHITECTURE: GPU and workers agree within 0.1 %.
  const share = /differ by ([\d.]+) %/.exec(await check.innerText())?.[1];
  expect(Number(share)).toBeLessThan(0.1);
  await expect(panel(page).getByText(/Worked out on (a|the) GPU/)).toBeVisible();

  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Flaws/ })
    .click();
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Side-drilled hole' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  await done(page);
  // The 3 mm hole is at 0 mm across and 10 mm deep. Its echo comes from the side the sound meets:
  // with TT-T from below, after the back wall. So the brightest pixel lies on its edge, 1.5 mm from its middle.
  const [, x = NaN, z = NaN] = numbers(
    await panel(page)
      .getByText(/^Highest:/)
      .innerText(),
  );
  expect(Math.abs(Math.hypot(x, z - 10) - 1.5)).toBeLessThan(0.5);
  await axe(page);
});

test('path sets show their level, and a click chooses one', async ({ page }) => {
  test.setTimeout(240_000);
  await panel(page).getByRole('button', { name: 'Path sets' }).click();
  const sets = panel(page).getByRole('radio');
  await expect(sets).toHaveCount(21);
  await expect(panel(page).getByRole('radio', { name: /^T-T/ })).toContainText('dB', { timeout: 120_000 });
  const set = panel(page).getByRole('radio', { name: /^LL-L\b/ });
  await set.click();
  await expect(set).toHaveAttribute('aria-checked', 'true');
  await panel(page).getByRole('button', { name: 'Spot size' }).click();
  await expect(panel(page).getByTestId('grid-check')).toContainText('dB', { timeout: 120_000 });
  await axe(page);
});

test('adaptive TFM in water finds its stand, and every way to add up gives a picture', async ({ page }) => {
  test.setTimeout(300_000);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /adaptive TFM/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Groups/ })
    .click();
  // The probe leans 1.5 degrees and stands 1 mm too high. The array reads that from the surface echo.
  await expect(panel(page).getByTestId('stand')).toContainText(/angle 1\.5.*height 26/, { timeout: 90_000 });
  // One of the two echoes is the highest: the top of the 3 mm hole at 5 mm across, or the 25 mm back wall.
  const right = async () => {
    const [, x = NaN, z = NaN] = numbers(
      await panel(page)
        .getByText(/^Highest:/)
        .innerText(),
    );
    expect(Math.abs(z - 25) < 0.5 || Math.hypot(x - 5, z - 10.5) < 1, `${x} mm, ${z} mm`).toBe(true);
  };
  await right();
  for (const [method, says] of [
    ['saft', 'SAFT: each element hears only its own echo'],
    ['pwi', 'PWI: the array sends flat waves'],
    ['pci', 'every pair of elements is in step'],
  ] as const) {
    await page.getByLabel('Way to add up').selectOption(method);
    await expect(panel(page).getByText(says)).toBeVisible({ timeout: 90_000 });
    await done(page);
    if (method !== 'pwi') await right();
  }
  await expect(page.getByLabel('Gain', { exact: true })).toHaveCount(0);
  await axe(page);
});
