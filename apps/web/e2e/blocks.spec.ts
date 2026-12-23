import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { axe, command, start } from './helpers.ts';

const open = async (page: Page) => {
  await command(page, 'Calibration blocks');
  return page.getByRole('dialog', { name: 'Calibration blocks' });
};

test('a block is copied, changed, drawn, saved and opened again', async ({ page }) => {
  await start(page);
  const window = await open(page);
  await expect(window.getByLabel('Width', { exact: true })).toBeDisabled();
  await axe(page);
  // The drawing is to scale: hole H1 of the first block lies 60 mm from the left end and 10 mm deep.
  const place = await window.locator('svg').evaluate((svg) => {
    const corners = (svg.querySelector('polygon')?.getAttribute('points') ?? '')
      .split(' ')
      .map((p) => p.split(',').map(Number) as [number, number]);
    const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
    const hole = svg.querySelector('circle');
    const part = (v: string, all: number[]) =>
      (Number(hole?.getAttribute(v)) - Math.min(...all)) / (Math.max(...all) - Math.min(...all));
    return [part('cx', xs), part('cy', ys)];
  });
  expect(place[0]).toBeCloseTo(60 / 300, 6);
  expect(place[1]).toBeCloseTo(10 / 50, 6);
  await window.getByRole('button', { name: 'Make a copy to change' }).click();
  const thickness = window.getByLabel('Thickness or wall');
  await thickness.fill('60');
  await thickness.press('Enter');
  await expect(window.getByRole('img', { name: /Workshop drawing/ })).toContainText('60 mm');

  // The deepest hole is at 40 mm: a thinner block is refused and nothing changes.
  await thickness.fill('41');
  await thickness.press('Enter');
  await expect(window.getByRole('alert')).toHaveText('A side-drilled hole would leave the block');
  await expect(thickness).toHaveValue('60');

  await window.getByRole('button', { name: 'Add a notch' }).click();
  await expect(window.getByRole('img', { name: /Workshop drawing/ })).toContainText('N1');
  const download = page.waitForEvent('download');
  await window.getByRole('button', { name: 'Save block file' }).click();
  const file = await (await download).path();
  expect(JSON.parse(await readFile(file, 'utf8')).block).toMatchObject({ thickness: 0.06, source: null });

  await window.getByRole('button', { name: /^Delete/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(thickness).toHaveValue('50');
  const chooser = page.waitForEvent('filechooser');
  await window.getByRole('button', { name: 'Open block file' }).click();
  await (await chooser).setFiles(file);
  await expect(thickness).toHaveValue('60');

  // A curved block without its radius is not drawn, and the radius is not guessed.
  await window.getByLabel('Shape').selectOption('curved');
  await expect(window.getByText('1 size is missing')).toBeVisible();
  await expect(window.getByRole('img', { name: /Workshop drawing/ })).toBeHidden();

  // On paper: the block, not the project.
  await window.getByLabel('Radius', { exact: true }).fill('300');
  await window.getByLabel('Radius', { exact: true }).press('Enter');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('article.report')).toHaveCount(1);
  await expect(page.locator('article.report')).toContainText('From the left end');
  await expect(window).toBeHidden();
});

test('an instrument with wrong settings is put right with the block', async ({ page }) => {
  await start(page);
  await command(page, 'New from a template');
  await page.getByRole('button', { name: /^Plate, single V/ }).click();
  const window = await open(page);
  await window.getByRole('tab', { name: 'Calibrate on this block' }).click();
  const off = window.getByRole('table').first().locator('tbody td:last-child');
  await expect(off.first()).not.toHaveText('0 mm');
  const step = (name: string) => window.getByRole('region', { name });
  await step('1. Speed of sound').getByRole('button', { name: 'Work it out' }).click();
  await step('2. Wedge delay').getByRole('button', { name: 'Work it out' }).click();
  for (const text of await off.allTextContents()) expect(text).toMatch(/^-?0 mm$/);

  const gain = step('3. Sensitivity').getByRole('button', { name: 'Work it out' });
  await expect(gain).toBeVisible({ timeout: 60_000 });
  await gain.click();
  await expect(step('3. Sensitivity').getByLabel('Gain against the reference')).toHaveValue(/^-?0$/);
  await expect(step('4. TCG').getByRole('row').nth(1)).toContainText('80 %');
  await step('5. Encoder').getByRole('button', { name: 'Work it out' }).click();
  await expect(step('5. Encoder').getByLabel('Encoder steps')).toHaveValue('10');
  await axe(page);
});
