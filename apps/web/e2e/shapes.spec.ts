import { expect, test, type Page } from '@playwright/test';
import { CHOICES } from '@ultrasim/core';
import { axe, command, start } from './helpers.ts';

const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const choose = (page: Page, field: string, value: string) =>
  page.locator(`[id="form-${field}"]`).selectOption(value);

test('fittings and joints: each is drawn, and gives no wrong value', async ({ page }) => {
  await start(page);
  await step(page, /^Component/);
  for (const kind of ['elbow', 'reducer', 'tee', 'head', 'edge-joint', 'flange-slip-on', 'flange-socket']) {
    await choose(page, 'part.kind', kind);
    await expect(page.locator('[id="form-part.kind"]')).toHaveValue(kind);
  }
  await expect(page.getByText('The weld has no area')).toHaveCount(0);
  await axe(page);
  // A weld round a pipe has clock positions.
  await step(page, /^Job/);
  await expect(page.getByRole('heading', { name: 'Clock position' })).toBeVisible();
});

test('a repair, and a lack of fusion on its face', async ({ page }) => {
  await start(page);
  await step(page, /^Weld/);
  await page.getByText('Backing, buttering, repair, angle').click();
  const depth = page.getByRole('textbox', { name: /^Repair, depth/ });
  await depth.fill('6');
  await depth.press('Enter');
  await step(page, /^Flaws/);
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Lack of fusion' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  const side = page.locator('[id="form-flaw.side"]');
  // No buttering here, so it is not offered.
  await expect(side.locator('option')).toHaveText([
    'Left of centre',
    'Right of centre',
    'Repair, left',
    'Repair, right',
  ]);
  await side.selectOption('repairBefore');
  await expect(page.getByText('Flaw does not lie in the metal')).toBeVisible();
  const deep = page.getByRole('textbox', { name: /^Depth of its middle/ });
  await deep.fill('3');
  await deep.press('Enter');
  await expect(page.getByText('Flaw does not lie in the metal')).toHaveCount(0);
});

test('a flaw kept in the own list can be put into another project', async ({ page }) => {
  await start(page);
  await step(page, /^Flaws/);
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Branched crack' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  const kinds = await page
    .locator('optgroup option')
    .evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
  expect(kinds.sort()).toEqual([...CHOICES['flaw.kind']].sort());
  await expect(page.getByText(/^Simple model:/)).toBeVisible();
  await page.getByRole('button', { name: 'Keep this flaw' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).first().click();
  await page.reload();
  await expect(page.locator('footer')).toBeVisible();
  await step(page, /^Flaws/);
  await page.getByRole('button', { name: 'Add A', exact: true }).click();
  await expect(page.locator('[id="form-flaw.roughness"], [aria-label^="Roughness"]').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Transverse crack' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  await expect(page.getByText('A crack across the weld gives no echo here')).toBeVisible();
});

test('a clad on the inside: drawn, in the signals, and TFM says that it does not know it', async ({
  page,
}) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await step(page, /^Component/);
  await page.getByLabel('Metal of the clad').selectOption('Stainless steel 347');
  const thick = page.locator('section').getByRole('textbox', { name: 'Clad thickness', exact: true });
  await thick.fill('5');
  await thick.press('Enter');
  await expect(page.getByText(/^The clad is part of the wall thickness/)).toBeVisible();
  await axe(page);
  const signals = page.locator('section[aria-label=Signals]');
  await expect(signals.locator('[aria-busy=false] canvas').first()).toBeVisible({ timeout: 30_000 });
  // In the folded list of what was filled in.
  await expect(signals.getByText(/^The clad is taken as even metal/)).toHaveCount(1);
  // A clad as thick as the wall is refused.
  await thick.fill('90');
  await thick.press('Enter');
  await expect(page.getByText('The clad must be thinner than the wall')).toBeVisible();
  // A typed speed makes it an own metal.
  const speed = page.locator('section').getByRole('textbox', { name: 'Clad: speed of T waves', exact: true });
  await speed.fill('3000');
  await speed.press('Enter');
  await expect(page.getByLabel('Metal of the clad')).toHaveValue('own');
  await step(page, /^Groups/);
  await page.locator('[id="form-group.kind"]').selectOption('tfm');
  await expect(page.getByText('Not worked out on a clad part')).toBeVisible();
  await step(page, /^Component/);
  await page.getByLabel('Metal of the clad').selectOption('none');
  await expect(thick).toHaveCount(0);
});
