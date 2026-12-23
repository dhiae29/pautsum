import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { axe, command, start, stored } from './helpers.ts';

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
});
test.afterEach(() => expect(problems).toEqual([]));

const field = (page: Page, name: string) =>
  page.locator('[dir] section').getByRole('textbox', { name, exact: true });
const step = (page: Page, name: string | RegExp) =>
  page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name }).click();
const library = (page: Page) => page.getByRole('dialog', { name: 'Library' });
const choose = async (page: Page, name: string, data: string) => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name }).click();
  await (await chooser).setFiles({ name: 'file.txt', mimeType: 'text/plain', buffer: Buffer.from(data) });
};

test('another component and another weld', async ({ page }) => {
  await start(page);
  await step(page, /Component/);
  await page.getByRole('combobox', { name: 'Type' }).selectOption('T joint');
  await expect(field(page, 'Branch thickness')).toHaveValue('20');
  await step(page, /Weld/);
  await page.getByRole('combobox', { name: 'Type' }).selectOption('Fillet, not fully welded');
  await expect(page.locator('canvas[aria-label^="Section through"]')).toHaveAttribute(
    'aria-label',
    /T joint, Fillet/,
  );
  await step(page, /Component/);
  await page.getByRole('combobox', { name: 'Type' }).selectOption('Shaft or axle');
  await step(page, /Weld/);
  await expect(page.getByText('This component has no weld')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
  await expect(field(page, 'Bevel angle')).toHaveValue('30');
});

test('a probe and a wedge that fits it, from the library into the project', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Library' }).click();
  await axe(page);
  await page.getByRole('searchbox').fill('evident 5L16-A1');
  await page.getByRole('button', { name: 'Use 5L16-A1', exact: true }).click();
  await expect(library(page)).toBeHidden();
  await expect(field(page, 'Frequency')).toHaveValue('5');
  await expect(field(page, 'Elements')).toHaveValue('16');

  await page.getByRole('button', { name: 'Wedge: choose from library' }).click();
  await expect(page.getByLabel('Only wedges for 5L16-A1')).toBeChecked();
  const all = page.getByRole('list', { name: 'Wedges' }).getByRole('listitem');
  expect(await all.count()).toBeLessThan(40);
  await page.getByRole('searchbox').fill('SA1-N60S-IHC');
  await page.getByRole('button', { name: 'Use SA1-N60S-IHC' }).click();
  await expect(field(page, 'Wedge angle')).toHaveValue('39');
  await expect(field(page, 'Speed in the wedge')).toHaveValue('2330');
  await page.reload();
  await step(page, /Probe/);
  await expect(field(page, 'Wedge angle')).toHaveValue('39');
});

test('a number that the source does not give is shown as not known', async ({ page }) => {
  await start(page);
  await command(page, 'Open the library');
  await page.getByRole('searchbox').fill('evident 5L64-A32');
  await expect(page.getByText('Not known: Bandwidth, −6 dB, Gap between elements').first()).toBeVisible();
  await page.getByRole('button', { name: 'Use 5L64-A32', exact: true }).click();
  await expect(field(page, 'Gap between elements')).toHaveValue('');
  await expect(page.getByRole('button', { name: /Probe: numbers are missing/ })).toBeVisible();
  await axe(page);
  await field(page, 'Gap between elements').fill('0.05');
  await page.keyboard.press('Enter');
  await field(page, 'Bandwidth, −6 dB').fill('60 %');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Probe: numbers are missing/ })).toBeHidden();
  // Not a value of the source any more, and the screen says so.
  await expect(page.locator('label[for="form-probe.gap"]')).toContainText('typed by you');
});

test('keep a record of your own, save it as CSV, and take it in again', async ({ page }) => {
  await start(page);
  await step(page, /Probe/);
  await page.getByRole('button', { name: 'Probe: new' }).click();
  await page.locator('#name-probe').fill('Shop "A", 4 MHz');
  await page.keyboard.press('Enter');
  await field(page, 'Frequency').fill('4');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Probe: keep in my library' }).click();
  await expect(page.locator('#message')).toContainText('Kept in my library');
  await page.reload();
  await page.getByRole('button', { name: 'Library' }).click();
  await page.getByRole('combobox', { name: 'Maker' }).selectOption('My records');
  await expect(page.getByText('1 record', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save list as CSV' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain('"Shop ""A"", 4 MHz"');
  await page.getByRole('button', { name: /^Remove Shop/ }).click();
  await expect(page.getByText('Nothing found')).toBeVisible();
  await choose(page, 'Import CSV or JSON', `${csv.trimEnd()}\nid2,Bad,,,,,single,,,,900\n`);
  await expect(page.locator('#message')).toContainText('1 record added to my library. Row 3 left out');
  await expect(page.getByRole('button', { name: /^Use Shop/ })).toBeVisible();
  await choose(page, 'Import CSV or JSON', 'hello');
  await expect(page.locator('#message')).toContainText('Not imported');
});

const dxf = (body: string) => `0\nSECTION\n2\nENTITIES\n${body}0\nENDSEC\n0\nEOF\n`;
test('a DXF drawing becomes the component, a bad one changes nothing', async ({ page }) => {
  await start(page);
  await step(page, /Component/);
  await choose(page, 'Use a DXF drawing', dxf('0\nCIRCLE\n10\n0\n20\n0\n40\n25\n0\nSPLINE\n70\n8\n'));
  await expect(page.locator('#message')).toContainText('SPLINE');
  await expect(page.getByRole('combobox', { name: 'Type' })).toHaveValue('plate');
  await choose(
    page,
    'Use a DXF drawing',
    dxf('0\nCIRCLE\n10\n0\n20\n0\n40\n25\n0\nCIRCLE\n10\n0\n20\n0\n40\n10\n'),
  );
  await expect(page.locator('#message')).toContainText('2 outlines');
  await expect(page.locator('#message')).toContainText('1 unit is taken as 1 mm');
  await expect(page.getByRole('combobox', { name: 'Type' })).toHaveValue('profile');
  await expect(page.getByText('An outline inside another one is a hole')).toBeVisible();
});

test('a project stored by the first version of the app opens', async ({ page }) => {
  await start(page);
  await expect.poll(async () => (await stored(page)).length).toBeGreaterThanOrEqual(0);
  const old = {
    format: 'ultrasim-project',
    version: 1,
    name: 'From before',
    part: { kind: 'plate', thickness: 0.03, width: 0.3 },
    weld: {
      kind: 'single-v',
      bevel: 25,
      rootGap: 0.002,
      rootFace: 0.001,
      capHeight: 0.003,
      rootHeight: 0,
      haz: 0.02,
    },
  };
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) });
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('From before');
  await expect(field(page, 'Bevel angle')).toHaveValue('25');
});

test('a wedge is computed for the probe, measured from echoes, and moved to another temperature', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Library' }).click();
  await page.getByRole('searchbox').fill('evident 5L16-A1');
  await page.getByRole('button', { name: 'Use 5L16-A1', exact: true }).click();
  await page.getByRole('button', { name: 'Compute or measure' }).click();
  const box = page.getByRole('dialog', { name: 'Wedge from numbers' });
  await axe(page);
  await box.getByRole('textbox', { name: 'Nominal angle in steel' }).fill('60');
  await box.getByRole('textbox', { name: 'Nominal angle in steel' }).press('Enter');
  // asin(2330 / 3240 x sin 60) = 38.52 degrees.
  await expect(box.getByText('38.52°')).toBeVisible();
  await box.getByRole('button', { name: 'Use this wedge' }).click();
  await expect(field(page, 'Wedge angle')).toHaveValue('38.52');

  await page.getByRole('button', { name: 'Compute or measure' }).click();
  await box.getByRole('button', { name: 'Measure mine' }).click();
  for (const [name, value] of [
    ['Time, element 1', '4.29185'],
    ['Time, element 16', '9.15356'],
    ['Element 1 to the front', '27.3'],
  ] as const) {
    await box.getByRole('textbox', { name, exact: true }).fill(value);
    await box.getByRole('textbox', { name, exact: true }).press('Enter');
  }
  await box.getByRole('button', { name: 'Use this wedge' }).click();
  await expect(field(page, 'Wedge angle')).toHaveValue('39');
  await expect(field(page, 'Height of that point')).toHaveValue('5');
  await expect(field(page, 'From that point to the front')).toHaveValue('27.3');

  await step(page, /Material/);
  await page.getByText('At another temperature').click();
  const to = page.getByRole('textbox', { name: 'Temperature', exact: true });
  await to.fill('45');
  await to.press('Enter');
  await page.getByRole('button', { name: 'Move the speeds' }).click();
  await expect(page.getByText(/^Not known: .*Change of S speed/)).toBeVisible();
  await page.getByRole('button', { name: 'Material: choose from library' }).click();
  await page.getByRole('searchbox').fill('1018');
  await page.getByRole('button', { name: 'Use Steel AISI 1018' }).click();
  await page.getByText('At another temperature').click();
  await to.fill('45');
  await to.press('Enter');
  await page.getByRole('button', { name: 'Move the speeds' }).click();
  // 5922 - 0.8 x 30 and 3222 - 0.44 x 30.
  await expect(page.getByRole('textbox', { name: /^Longitudinal speed/ })).toHaveValue('5898');
  await expect(page.getByRole('textbox', { name: /^Shear speed/ })).toHaveValue('3209');
});

test('the library shows only what the technique of the group can use', async ({ page }) => {
  await start(page);
  await command(page, 'Open the library');
  await page.getByRole('searchbox').fill('Example');
  await page.getByRole('button', { name: 'Use Example array 5 MHz 64 elements' }).click();
  await page.getByRole('button', { name: 'Probe: choose from library' }).click();
  await page.getByRole('searchbox').fill('Example');
  const rows = library(page).getByRole('list', { name: 'Probes' }).getByRole('listitem');
  await expect(rows).toHaveCount(8);
  await page.getByLabel(/^Only for group/).check();
  await expect(rows).toHaveCount(4);
});
