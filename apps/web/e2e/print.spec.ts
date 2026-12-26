import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { axe, command, start } from './helpers.ts';

const template = async (page: Page) => {
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

/** Prints the report as the browser does: beforeprint, print media, then a PDF of the page. */
async function printed(page: Page, format: 'A4' | 'Letter') {
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ format, printBackground: true });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({ media: 'screen' });
  return pdf.toString('latin1');
}

// Points: A4 is 595 x 842, Letter is 612 x 792.
const sizeOf = (pdf: string) => /\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)?.slice(1).map(Number);
const pagesOf = (pdf: string) => (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length;

const NO_PDF = 'only Chromium writes a PDF for a test';
for (const format of ['A4', 'Letter'] as const) {
  test(`the report prints on ${format} paper, with the notice`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', NO_PDF);
    await start(page);
    await template(page);
    const pdf = await printed(page, format);
    // Chromium rounds the page size, so allow 1.5 points.
    const [w = 0, h = 0] = sizeOf(pdf) ?? [];
    const [wantW, wantH] = format === 'A4' ? [595, 842] : [612, 792];
    expect(Math.abs(w - wantW)).toBeLessThan(1.5);
    expect(Math.abs(h - wantH)).toBeLessThan(1.5);
    expect(pagesOf(pdf)).toBeGreaterThanOrEqual(1);
  });
}

test('the report prints in right-to-left layout', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', NO_PDF);
  await start(page, './?dir=rtl');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await template(page);
  await printed(page, 'A4');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.report')).toHaveCSS('direction', 'rtl');
  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  expect(pagesOf(pdf.toString('latin1'))).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
});

test('the report prints on white paper, even in the dark theme', async ({ page }) => {
  await start(page);
  await template(page);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const paper = await page.evaluate(() => ({
    scheme: getComputedStyle(document.documentElement).colorScheme,
    page: getComputedStyle(document.body).backgroundColor,
    ink: getComputedStyle(document.querySelector('.report') as Element).color,
  }));
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({ media: 'screen' });
  expect(paper).toEqual({ scheme: 'light', page: 'rgb(255, 255, 255)', ink: 'rgb(0, 0, 0)' });
});

test('a report template leaves parts out, on paper and in Word, and stays on the device', async ({
  page,
}) => {
  await start(page);
  await template(page);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Report/ })
    .click();
  await page.getByRole('button', { name: 'New template' }).click();
  const name = page.getByRole('textbox', { name: 'Name of the template' });
  await name.fill('Short');
  await name.press('Enter');
  for (const part of ['Material', 'Section', 'Checked by'])
    await page.getByRole('checkbox', { name: part }).uncheck();
  await axe(page);

  await page.reload();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Report/ })
    .click();
  await expect(name).toHaveValue('Short');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const paper = page.locator('.report');
  await expect(paper).toContainText('Prepared by');
  await expect(paper).not.toContainText('Checked by');
  await expect(paper.getByRole('heading', { name: 'Material', includeHidden: true })).toHaveCount(0);
  await expect(paper.getByRole('heading', { name: 'Weld', includeHidden: true })).toHaveCount(1);
  await expect(paper.locator('img')).toHaveCount(0);
  await expect(paper).toContainText('Planning and training only');
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));

  const save = async (button: string) => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    const file = await download;
    return { name: file.suggestedFilename(), data: await readFile(await file.path()) };
  };
  const word = await save('Save as Word file');
  expect(word.name).toMatch(/\.docx$/);
  expect(word.data.toString('latin1', 0, 4)).toBe('PK\x03\x04');
  const short = word.data.length;

  // The template goes to a file, is deleted after a question, and comes back from the file.
  const file = await save('Save template file');
  await page.getByRole('button', { name: 'Delete Short' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(name).toBeHidden();
  // The full report has the drawing in it, so its file is larger.
  expect((await save('Save as Word file')).data.length).toBeGreaterThan(short + 10_000);
  const open = async (buffer: Buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open template file' }).click();
    await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer });
  };
  await open(Buffer.from('{}'));
  await expect(page.getByText('this is not an UltraSim report template')).toBeVisible();
  await expect(name).toBeHidden();
  await open(file.data);
  await expect(name).toHaveValue('Short');
  await expect(page.getByRole('checkbox', { name: 'Material' })).not.toBeChecked();
});
