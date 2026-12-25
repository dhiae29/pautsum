import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  await start(page);
});
test.afterEach(() => expect(problems).toEqual([]));

const template = async (page: Page, name: RegExp) => {
  await command(page, 'New from a template');
  await page.getByRole('dialog').getByRole('button', { name }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
};
const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const value = (page: Page, name: string) =>
  page.locator('section').getByRole('textbox', { name, exact: true });
const signals = (page: Page) => page.locator('section[aria-label=Signals]');
/** The pictures belong to the numbers of this moment. */
const ready = (page: Page) =>
  expect(signals(page).locator('[aria-busy=false] canvas').first()).toBeVisible({ timeout: 30_000 });
const add = async (page: Page, kind: string) => {
  await step(page, /^Flaws/);
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: kind });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  await ready(page);
};
/** A number from the table of readings, in the column of gate A or of a mark. */
const reading = async (page: Page, row: string, column = 0) =>
  parseFloat(
    await signals(page)
      .getByRole('row', { name: new RegExp(`^${row}`) })
      .getByRole('cell')
      .nth(column)
      .innerText(),
  );

test('lack of fusion gives a strong echo from its place, with its length', async ({ page }) => {
  await template(page, /^Plate, single V/);
  await add(page, 'Lack of fusion');
  // This beam meets the middle of the flaw, nearly square, after the back wall.
  await signals(page).getByRole('slider').first().fill('14');
  await expect(signals(page)).toContainText('Beam 15 of 26, 59°');
  expect(await reading(page, 'Against the hole')).toBeGreaterThan(6);
  expect(Math.abs((await reading(page, 'Depth')) - 10)).toBeLessThan(1);
  expect(Math.abs((await reading(page, 'From centre')) + 6)).toBeLessThan(1);
  expect(Math.abs(parseFloat(await page.getByTestId('half-drop').innerText()) - 10)).toBeLessThan(1);
  for (const name of ['Along the weld', 'C-scan', 'D-scan', 'S-scan']) {
    await signals(page).getByRole('button', { name, exact: true }).click();
    await expect(signals(page).getByRole('button', { name, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  }
  await axe(page);
  // Beside the flaw there is only noise.
  await signals(page).getByRole('slider').nth(1).fill('10');
  expect(await reading(page, 'Height')).toBeLessThan(10);
  // 6 dB more is twice as high.
  await signals(page).getByRole('slider').nth(1).fill('50');
  const before = await reading(page, 'Height');
  await step(page, /^Signals/);
  await value(page, 'Gain').fill('-6');
  await page.keyboard.press('Enter');
  await ready(page);
  await expect.poll(() => reading(page, 'Height')).toBeLessThan(before * 0.52);
  expect(await reading(page, 'Height')).toBeGreaterThan(before * 0.48);
  await axe(page);
});

test('TOFD: two marks give the height of a flaw', async ({ page }) => {
  await template(page, /TOFD/);
  await add(page, 'Crack');
  await step(page, /^Groups/);
  await page.getByRole('list', { name: 'Groups' }).getByRole('button').nth(2).click();
  await ready(page);
  await expect(signals(page).getByRole('button', { name: 'TOFD image' })).toBeVisible();
  await signals(page)
    .getByRole('img', { name: /^A-scan/ })
    .focus();
  await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight');
  const [a, b] = [await reading(page, 'Depth', 1), await reading(page, 'Depth', 2)];
  const high = await reading(page, 'Depth', 3);
  expect(high).toBeGreaterThan(1);
  expect(Math.abs(high - (b - a))).toBeLessThan(0.11);
  await page.getByRole('button', { name: 'Clear the marks' }).click();
  await expect(signals(page).getByText('Mark 1', { exact: true })).toBeHidden();
  await axe(page);
});

test('a flaw is dragged on the drawing, as one undo step', async ({ page }) => {
  await template(page, /^Plate, single V/);
  await add(page, 'Side-drilled hole');
  await expect(value(page, 'Across, from the centre')).toHaveValue('0');
  // The middle of the plate lies over the box of the root gap and beside the box of the wall.
  const middle = async (field: string) => {
    const box = await page
      .locator('div.absolute')
      .filter({ has: page.locator(`[id="drawing-${field}"]`) })
      .boundingBox();
    if (!box) throw new Error('no box');
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [x, y] = [(await middle('weld.rootGap'))[0], (await middle('part.thickness'))[1]];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 6 });
  await page.mouse.up();
  const moved = Number(await value(page, 'Across, from the centre').inputValue());
  expect(moved).toBeGreaterThan(3);
  await page.keyboard.press('Control+z');
  await expect(value(page, 'Across, from the centre')).toHaveValue('0');
});

test('it says why there are no signals, and which flaw lies outside', async ({ page }) => {
  await expect(signals(page)).toContainText('Signals need a group');
  await template(page, /^Plate, single V/);
  await ready(page);
  await step(page, /^Groups/);
  // Dynamic focusing and a beam that goes sideways do not go together in the model.
  await page.locator('[id="form-group.receive"]').selectOption('depth');
  await value(page, 'Skew').fill('10');
  await page.keyboard.press('Enter');
  // The job with dynamic focusing ends first.
  await expect(signals(page)).toContainText('Set the skew to 0', { timeout: 30_000 });
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await add(page, 'Crack');
  await value(page, 'Depth of its middle').fill('50');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /Flaw does not lie in the metal/ }).click();
  await expect(value(page, 'Depth of its middle')).toHaveValue('50');
});

test('a probe beside the part, and a crash of the worker, do not stop the views for good', async ({
  page,
}) => {
  // Waits for two worker runs and a crash; slow under a full run, so it gets Playwright's slow-test limit.
  test.slow();
  // The next job of the worker that is asked for this fails, like a mistake in the app.
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, job: { what?: string }) {
      if (job.what !== (window as { failAt?: string }).failAt) return post.call(this, job);
      (window as { failAt?: string }).failAt = undefined;
      this.dispatchEvent(new ErrorEvent('error'));
    };
  });
  const fail = (what: string) =>
    page.evaluate((w) => void ((window as { failAt?: string }).failAt = w), what);
  await template(page, /^Plate, single V/);
  await ready(page);
  await step(page, /^Signals/);
  await page.getByLabel('Sound of the beam').check();
  const none = page.getByText('there is no beam in the part here');
  const offset = async (v: string) => {
    await step(page, /^Groups/);
    await value(page, 'Centre to probe front').fill(v);
    await page.keyboard.press('Enter');
    await step(page, /^Signals/);
  };
  await offset('80');
  // The worker is slower under a full test run: same 30 s wait as ready().
  await expect(none).toBeVisible({ timeout: 30_000 });
  await offset('12');
  await expect(none).toBeHidden();
  await ready(page);

  await fail('signals');
  await value(page, 'Gain').fill('3');
  await page.keyboard.press('Enter');
  await expect(page.locator('#message')).toContainText('Something went wrong');
  await expect(signals(page)).toContainText('the app made a mistake');
  await value(page, 'Gain').fill('0');
  await page.keyboard.press('Enter');
  await ready(page);
});

test('the place under the slider is the place on the axis', async ({ page }) => {
  await template(page, /^Plate, single V/);
  await step(page, /^Signals/);
  // 34 places: none of them is in the middle.
  await value(page, 'Step of the scan').fill('3');
  await page.keyboard.press('Enter');
  await ready(page);
  await signals(page).getByRole('slider').nth(1).fill('0');
  await expect(signals(page)).toContainText('Along the weld -49.5 mm');
  await signals(page).getByRole('slider').nth(1).fill('33');
  await expect(signals(page)).toContainText('Along the weld 49.5 mm');
});
