import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { CODES } from '@ultrasim/core';
import { axe } from './helpers.ts';

type Texts = { [key: string]: string | Texts };
const file = (l: string) => JSON.parse(readFileSync(`apps/web/src/i18n/${l}.json`, 'utf8')) as Texts;
const all = (o: Texts): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : all(v)));
const at = (o: Texts, path: string) =>
  path.split('.').reduce<string | Texts>((x, k) => (x as Texts)[k] ?? '', o) as string;

test.setTimeout(240_000);

/** Every text and name on the page, one by one. */
const shown = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) found.push(walk.currentNode.textContent ?? '');
    for (const e of document.querySelectorAll('[aria-label], [placeholder], [title], [alt]'))
      for (const a of ['aria-label', 'placeholder', 'title', 'alt']) found.push(e.getAttribute(a) ?? '');
    return found.map((x) => x.trim()).filter(Boolean);
  });

for (const l of ['fr', 'ar'] as const)
  test(`${l}: no English is left on any screen`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    const texts = file(l);
    const own = new Set(all(texts));
    const english = new Set(all(file('en')).filter((v) => /[a-z]{3}/i.test(v) && !own.has(v)));
    // Words that no text of this language holds, in Latin letters: names, units and techniques are fine.
    const left = new Set<string>();
    // Titles of standards stay as their publisher prints them.
    const titles = new Set<string>(CODES.map((c) => c.title));
    const look = async () => {
      for (const x of await shown(page))
        if (
          !titles.has(x) &&
          (english.has(x) || /\b(the|and|with|from|of|is|for|not|shear|holes|weld)\b/i.test(x))
        )
          left.add(x);
    };
    await page.addInitScript(() => {
      localStorage.setItem('ultrasim-prefs', JSON.stringify({ state: { noticeRead: true }, version: 0 }));
    });
    await page.goto(`./?lng=${l}`);
    await expect(page.locator('html')).toHaveAttribute('lang', l);
    await expect(page.locator('html')).toHaveAttribute('dir', l === 'ar' ? 'rtl' : 'ltr');
    await expect(page.locator('header input')).toHaveValue(at(texts, 'newName'));
    const run = async (label: string) => {
      await page.keyboard.press('Control+k');
      await page.getByPlaceholder(at(texts, 'command.find')).fill(label);
      await page.keyboard.press('Enter');
      await expect(page.getByPlaceholder(at(texts, 'command.find'))).toBeHidden();
    };
    await page.keyboard.press('Control+k');
    await look();
    await page.keyboard.press('Escape');
    await run(at(texts, 'command.template'));
    await look();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: at(texts, 'template.plate') })
      .first()
      .click();
    const steps = page.getByRole('navigation').getByRole('button');
    for (let i = 0; i < (await steps.count()); i++) {
      await steps.nth(i).click();
      await look();
    }
    await axe(page);
    for (const key of [
      'command.wizard',
      'command.exam',
      'command.questions',
      'command.checklist',
      'command.compare',
      'beam3d.title',
      'command.blocks',
      'command.lessons',
      'command.help',
      'command.units',
      'command.library',
      'command.wedge',
      'command.projects',
    ]) {
      await run(at(texts, key));
      await expect(page.getByRole('dialog')).toBeVisible();
      await look();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    // The signals and their views.
    await expect(page.getByText(at(texts, 'signals.model')).first()).toBeVisible({ timeout: 90_000 });
    await look();
    expect([...left]).toEqual([]);
    expect(problems).toEqual([]);
  });

test('the language is chosen in the menu, stays after a reload, and the project stays', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'I understand' }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill('Joint 7');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Language/ }).click();
  await axe(page);
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('textbox', { name: at(file('ar'), 'bar.name') })).toHaveValue('Joint 7');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('footer')).toBeVisible();
  // Back, by a word that anybody finds.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Language');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the report speaks its own language, also in Word', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('ultrasim-prefs'))
      localStorage.setItem('ultrasim-prefs', JSON.stringify({ state: { noticeRead: true }, version: 0 }));
  });
  await page.goto('./');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Report/ })
    .click();
  await page.getByLabel('Language of the report').selectOption({ label: 'العربية' });
  await expect(page.getByLabel('Language of the report')).toHaveValue('ar');
  const print = () => page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await print();
  const report = page.locator('.report');
  await expect(report).toHaveAttribute('dir', 'rtl');
  await expect(report).toContainText(at(file('ar'), 'app.notice'));
  await expect(report).toContainText('فولاذ');
  await expect(report).not.toContainText('Planning');
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await page.reload();
  await expect(page.locator('footer')).toBeVisible();
  await print();
  await expect(report).toHaveAttribute('lang', 'ar');
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Report/ })
    .click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as Word file' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.docx$/);
  await page.getByLabel('Language of the report').selectOption({ label: 'Français' });
  await expect(page.getByLabel('Language of the report')).toHaveValue('fr');
  await print();
  await expect(report).toContainText('Plan de contrôle');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the glossary shows each term in three languages', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('ultrasim-prefs', JSON.stringify({ state: { noticeRead: true }, version: 0 })),
  );
  await page.goto('./');
  await page.getByRole('button', { name: 'Learn' }).click();
  await page.getByRole('menuitem', { name: 'Glossary' }).click();
  await page.getByRole('searchbox', { name: 'Search in all languages' }).fill('sabot');
  const row = page.getByRole('row', { name: /^Wedge / });
  await expect(row).toContainText('Sabot');
  await expect(row).toContainText('إسفين');
  await axe(page);
});
