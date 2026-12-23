import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

test.setTimeout(120_000);
const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const signals = (page: Page) => page.locator('section[aria-label="Signals"]');
const plate = async (page: Page) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await step(page, /^Flaws/);
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Lack of fusion' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
};
const picture = (page: Page, name: string) =>
  signals(page).getByRole('button', { name, exact: true }).click();

test('an echo becomes an indication, is shown on its way, kept, and stands in the report', async ({
  page,
}) => {
  await plate(page);
  const panel = signals(page);
  await picture(page, 'Indications');
  await expect(panel.getByText('1 echo over gate A').first()).toBeVisible({ timeout: 60_000 });
  await expect(panel.getByText('on the fusion face: lack of fusion')).toBeVisible();
  await axe(page);
  await panel.getByRole('textbox', { name: 'Keep as' }).fill('Side 1');
  await panel.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(panel.getByRole('rowheader', { name: /^Side 1/ })).toBeVisible();
  // Sizes by 12 dB are larger.
  const length = async () =>
    parseFloat(
      await panel
        .getByRole('row', { name: /^Show 1/ })
        .getByRole('cell')
        .nth(5)
        .innerText(),
    );
  const six = await length();
  await panel.getByRole('button', { name: '12 dB' }).click();
  expect(await length()).toBeGreaterThan(six);
  // Back to the echo: the cross-section, with a mark on it.
  await panel.getByRole('button', { name: 'Show 1' }).click();
  await expect(panel.getByRole('button', { name: 'S-scan' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('columnheader', { name: 'Mark 1' })).toBeVisible();
  // The report is in the page only while it prints.
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.getByText(/^Side 1 \(group 1, 6 dB\)$/)).toBeAttached();
});

test('axis, zoom, end view, all groups and echo colours', async ({ page }) => {
  await plate(page);
  const panel = signals(page);
  const plot = panel.getByRole('img', { name: /^A-scan of beam/ });
  await expect(plot).toBeVisible({ timeout: 60_000 });
  const seen = () => plot.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  let last = await seen();
  const changed = async () => {
    await expect.poll(seen).not.toBe(last);
    last = await seen();
  };
  for (const axis of ['depth', 'time']) {
    await panel.getByRole('combobox', { name: 'Axis' }).selectOption(axis);
    await changed();
  }
  // Two marks, and only what lies between them.
  await plot.click({ position: { x: 80, y: 60 } });
  await plot.click({ position: { x: 160, y: 60 }, modifiers: ['Shift'] });
  await changed();
  await panel.getByRole('button', { name: 'Zoom to the marks' }).click();
  await changed();
  await panel.getByRole('button', { name: 'Show all' }).click();
  await changed();
  await picture(page, 'End view');
  await expect(panel.getByRole('img', { name: /^Highest echo of the whole scan, seen/ })).toBeVisible();
  await picture(page, 'All groups');
  const all = panel.getByRole('img', { name: /all groups together/ });
  await expect(all).toBeVisible();
  const before = await all.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await command(page, 'Switch echo colours');
  await expect(page.getByText('Echo colours: Even brightness')).toBeVisible();
  await expect.poll(() => all.evaluate((c) => (c as HTMLCanvasElement).toDataURL())).not.toBe(before);
});

test('DGS: the reading is a diameter against the flat reflector', async ({ page }) => {
  await plate(page);
  await step(page, /^Signals/);
  await expect(page.getByLabel('Flat reflector, diameter', { exact: true })).toHaveCount(0);
  await page.locator('[id="form-signal.correction"]').selectOption('dgs');
  await expect(page.getByLabel('Flat reflector, diameter', { exact: true })).toBeVisible();
  await expect(signals(page).getByRole('row', { name: /^Equivalent flat reflector/ })).toBeVisible({
    timeout: 60_000,
  });
});
