import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { axe, command, start, stored } from './helpers.ts';

const field = (page: Page, name: string) =>
  page.locator('[dir] section').getByRole('textbox', { name, exact: true });
const type = async (page: Page, name: string, value: string) => {
  await field(page, name).fill(value);
  await field(page, name).press('Enter');
};
let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
});
test.afterEach(() => expect(problems).toEqual([]));

test('the notice comes first, once', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('alertdialog')).toContainText('not a replacement for a qualified procedure');
  await page.keyboard.press('Control+k');
  await expect(page.getByPlaceholder('Find a command')).toBeHidden();
  await axe(page);
  await page.getByRole('button', { name: 'I understand' }).click();
  await page.reload();
  await expect(page.locator('footer')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toBeHidden();
});

test('typing on the drawing and in the properties is the same number', async ({ page }) => {
  await start(page);
  const onDrawing = page.locator('#drawing-weld\\.haz');
  await onDrawing.fill('12,5');
  await onDrawing.press('Enter');
  await expect(field(page, 'HAZ width')).toHaveValue('12.5');
  await type(page, 'HAZ width', '1/2"');
  await expect(onDrawing).toHaveValue('12.7');
});

test('a wrong number goes back and says why', async ({ page }) => {
  await start(page);
  await type(page, 'Bevel angle', 'thirty');
  await expect(field(page, 'Bevel angle')).toHaveValue('30');
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toContainText('Type a number');
  await type(page, 'Root face', '21');
  await expect(field(page, 'Root face')).toHaveValue('2');
  await expect(page.getByRole('alert').filter({ hasText: /./ }).last()).toContainText(
    'cannot be thicker than the wall',
  );
  await type(page, 'Bevel angle', '70');
  await expect(page.getByRole('alert').filter({ hasText: /./ }).first()).toContainText(
    'the largest value is 60°',
  );
  await type(page, 'Bevel angle', '35');
  await expect(field(page, 'Bevel angle')).toHaveAttribute('aria-invalid', 'false');
});

test('the reason on the drawing can be read whole', async ({ page }) => {
  await start(page);
  for (const f of ['weld.rootGap', 'weld.haz', 'weld.bevel', 'part.thickness']) {
    await page.locator(`[id="drawing-${f}"]`).fill('9999');
    await page.keyboard.press('Enter');
    const text = await page.locator(`[id="drawing-${f}-error"]`).boundingBox();
    const view = await page.locator('canvas[aria-label^="Section through"]').boundingBox();
    expect((text?.y ?? 0) + (text?.height ?? 0)).toBeLessThan((view?.y ?? 0) + (view?.height ?? 0));
    expect(text?.y).toBeGreaterThan(view?.y ?? 0);
  }
});

test('one drag on a label is one undo step', async ({ page }) => {
  await start(page);
  const label = page.locator('label[for="form-weld.haz"]');
  const at = await label.boundingBox();
  if (!at) throw new Error('no label');
  await page.mouse.move(at.x + 10, at.y + 5);
  await page.mouse.down();
  await page.mouse.move(at.x + 50, at.y + 5, { steps: 10 });
  await page.mouse.up();
  await expect(field(page, 'HAZ width')).toHaveValue('15');
  await page.keyboard.press('Control+z');
  await expect(field(page, 'HAZ width')).toHaveValue('10');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.keyboard.press('Control+Shift+z');
  await expect(field(page, 'HAZ width')).toHaveValue('15');
});

test('undo while typing belongs to the text', async ({ page }) => {
  await start(page);
  await type(page, 'HAZ width', '14');
  await field(page, 'Root gap').click();
  await page.keyboard.type('9');
  await page.keyboard.press('Control+z');
  await expect(field(page, 'HAZ width')).toHaveValue('14');
});

test('mm to inch and back changes no stored value', async ({ page }) => {
  await start(page);
  await type(page, 'HAZ width', '10.13');
  await expect.poll(async () => (await stored(page))[0]?.project).toBeTruthy();
  const before = await stored(page);
  await page.getByRole('button', { name: 'Units: mm' }).click();
  await expect(field(page, 'HAZ width')).toHaveValue('0.3988');
  // Going through every box must not round what is stored.
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Units: inch' }).click();
  await expect(field(page, 'HAZ width')).toHaveValue('10.13');
  await page.waitForTimeout(600);
  expect(await stored(page)).toEqual(before);
});

test('a project saved in one unit profile opens the same in another', async ({ page }) => {
  await start(page);
  await type(page, 'HAZ width', '10.13');
  await expect.poll(async () => JSON.stringify((await stored(page))[0]?.project)).toContain('0.01013');
  const before = (await stored(page))[0]?.project;
  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const file = await (await download).path();

  await command(page, 'Choose units and decimal sign');
  const window = page.getByRole('dialog', { name: 'Units' });
  await window.getByRole('button', { name: 'US' }).click();
  await expect(window.getByLabel('Speed of sound')).toHaveValue('in/µs');
  await window.getByLabel('Inches as fractions').check();
  await window.getByLabel('Decimal sign').selectOption('comma');
  await expect(window.getByRole('button', { name: 'Own' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (await chooser).setFiles(file);
  await expect(field(page, 'HAZ width')).toHaveValue('0,3988');
  await type(page, 'HAZ width', '3/8');
  await expect(field(page, 'HAZ width')).toHaveValue('3/8');
  await page.keyboard.press('Control+z');
  // The own units are still there after a reload, and the project was never changed by them.
  await page.reload();
  await expect(field(page, 'HAZ width')).toHaveValue('0,3988');
  for (const saved of await stored(page)) expect(saved.project).toEqual(before);
});

test('a change is there after a reload, also right after typing', async ({ page }) => {
  await start(page);
  await type(page, 'HAZ width', '17');
  await page.reload();
  await expect(field(page, 'HAZ width')).toHaveValue('17');
});

test('a saved file opens with no difference, a broken one changes nothing', async ({ page }) => {
  await start(page);
  await page.getByRole('textbox', { name: 'Project name' }).fill('Line 4: 1/2" test');
  await type(page, 'HAZ width', '11');
  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const file = await download;
  expect(file.suggestedFilename()).toBe('Line 4- 1-2- test.ultrasim.json');
  const text = await readFile(await file.path(), 'utf8');

  const open = async (content: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Control+o');
    await (
      await chooser
    ).setFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(content) });
  };
  await command(page, 'New project');
  await expect(field(page, 'HAZ width')).toHaveValue('10');
  for (const [content, words] of [
    [text.slice(0, 80), 'not a complete UltraSim project'],
    [text.replace(/"version": \d+/, '"version": 999'), 'newer version'],
    [text.replace('"bevel": 30', '"bevel": 80'), 'Bevel angle: the largest value is 60°'],
  ] as const) {
    await open(content);
    await expect(page.locator('#message')).toContainText(words);
    await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('New project');
  }
  await open(text);
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Line 4: 1/2" test');
  await expect
    .poll(async () => (await stored(page)).filter((p) => p.project.name === JSON.parse(text).name).length)
    .toBe(2);
  const same = (await stored(page)).filter((p) => p.project.name === JSON.parse(text).name);
  expect(same[0]?.project).toEqual(JSON.parse(text));
  expect(same[1]?.project).toEqual(JSON.parse(text));
});

test('a link holds the project and leaves the address after opening', async ({
  page,
  context,
  browserName,
}) => {
  // WebKit knows no permission to write.
  await context.grantPermissions(
    browserName === 'webkit' ? ['clipboard-read'] : ['clipboard-read', 'clipboard-write'],
  );
  await start(page);
  await type(page, 'Root gap', '4.5');
  await command(page, 'Copy a link');
  await expect(page.locator('#message')).toContainText('Link copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await context.newPage();
  await start(other, link);
  await expect(field(other, 'Root gap')).toHaveValue('4.5');
  expect(other.url()).not.toContain('#');
  await start(other, link.slice(0, -9));
  await expect(other.locator('#message')).toContainText('Not opened');
});

test('the same project in two tabs: no change is lost', async ({ page, context }) => {
  const names = async () =>
    (await stored(page)).map(
      ({ project }) => project as unknown as { weld: { haz: number; rootGap: number } },
    );
  await start(page);
  await type(page, 'Root gap', '4');
  await expect.poll(async () => (await names()).length).toBe(1);
  const other = await context.newPage();
  await start(other);
  await expect(field(other, 'Root gap')).toHaveValue('4');
  await type(page, 'Root gap', '5');
  await expect.poll(async () => (await names())[0]?.weld.rootGap).toBe(0.005);
  await type(other, 'HAZ width', '15');
  await expect(other.locator('#message')).toContainText('in another tab');
  await expect(page.locator('#message')).toBeEmpty();
  // Both go on, each with its own project.
  await type(page, 'Root gap', '6');
  await type(other, 'HAZ width', '16');
  await expect
    .poll(async () => (await names()).map(({ weld }) => [weld.rootGap, weld.haz]).sort())
    .toEqual([
      [0.004, 0.016],
      [0.006, 0.01],
    ]);
});

test('projects on the device: open another, delete asks first', async ({ page }) => {
  await start(page);
  await type(page, 'HAZ width', '21');
  await page.getByRole('textbox', { name: 'Project name' }).fill('First');
  await page.keyboard.press('Enter');
  await command(page, 'New project');
  await command(page, 'Projects on this');
  await page.getByRole('button', { name: 'Delete First' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('cannot be undone');
  await axe(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Open First' }).click();
  await expect(field(page, 'HAZ width')).toHaveValue('21');
});

test('panels move, resize and keep their place after a reload', async ({ page }) => {
  await start(page);
  const panel = (name: string) => page.getByRole('tab', { name, exact: true });
  const x = async (name: string) => Math.round((await panel(name).boundingBox())?.x ?? -1);
  expect(await x('Section')).toBe(230);
  expect(await x('Checks')).toBe(1140);
  const from = await panel('Checks').boundingBox();
  const to = await panel('Signals').boundingBox();
  if (!from || !to) throw new Error('no tabs');
  await page.mouse.move(from.x + 20, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 5, from.y + 20, { steps: 5 });
  await page.mouse.move(to.x + 20, to.y + 15, { steps: 20 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect.poll(() => x('Checks')).toBeLessThan(900);

  const edge = await x('Properties');
  await page.mouse.move(edge, 300);
  await page.mouse.down();
  await page.mouse.move(edge - 80, 300, { steps: 6 });
  await page.mouse.up();
  const moved = await x('Properties');
  expect(Math.abs(moved - (edge - 80))).toBeLessThan(12);
  const checks = await x('Checks');
  await page.waitForTimeout(400);
  await page.reload();
  await expect.poll(() => x('Properties')).toBe(moved);
  expect(await x('Checks')).toBe(checks);

  await command(page, 'Layout: Plan');
  await expect.poll(() => x('Checks')).toBeGreaterThan(900);
});

test('works with the keyboard only', async ({ page }) => {
  await start(page);
  await command(page, 'Go to panel: Properties');
  const before = (await page.getByRole('tab', { name: 'Properties' }).boundingBox())?.x ?? 0;
  await command(page, 'Make this panel wider');
  await expect
    .poll(async () => (await page.getByRole('tab', { name: 'Properties' }).boundingBox())?.x ?? 0)
    .toBeLessThan(before - 20);
  await command(page, 'Edit the component');
  for (
    let i = 0;
    i < 60 && !(await field(page, 'Wall thickness').evaluate((e) => e === document.activeElement));
    i++
  )
    await page.keyboard.press('Tab');
  await expect(field(page, 'Wall thickness')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(field(page, 'Wall thickness')).toHaveValue('20.5');
  await page.keyboard.press('Shift+ArrowUp');
  await expect(field(page, 'Wall thickness')).toHaveValue('25.5');
  const name = await page.locator('canvas[aria-label^="Section through"]').getAttribute('aria-label');
  expect(name).toContain('Wall thickness 25.5 mm');
});

test('a panel command given before the panels are there waits for them', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/assets\/Dock-.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  // WebKit counts the page as loaded only after the file that is held back.
  await start(page, './', 'commit');
  await command(page, 'Go to panel: Properties');
  await command(page, 'Make this panel wider');
  const tab = page.getByRole('tab', { name: 'Properties' });
  // It proves nothing if the panels came first.
  expect(await tab.count()).toBe(0);
  release();
  await expect(tab).toBeVisible();
  // 300 wide at the start, at the right side of the page.
  await expect.poll(async () => 1440 - ((await tab.boundingBox())?.x ?? 0)).toBe(340);
});

test('ready-made layouts change the panel sizes, and Plan puts them back', async ({ page }) => {
  await start(page);
  const signals = () => page.getByRole('tab', { name: 'Signals', exact: true }).boundingBox();
  const y0 = (await signals())?.y ?? 0;
  await command(page, 'Layout: Analyse');
  await expect.poll(async () => (await signals())?.y ?? 9999).toBeLessThan(y0 - 80);
  await command(page, 'Layout: Teach');
  await expect(page.getByRole('tab', { name: 'Full wave', selected: true })).toBeVisible();
  await command(page, 'Layout: Plan');
  await expect.poll(async () => Math.abs(((await signals())?.y ?? 0) - y0)).toBeLessThan(5);
});

test('3D view and Full wave are open at the start, not hidden as tabs', async ({ page }) => {
  await start(page);
  // Each view has its own tab bar: it is not a tab next to Signals.
  const bar = (name: string) =>
    page.getByRole('tablist').filter({ has: page.getByRole('tab', { name, exact: true }) });
  await expect(bar('3D view').getByRole('tab')).toHaveCount(1);
  await expect(bar('Full wave').getByRole('tab')).toHaveCount(1);
  await expect(bar('Signals').getByRole('tab', { name: 'Full wave', exact: true })).toHaveCount(0);
  // The 3D library loads late. Wait for its drawing, so that the page is not closed while it loads.
  await expect(page.locator('canvas[aria-label^="3D view"]')).toBeVisible({ timeout: 30_000 });
});

test('on a narrow screen 3D view and Full wave are tabs in Signals, so Signals stays wide', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await start(page);
  const bar = page
    .getByRole('tablist')
    .filter({ has: page.getByRole('tab', { name: 'Signals', exact: true }) });
  await expect(bar.getByRole('tab', { name: 'Full wave', exact: true })).toHaveCount(1);
  await expect(bar.getByRole('tab', { name: '3D view', exact: true })).toHaveCount(1);
});

test('a click on the drawing chooses what to edit', async ({ page }) => {
  await start(page);
  const c = await page.locator('canvas[aria-label^="Section through"]').boundingBox();
  if (!c) throw new Error('no drawing');
  await page.mouse.click(c.x + 30, c.y + c.height / 2);
  await expect(field(page, 'Wall thickness')).toBeVisible();
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await expect(field(page, 'Bevel angle')).toBeVisible();
});

test('checks say what is missing', async ({ page }) => {
  await start(page);
  await expect(page.getByText('Nothing to report')).toBeVisible();
  await type(page, 'HAZ width', '0');
  await expect(page.getByRole('button', { name: /HAZ width is zero/ })).toBeVisible();
});

// "Switch theme" goes to the next theme: dark, light, flow, dense, then dark again.
['dark', 'light', 'flow', 'dense'].forEach((theme, steps) =>
  test(`no serious accessibility fault, ${theme}`, async ({ page }) => {
    await start(page);
    for (let i = 0; i < steps; i++) await command(page, 'Switch theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await axe(page);
    await page.keyboard.press('Control+k');
    await axe(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'File' }).click();
    await axe(page);
  }),
);

test('damaged saved layout, settings and open project are ignored', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ultrasim-layout-4', '{"grid":1}');
    localStorage.setItem('ultrasim-open-project', '{"id":1}');
    localStorage.setItem(
      'ultrasim-prefs',
      JSON.stringify({ state: { noticeRead: true, theme: 'neon', unit: 5 }, version: 0 }),
    );
  });
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Units: mm' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Section', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('New project');
});

test('the chosen theme stays after a reload', async ({ page }) => {
  await start(page);
  for (let i = 0; i < 3; i++) await command(page, 'Switch theme');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dense');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dense');
});

test('right to left: panels swap sides, the drawing does not', async ({ page }) => {
  await start(page, './?dir=rtl');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const x = async (name: string) =>
    (await page.getByRole('tab', { name, exact: true }).boundingBox())?.x ?? -1;
  expect(await x('Project')).toBeGreaterThan(await x('Section'));
  expect(await x('Properties')).toBeLessThan(await x('Section'));
  const wide = async (what: Locator) => Math.round((await what.boundingBox())?.width ?? 0);
  expect(await wide(page.getByRole('navigation', { name: 'Steps' }))).toBe(230);
  expect(await wide(page.locator('section', { has: page.locator('[id="form-weld.haz"]') }))).toBe(300);
  expect(
    await page
      .locator('canvas[aria-label^="Section through"]')
      .evaluate((c) => getComputedStyle(c).direction),
  ).toBe('ltr');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Control+k');
  const box = await page.getByRole('dialog').boundingBox();
  expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - 720)).toBeLessThan(3);
});

test('opens without internet after the first visit, and asks nobody else', async ({ page, context }) => {
  const asked = new Set<string>();
  page.on('request', (r) => asked.add(new URL(r.url()).origin));
  await start(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await context.setOffline(true);
  await page.reload();
  await type(page, 'HAZ width', '13');
  await expect(field(page, 'HAZ width')).toHaveValue('13');
  expect([...asked].filter((o) => o.startsWith('http'))).toEqual(['http://localhost:4173']);
});
