import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { axe, command, start } from './helpers.ts';

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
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

test('a template gives groups, beams, coverage and the numbers with their formulas', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Coverage/);
  await expect(page.getByTestId('coverage-weld')).toHaveText(/^99\.\d %$/);
  await expect(page.getByRole('button', { name: /of the weld is not between beams/ })).toBeVisible();
  await axe(page);
  await step(page, /^Groups/);
  await page.getByRole('button', { name: 'Explain: Wavelength' }).click();
  const why = page.getByRole('dialog', { name: 'Wavelength' });
  // 3240 m/s / 5 MHz
  await expect(page.getByText('0.648 mm', { exact: true })).toBeVisible();
  await expect(why).toContainText('c = 3240 m/s, f = 5 MHz');
  await expect(why).toContainText('Source:');
  await axe(page);
});

test('a probe is dragged on the drawing, as one undo step', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Coverage/);
  const before = await page.getByTestId('coverage-weld').innerText();
  await step(page, /^Groups/);
  const offset = value(page, 'Centre to probe front');
  await expect(offset).toHaveValue('12');
  const view = await page.locator('canvas').first().boundingBox();
  if (!view) throw new Error('no drawing');
  // The wedge of group 1 stands on the plate, left of the middle.
  const [x, y] = [view.x + view.width * 0.3, view.y + view.height * 0.5];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y, { steps: 12 });
  await page.mouse.up();
  const moved = Number(await offset.inputValue());
  expect(moved).toBeGreaterThan(15);
  await step(page, /^Coverage/);
  // The result follows the probe.
  await expect(page.getByTestId('coverage-weld')).not.toHaveText(before);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('coverage-weld')).toHaveText(before);
  await step(page, /^Groups/);
  await expect(offset).toHaveValue('12');
});

test('groups are added, copied to the other side, and removed', async ({ page }) => {
  await start(page);
  await step(page, /^Groups/);
  await page.getByRole('button', { name: 'Add a group' }).click();
  await expect(page.getByRole('list', { name: 'Groups' }).getByRole('button')).toHaveCount(1);
  await page.getByRole('button', { name: 'Copy to the other side' }).click();
  await expect(page.getByRole('button', { name: /^2 .*from the right/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Add a group' }).click();
  await expect(page.getByRole('button', { name: 'Add a group' })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('list', { name: 'Groups' }).getByRole('button')).toHaveCount(7);
});

test('TOFD: the beams cross at two thirds of the wall', async ({ page }) => {
  await start(page);
  await template(page, /^Thick plate/);
  await step(page, /^Groups/);
  await page.getByRole('button', { name: /^3 TOFD/ }).click();
  const pcs = value(page, 'Probe distance (PCS)');
  await pcs.fill('60');
  await pcs.press('Enter');
  await page.getByRole('button', { name: /Cross at/ }).click();
  // The 20° wedge gives asin(5920 / 2337 · sin 20°) = 60.04°, and 2 · 40 mm · 2/3 · tan 60.04° = 92.5 mm.
  await expect(pcs).toHaveValue('92.5');
});

test('the firing delays are saved as a table', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Groups/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Save focal laws/ }).click();
  const rows = (await readFile(await (await download).path(), 'utf8')).trim().split('\n');
  expect(rows[0]).toBe('beam,angle_deg,element,delay_ns');
  // 26 angles, 16 elements, starting at element 20.
  expect(rows).toHaveLength(1 + 26 * 16);
  expect(rows[1]).toMatch(/^1,45,20,\d+\.\d$/);
  const first = rows.slice(1, 17).map((r) => Number(r.split(',')[3]));
  expect(Math.min(...first)).toBe(0);
});

test('the report is on paper only, with the notice', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await expect(page.locator('.report')).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const report = page.locator('.report');
  await expect(report).toBeVisible();
  await expect(page.locator('.screen')).toBeHidden();
  await expect(report).toContainText('Not a replacement for a qualified procedure');
  await expect(report).toContainText('Model: rays, level 1');
  await expect(report).toContainText('Group 2');
  await expect(report).not.toContainText(/\b(accept|reject)/i);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(report).toHaveCount(0);
});

test('the 3D view opens and turns with the keys', async ({ page }) => {
  await start(page);
  await template(page, /^Pipe, girth/);
  await page.getByText('3D view', { exact: true }).click();
  const view = page.getByRole('img', { name: /3D view of the part/ });
  await expect(view).toBeVisible();
  const before = await view.screenshot();
  await view.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  expect((await view.screenshot()).equals(before)).toBe(false);
});

test('dragging a probe with eight groups keeps the drawing smooth', async ({ page }) => {
  await start(page);
  await template(page, /^Plate, single V/);
  await step(page, /^Groups/);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Copy to the other side' }).click();
  await expect(page.getByRole('list', { name: 'Groups' }).getByRole('button')).toHaveCount(8);
  const view = await page.locator('canvas[aria-label^="Section through"]').boundingBox();
  if (!view) throw new Error('no drawing');
  // The work of one pointer move. Frames are not counted: this browser without a window pauses by itself.
  const times = await page.evaluate(
    async ([x, y]) => {
      const canvas = document.querySelector('canvas[aria-label^="Section through"]') as HTMLCanvasElement;
      const send = (type: string, dx: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            buttons: 1,
            clientX: (x ?? 0) + dx,
            clientY: y,
          }),
        );
      canvas.setPointerCapture = () => undefined;
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      send('pointerdown', 0);
      const found: number[] = [];
      for (let i = 1; i <= 60; i++) {
        await frame();
        const from = performance.now();
        send('pointermove', -i);
        // React and the drawing are done when this comes back. Only the painting is still to come.
        await Promise.resolve();
        found.push(performance.now() - from);
      }
      send('pointerup', -60);
      return found.sort((a, b) => a - b);
    },
    [view.x + view.width * 0.3, view.y + view.height * 0.5],
  );
  expect(times[30]).toBeLessThan(16.7);
});

test('techniques stand side by side, and the project stays as it is', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await template(page, /^Plate, single V/);
  await command(page, 'Compare techniques');
  const all = page.getByRole('dialog', { name: 'Compare techniques' });
  const card = (name: string) => all.getByRole('region', { name });
  // Two groups: 60 places of the aperture; 26 angles each.
  await expect(card('Linear scan')).toContainText(/Beams60.*Weld seen91\.\d %/);
  await expect(card('Sector scan')).toContainText(/Beams52.*Weld seen99\.\d %/);
  await expect(card('Compound scan')).toContainText('Beams52');
  // No focus is set, so a beam has no width to compare.
  await expect(card('Sector scan')).toContainText('Smallest beam widthno focus in the part');
  // Two groups of 64 elements. TFM shows no coverage.
  await expect(card('TFM')).toContainText(/Smallest spot0\.\d+ mm.*Firings at one place128/, {
    timeout: 90_000,
  });
  await expect(card('TFM')).not.toContainText('Weld seen');
  await axe(page);
  await all.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('the pointer reads path, time and angle of the beam under it', async ({ page }) => {
  await start(page);
  await template(page, /^Bolt/);
  const drawing = page.getByRole('img', { name: /^Section through/ });
  const box = await drawing.boundingBox();
  if (!box) throw new Error('no drawing');
  // The straight beam runs along the axis of the bolt, in the middle of the drawing.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const line = page.getByText(/^Index -?[\d.]+, depth/);
  await expect(line).toHaveText(/ · Beam 0°, leg 1 · Path [\d.]+ mm · Time [\d.]+ µs there and back$/);
  // Steel, L wave: there and back at 5920 m/s. The path is rounded to 0.1 mm on the screen.
  const [, path, time] = /Path ([\d.]+) mm · Time ([\d.]+)/.exec(await line.innerText()) ?? [];
  expect(Math.abs(Number(time) - (2 * Number(path)) / 5.92)).toBeLessThan(0.03);
  // Away from the metal only the place is left.
  await page.mouse.move(box.x + box.width / 2, box.y + 5);
  await expect(line).not.toContainText('Path');
});
