import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const put = async (page: Page, label: string, value: string) => {
  const box = page.getByLabel(label, { exact: true });
  await box.fill(value);
  await box.press('Enter');
};
const plate = async (page: Page) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

test('PRF and speed: the limits are shown, and too much gives a warning with a remedy', async ({ page }) => {
  await plate(page);
  await step(page, /^Signals/);
  const shots = Number(await page.getByTestId('shots').innerText());
  // PRF 1000 and a step of 1 mm: 1000 / shots mm/s.
  await expect(page.getByTestId('mostPace')).toHaveText(
    new RegExp(`^${(Math.floor(10000 / shots) / 10).toString().replace('.', '\\.')} mm/s$`),
  );
  await put(page, 'PRF, all groups together', '50000');
  await expect(page.getByText('The PRF is too high for this sound path')).toBeVisible();
  await put(page, 'PRF, all groups together', '1000');
  await expect(page.getByText('The PRF is too high for this sound path')).toBeHidden();
  await put(page, 'Transfer correction', '3');
  await expect(page.getByText('The transfer correction is 3 dB too large')).toBeVisible();
  await put(page, 'Part weaker than the block', '3');
  await expect(page.getByText('The transfer correction is 3 dB too large')).toBeHidden();
  await axe(page);
  await step(page, /^Job/);
  await put(page, 'Scan speed', '500');
  await expect(page.getByText(/^Too fast: about \d+ % of the places get no data$/)).toBeVisible();
  await command(page, 'Choose units and decimal sign');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Scan speed' }).selectOption('m/min');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Scan speed', { exact: true })).toHaveValue('30');
});

test('elements that do not work are typed, checked and kept', async ({ page }) => {
  await plate(page);
  await step(page, /^Group/);
  await put(page, 'Elements that do not work', '3, 900');
  await expect(page.locator('#message')).toContainText('Type element numbers of this probe');
  await put(page, 'Elements that do not work', '21, 23-24');
  await expect(page.getByText('3 elements of 64 do not work')).toBeVisible();
  await expect(page.getByLabel('Elements that do not work')).toHaveValue('21, 23, 24');
  await axe(page);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('.report')).toContainText('21, 23, 24');
});

test('the coverage step names what the sound does not reach, and why', async ({ page }) => {
  await plate(page);
  await step(page, /^Job/);
  await page.getByLabel('Sides of the weld').selectOption('before');
  await step(page, /^Coverage/);
  await expect(page.getByTestId('missed')).toContainText('Your access limits', { timeout: 20_000 });
  await axe(page);
});
