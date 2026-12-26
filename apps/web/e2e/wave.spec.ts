import { expect, test } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

// No WebGPU in this project: the run goes on the processor, on the smaller area, and says so.
let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Plate, single V/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
test.afterEach(() => expect(problems).toEqual([]));

test('a preview runs, says what model and where it runs, and can be stopped', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120_000);
  await page.getByRole('tab', { name: 'Full wave' }).click();
  const panel = page.locator('section[aria-label="Full wave"]');
  await panel.getByRole('button', { name: 'Play preview' }).click();
  await expect(panel.getByText(/Time [\d.]+ of [\d.]+ µs/)).toBeVisible({ timeout: 60_000 });
  // WebKit runs on a Mac, which has a GPU.
  const where =
    browserName === 'webkit'
      ? /Runs on the GPU|No GPU: runs on the processor/
      : /No GPU: runs on the processor/;
  await expect(panel.getByText(where)).toBeVisible();
  await expect(panel.getByText(/Full-wave 2D/)).toBeVisible();
  await expect(panel.getByText(/2D: the part is taken as endless/)).toBeVisible();
  await panel.getByRole('button', { name: 'Stop' }).click();
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeHidden();
  await axe(page);
});
