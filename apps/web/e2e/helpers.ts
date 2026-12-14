import { expect, type Page } from '@playwright/test';

/** Opens the app with the first notice already read. */
export async function start(page: Page, address = './') {
  await page.addInitScript(() => {
    if (!localStorage.getItem('ultrasim-prefs'))
      localStorage.setItem('ultrasim-prefs', JSON.stringify({ state: { noticeRead: true }, version: 0 }));
  });
  await page.goto(address);
  await expect(page.locator('footer')).toContainText('Planning and training only');
}

/** The stored projects, as they are in the browser. Empty until the app has made its database. */
export const stored = (page: Page) =>
  page.evaluate(async () =>
    (await indexedDB.databases()).length === 0
      ? []
      : new Promise<{ id: string; project: Record<string, never> & { name: string } }[]>((resolve) => {
          const open = indexedDB.open('ultrasim', 1);
          open.onsuccess = () => {
            const all = open.result.transaction('projects').objectStore('projects').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(all.result);
            };
          };
        }),
  );
