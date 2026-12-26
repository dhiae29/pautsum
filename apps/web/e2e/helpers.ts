import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Opens the app with the first notice already read. */
export async function start(page: Page, address = './', waitUntil: 'load' | 'commit' = 'load') {
  await page.addInitScript(() => {
    if (!localStorage.getItem('ultrasim-prefs'))
      localStorage.setItem('ultrasim-prefs', JSON.stringify({ state: { noticeRead: true }, version: 0 }));
  });
  await page.goto(address, { waitUntil });
  await expect(page.locator('footer')).toContainText('Planning and training only');
}

/** The stored projects, as they are in the browser. Empty until the app has made its database. */
export const stored = (page: Page) =>
  page.evaluate(async () =>
    (await indexedDB.databases()).length === 0
      ? []
      : new Promise<{ id: string; project: Record<string, never> & { name: string } }[]>((resolve) => {
          const open = indexedDB.open('ultrasim');
          open.onsuccess = () => {
            const all = open.result.transaction('projects').objectStore('projects').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(all.result);
            };
          };
        }),
  );

export const command = async (page: Page, words: string) => {
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Find a command').fill(words);
  await page.keyboard.press('Enter');
  await expect(page.getByPlaceholder('Find a command')).toBeHidden();
};
export const axe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
