import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
});
test.afterEach(() => expect(problems).toEqual([]));

const plate = async (page: Page) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

test('help says what the app is and is not, and links to the lessons', async ({ page }) => {
  await plate(page);
  await command(page, 'Help and limits');
  const help = page.getByRole('dialog', { name: 'Help and limits' });
  await expect(help).toContainText('For planning and training only');
  await expect(help).toContainText('Nothing is sent anywhere');
  await expect(help).not.toContainText(/\b(accept|reject)\b/i);
  await help.getByRole('button', { name: 'Open the lessons' }).click();
  await expect(page.getByRole('dialog', { name: 'Guided lessons' })).toBeVisible();
  await axe(page);
});

test('a window that is opened again starts fresh, and the shortcuts still work', async ({ page }) => {
  await plate(page);
  await command(page, 'Guided lessons');
  const near = page
    .getByRole('dialog', { name: 'Guided lessons' })
    .getByRole('button', { name: 'Near field' });
  await near.click();
  await expect(near).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await command(page, 'Guided lessons');
  await expect(near).toHaveAttribute('aria-pressed', 'false');
});

test('each lesson computes its results from the numbers in it', async ({ page }) => {
  await plate(page);
  await command(page, 'Guided lessons');
  const lessons = page.getByRole('dialog', { name: 'Guided lessons' });
  // Snell: 20 degrees in a 2330 m/s wedge into 5900 m/s steel gives 60 degrees; critical angle 23.3 degrees.
  await expect(lessons).toContainText(/60(\.\d+)?°/);
  await expect(lessons).toContainText(/23\.\d+°/);
  await lessons.getByRole('button', { name: 'Near field' }).click();
  // 10 mm element, 5 MHz, 5900 m/s: wavelength 1.18 mm, near field 20.89 mm.
  await expect(lessons).toContainText('20.89 mm');
  await lessons.getByRole('button', { name: /^TOFD/ }).click();
  // 20 mm plate, 60 degrees: PCS 34.64 mm, lateral wave 5.87 µs.
  await expect(lessons).toContainText('34.64 mm');
  await expect(lessons).toContainText('5.87');
  await lessons.getByRole('button', { name: /^Skips/ }).click();
  // One leg 40 mm, one full skip 69.28 mm.
  await expect(lessons).toContainText('69.28 mm');
  await lessons.getByRole('button', { name: 'TFM path sets' }).click();
  // 16 elements: 136 pairs in a full matrix.
  await expect(lessons).toContainText('136');
  await axe(page);
});

test('the checklist shows the project values, keeps the clause and the limit the user types', async ({
  page,
}) => {
  await plate(page);
  await command(page, 'Checklist of set-up values');
  const list = page.getByRole('dialog', { name: 'Checklist' });
  await list.getByRole('button', { name: 'PAUT' }).click();
  await expect(list.getByRole('button', { name: 'PAUT' })).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('row', { name: /Thickness/ })).toContainText('20 mm');
  // The example probe has no element size: the app says so, and does not guess.
  await expect(list.getByRole('row', { name: /Element size/ })).toContainText('Not set');
  await expect(list.getByRole('status')).toContainText('Not set in the project');
  const thickness = list.getByRole('row', { name: /Thickness/ });
  await thickness.getByLabel('Clause').fill('7.2');
  await thickness.getByLabel('Clause').blur();
  await thickness.getByLabel('Your limit').fill('20 mm');
  await thickness.getByLabel('Your limit').blur();
  await list.getByRole('button', { name: 'TOFD' }).click();
  await list.getByRole('button', { name: 'PAUT' }).click();
  await expect(list.getByRole('row', { name: /Thickness/ }).getByLabel('Clause')).toHaveValue('7.2');
  await expect(list.getByRole('row', { name: /Thickness/ }).getByLabel('Your limit')).toHaveValue('20 mm');
  await axe(page);
});

test('the public page works without the planner, in English and in Arabic layout', async ({ page }) => {
  await page.goto('./?about');
  await expect(page.getByRole('heading', { name: 'UltraSim NDT' })).toBeVisible();
  await expect(page.getByText('For planning and training only')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the planner' })).toHaveAttribute('href', './');
  await expect(page.getByRole('button', { name: 'Commands' })).toHaveCount(0);
  await axe(page);
  await page.goto('./?about&lng=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await axe(page);
});
