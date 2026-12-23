import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

const signals = (page: Page) => page.locator('section[aria-label="Signals"]');

test('corrosion: the wall map shows the smallest wall and the area under the own limit', async ({ page }) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /corrosion map/ })
    .click();
  await signals(page).getByRole('button', { name: 'Wall map' }).click();
  const numbers = page.getByTestId('wall');
  await expect(numbers).toContainText(/Smallest: (6\.9|7\.0|7\.1) mm/, { timeout: 60_000 });
  await expect(numbers).not.toContainText('of the area under');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Signals/ })
    .click();
  const limit = page.getByRole('textbox', { name: 'Smallest wall allowed' });
  await limit.fill('8');
  await limit.press('Enter');
  await expect(numbers).toContainText('of the area under 8 mm');
  await axe(page);
});
