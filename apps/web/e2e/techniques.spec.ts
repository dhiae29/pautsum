import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

const signals = (page: Page) => page.locator('section[aria-label="Signals"]');
const open = async (page: Page, name: RegExp) => {
  await start(page);
  await command(page, 'New from a template');
  await page.getByRole('dialog').getByRole('button', { name }).click();
};
const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();

test('along the weld: other section, other axis, and no false warnings', async ({ page }) => {
  await open(page, /scan along the weld/);
  await expect(signals(page)).toContainText('Across the weld 0 mm', { timeout: 60_000 });
  await expect(signals(page)).toContainText('taken as ground flush');
  await expect(page.getByText('A crack across the weld gives no echo here')).toBeHidden();
  await expect(page.getByText(/of the weld is not between beams/)).toBeHidden();
  await expect(page.getByRole('navigation').getByRole('button', { name: /^Coverage/ })).toContainText(
    'not counted',
  );
  await axe(page);
  // Back across the weld: the crack lies flat on again.
  await step(page, /^Groups/);
  await page.getByLabel('Beam looks').selectOption('across');
  await expect(signals(page)).toContainText('Along the weld 0 mm', { timeout: 60_000 });
});

test('through-transmission: one picture, and a flaw takes the sound away', async ({ page }) => {
  await open(page, /through-transmission/);
  await expect(signals(page)).toContainText('Sound that comes through the wall', { timeout: 60_000 });
  await expect(signals(page).getByRole('button', { name: 'Indications' })).toBeHidden();
  await expect(signals(page)).toContainText('Along the weld 0 mm');
});

test('immersion: too little water gives a warning with the length that is enough', async ({ page }) => {
  await open(page, /immersion/);
  await expect(signals(page)).toContainText('The probe moves the way its beam points', { timeout: 60_000 });
  await step(page, /^Probe/);
  const height = page.getByRole('textbox', { name: /^Height of/ }).first();
  await height.fill('3');
  await height.press('Enter');
  await expect(page.getByText('The way through water or delay line is too short')).toBeVisible();
  await expect(page.getByText(/Use at least 5(\.\d+)? mm/)).toBeVisible();
});

test('TOFD: parallel scan, and the lateral wave taken off', async ({ page }) => {
  await open(page, /Thick plate, TOFD/);
  await step(page, /^Groups/);
  await page.getByRole('list', { name: 'Groups' }).getByRole('button', { name: /TOFD/ }).click();
  await page.getByLabel('Scan goes').selectOption('beam');
  await page.getByLabel('Lateral wave', { exact: true }).selectOption('removed');
  await expect(signals(page)).toContainText('Both probes move across the weld', { timeout: 60_000 });
  await expect(signals(page)).toContainText('The mean of the whole scan is taken off');
});

test('surface wave: a beam along the surface, and the app says that it has no signals', async ({ page }) => {
  await open(page, /^Shaft/);
  await step(page, /^Groups/);
  await page.getByLabel('Technique').selectOption('surface');
  await expect(signals(page)).toContainText('waves along the surface, are not in this model yet', {
    timeout: 60_000,
  });
});

test('zonal scan: strip chart, the zone in words, and lost contact', async ({ page }) => {
  await open(page, /zonal scan/);
  await signals(page).getByRole('button', { name: 'Strip chart' }).click({ timeout: 60_000 });
  await expect(signals(page).getByTestId('strip')).toContainText('Zone from 0 mm to 2.8 mm deep.');
  await expect(
    page.getByText('One zone is met at the wrong angle, up to 20° from square').first(),
  ).toBeVisible();
  await step(page, /^Groups/);
  await expect(page.getByTestId('zone')).toContainText('from square after');
  // Only what a zonal scan needs: no first element, one gate level.
  await expect(page.getByLabel('First element')).toBeHidden();
  await step(page, /^Signals/);
  await expect(page.getByLabel('Gate A from')).toBeHidden();
  const lost = page.getByRole('textbox', { name: /^Contact lost, there and back/ });
  await lost.fill('20');
  await lost.press('Enter');
  await expect(signals(page).getByTestId('strip')).toContainText('Contact lost here: 20 dB less', {
    timeout: 60_000,
  });
  await axe(page);
});
