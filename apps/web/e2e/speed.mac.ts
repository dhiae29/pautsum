import { expect, test } from '@playwright/test';
import { command, start } from './helpers.ts';

// Not a pass or fail on speed: it writes the numbers of this machine as a note on the GitHub run.
test('how fast the full-wave preview plays here', async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Plate, single V/ })
    .click();
  await page.waitForTimeout(8000);
  await page.getByRole('tab', { name: 'Full wave' }).click();
  await page.evaluate(() => {
    const times: number[] = [];
    Object.assign(window, { times });
    const own = CanvasRenderingContext2D.prototype;
    const put = own.putImageData as (data: ImageData, x: number, y: number) => void;
    own.putImageData = function (this: CanvasRenderingContext2D, data: ImageData, x: number, y: number) {
      if (data.width > 400) times.push(performance.now());
      put.call(this, data, x, y);
    };
  });
  const panel = page.locator('section[aria-label="Full wave"]');
  await panel.getByRole('button', { name: 'Play preview' }).click();
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeHidden({ timeout: 150_000 });
  const times = await page.evaluate(() => (window as unknown as { times: number[] }).times);
  const seconds = ((times.at(-1) ?? 0) - (times[0] ?? 0)) / 1000;
  const text = (await panel.innerText()).split('\n').filter((l) => /GPU|processor|per second/.test(l));
  console.log(
    `::notice title=Full-wave speed::${times.length} pictures in ${seconds.toFixed(1)} s, ` +
      `${((times.length - 1) / seconds).toFixed(1)} per second. ${text.join(' ')}`,
  );
  expect(times.length).toBeGreaterThan(200);
});
