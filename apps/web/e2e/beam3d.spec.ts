import { fromTemplate, LIBRARY, newGroup, writeProject, type Group, type Probe } from '@ultrasim/core';
import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

test.setTimeout(120_000);

const open = async (page: Page, template: RegExp) => {
  await command(page, 'New from a template');
  await page.getByRole('dialog').getByRole('button', { name: template }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await command(page, 'Beam in space');
};
const ready = async (page: Page) => {
  await expect(page.getByText('Echo at -6 dB, across the beam')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Working out the field…')).toBeHidden({ timeout: 60_000 });
};
const fact = (page: Page, name: string) =>
  page
    .getByRole('term')
    .filter({ hasText: name })
    .evaluate((e) => parseFloat(e.nextElementSibling?.textContent ?? ''));

test('a beam in space: two cuts, and its size changes with the depth', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await start(page);
  await open(page, /^Plate, single V/);
  await ready(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img')).toHaveCount(2);
  await expect(dialog).toContainText('This probe has one row');
  expect(await fact(page, 'Skew to the strongest place')).toBeCloseTo(0, 1);
  const deep = page.getByRole('slider', { name: 'Depth of the level cut' });
  await deep.focus();
  await page.keyboard.press('End');
  await ready(page);
  const far = await fact(page, 'across the beam');
  await deep.fill('0.01');
  await ready(page);
  // Near the probe the beam is still as broad as the elements are long; it is narrowest where they focus by nature.
  expect(Math.abs((await fact(page, 'across the beam')) - far)).toBeGreaterThan(0.5);
  await axe(page);
  expect(problems).toEqual([]);
});

test('TFM has no beam in space, and the window says so', async ({ page }) => {
  await start(page);
  await open(page, /^Plate, TFM/);
  await expect(page.getByRole('dialog')).toContainText('No beam to show');
});

test('a matrix probe turns its beam, and the limit of its rows is shown', async ({ page }) => {
  await start(page);
  const plate = fromTemplate('plate', 'Matrix');
  const probe = LIBRARY.find((e) => e.record.name.startsWith('5M16x4-A11'))?.record as Probe;
  const group = {
    ...newGroup('Matrix', probe, (plate.groups[0] as Group).wedge),
    angleFrom: 50,
    angleTo: 50,
    active: 8,
  };
  const chooser = page.waitForEvent('filechooser');
  await command(page, 'Open project file');
  await (
    await chooser
  ).setFiles({
    name: 'matrix.json',
    mimeType: 'application/json',
    buffer: Buffer.from(writeProject({ ...plate, groups: [group] })),
  });
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Matrix');
  await command(page, 'Beam in space');
  await ready(page);
  const turn = page.getByRole('slider', { name: 'Electronic skew' });
  await turn.fill('10');
  await ready(page);
  expect(await fact(page, 'Skew to the strongest place')).toBeGreaterThan(5);
  const limit = page.getByText('Skew limit at this angle: 12.2°');
  await expect(limit).toHaveClass(/text-mute/);
  await turn.fill('-15');
  await expect(limit).toHaveClass(/text-bad/);
  await axe(page);
});
