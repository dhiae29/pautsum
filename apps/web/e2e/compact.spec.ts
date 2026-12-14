import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { start } from './helpers.ts';

test.beforeEach(({ page }) => start(page));

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id),
  ).toEqual([]);
});

test('tablet: large keys change the weld', async ({ page }) => {
  await page.getByRole('textbox', { name: 'HAZ width' }).fill('12');
  await page.keyboard.press('Enter');
  await expect(page.getByText('HAZ 12 mm')).toBeVisible();
  const small = await page.locator('button:visible, input:visible').evaluateAll((all) =>
    all
      // The box around a number is what a finger meets, not the text inside it.
      .map((e) => ({
        e,
        h: (e.matches('main input') ? (e.parentElement as Element) : e).getBoundingClientRect().height,
      }))
      .filter((x) => x.h < 44)
      .map((x) => `${x.e.textContent || x.e.id}: ${x.h}`),
  );
  expect(small).toEqual([]);
  await page.getByRole('tab', { name: 'Checks' }).click();
  await expect(page.getByText('Nothing wrong with the geometry')).toBeVisible();
});

test('phone: shows the plan, changes nothing', async ({ page }) => {
  await expect(page.getByText('Phone view: read only')).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
  await expect(page.getByText('Root bead height')).toBeAttached();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('HAZ 10 mm')).toBeVisible();
});
