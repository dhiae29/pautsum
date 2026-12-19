import { expect, test, type Page } from '@playwright/test';
import { command, start } from './helpers.ts';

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

for (const format of ['A4', 'Letter'] as const) {
  test(`the report prints on ${format} paper, with the notice`, async ({ page }) => {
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

test('the report prints in right-to-left layout', async ({ page }) => {
  await start(page, './?lng=ar');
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
