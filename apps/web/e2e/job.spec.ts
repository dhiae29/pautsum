import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const put = async (page: Page, label: string, value: string) => {
  const box = page.getByLabel(label, { exact: true });
  await box.fill(value);
  await box.press('Enter');
};
const template = async (page: Page, name: RegExp) => {
  await command(page, 'New from a template');
  await page.getByRole('dialog').getByRole('button', { name }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

test('job data goes into the report and stays after a reload', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  const busy = page.getByText('Working out the echoes');
  // Wait for the picture: right after the template the text is not there yet.
  await expect(
    page.getByRole('region', { name: 'Signals' }).locator('[aria-busy=false] canvas').first(),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(busy).toBeHidden();
  await step(page, /^Job/);
  await put(page, 'Client', 'Harbour works');
  // A name in the report changes no echo.
  await expect(page.getByRole('navigation')).toContainText('Harbour works');
  await expect(busy).toBeHidden({ timeout: 1 });
  await put(page, 'Reviewed by', 'R. Viewer');
  await page.getByLabel('Add from the list').selectOption('ISO 13588:2019');
  await page.getByLabel('Another code or procedure').fill('Own procedure 7');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Codes and standards' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('link', { name: /Publisher, looked at on/ })).toHaveAttribute(
    'href',
    'https://www.iso.org/standard/72747.html',
  );
  await put(page, 'Length of weld to scan', '6000');
  await put(page, 'Scan speed', '50');
  await expect(page.getByText('2 min of scanning')).toBeVisible();
  await axe(page);

  await page.reload();
  await step(page, /^Job/);
  await expect(page.getByLabel('Client', { exact: true })).toHaveValue('Harbour works');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const paper = page.locator('.report');
  for (const text of [
    'Harbour works',
    'ISO 13588:2019; Own procedure 7',
    'Reviewed by: R. Viewer',
    'Checklist: PAUT',
  ])
    await expect(paper).toContainText(text);
  await expect(paper).not.toContainText('Focal laws');
});

test('a probe cannot stand on an obstruction, and the app says so', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Job/);
  await page.getByRole('button', { name: 'Add an obstruction' }).click();
  await put(page, 'To, across', '90');
  await expect(page.getByText('The second place must lie further right than the first')).toBeVisible();
  await put(page, 'To, across', '300');
  await put(page, 'From, across', '1');
  await expect(page.getByText('Something stands in the way of the probe')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Remove Obstruction 1' }).click();
  await expect(page.getByText('Something stands in the way of the probe')).toBeHidden();
  await page.getByLabel('Sides of the weld').selectOption('before');
  await expect(page.getByText('The probe cannot get there')).toBeVisible();
});

test('flaws are suggested for the process, and placed by the clock on a girth weld', async ({ page }) => {
  await start(page);
  await template(page, /^Pipe, girth/);
  await step(page, /^Job/);
  await page.getByLabel('Welding process').selectOption('tig');
  await step(page, /^Component/);
  await put(page, 'Name of this size', 'My pipe');
  await expect(page.getByLabel('Choose a pipe size').locator('option:checked')).toContainText('My pipe');
  await step(page, /^Flaws/);
  const list = page.getByRole('region', { name: 'Flaws to think of' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await list.getByRole('button', { name: /^Add/ }).first().click();
  await put(page, 'Clock position', '4:30');
  await expect(page.getByLabel('Clock position', { exact: true })).toHaveValue('4:30');
  await put(page, 'Clock position', '14');
  await expect(page.getByText('Type a clock position, for example 4:30')).toBeVisible();
});

test('a logo is chosen for a template and shown on the report', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Report/);
  await page.getByRole('button', { name: 'New template' }).click();
  const choose = async (buffer: Buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose a picture' }).click();
    await (await chooser).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer });
  };
  await choose(Buffer.from('not a picture'));
  await expect(page.getByText('This picture cannot be used')).toBeVisible();
  await choose(await page.screenshot());
  await expect(page.getByRole('img', { name: 'Logo' })).toBeVisible();
  await axe(page);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('.report img.logo')).toHaveCount(1);
});
