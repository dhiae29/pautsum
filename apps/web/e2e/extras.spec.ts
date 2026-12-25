import { expect, test, type Page } from '@playwright/test';
import { axe, command, start } from './helpers.ts';

/** A box as an STL text, 100 wide, 60 long and 20 high, with a hole of 20 x 10 along its length. */
const box = (() => {
  const ring = (x1: number, x2: number, z1: number, z2: number) =>
    [
      [x1, z1],
      [x2, z1],
      [x2, z2],
      [x1, z2],
    ] as [number, number][];
  const walls = (r: [number, number][]) =>
    r.flatMap(([x, z], i) => {
      const [u, w] = r[(i + 1) % 4] as [number, number];
      return [
        [`${x} 0 ${z}`, `${x} 60 ${z}`, `${u} 0 ${w}`],
        [`${u} 0 ${w}`, `${x} 60 ${z}`, `${u} 60 ${w}`],
      ];
    });
  const facets = [...walls(ring(0, 100, 0, 20)), ...walls(ring(40, 60, 5, 15))].map(
    (t) => `facet normal 0 0 0\nouter loop\n${t.map((p) => `vertex ${p}`).join('\n')}\nendloop\nendfacet\n`,
  );
  return `solid box\n${facets.join('')}endsolid box\n`;
})();
const pick = async (page: Page, name: string, data: string) => {
  const chooser = page.waitForEvent('filechooser');
  await command(page, 'Cut a 3D part');
  await (await chooser).setFiles({ name, mimeType: 'model/stl', buffer: Buffer.from(data) });
};

test('a 3D part is cut, and its outline becomes the component', async ({ page }) => {
  await start(page);
  await pick(page, 'bad.stl', 'hello');
  await expect(page.locator('#message')).toContainText('not an STL file');
  await pick(page, 'box.stl', box);
  const dialog = page.getByRole('dialog', { name: 'Cut a 3D part (STL)' });
  await expect(dialog).toContainText('2 outlines, 100 mm wide and 20 mm high');
  await dialog.getByLabel('Unit of the file').selectOption('in');
  await expect(dialog).toContainText('2540 mm wide');
  await dialog.getByLabel('Unit of the file').selectOption('mm');
  // The mesh has no end faces, so a cut along its length stays open. The window says so and offers nothing.
  await dialog.getByLabel('The scan runs along').selectOption('X');
  await expect(dialog.getByRole('status')).toContainText('mesh has a hole');
  await expect(dialog.getByRole('button', { name: 'Use as the component' })).toBeDisabled();
  await dialog.getByLabel('The scan runs along').selectOption('Y');
  await axe(page);
  await dialog.getByRole('button', { name: 'Use as the component' }).click();
  await expect(dialog).toBeHidden();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /^Component/ })
    .click();
  await expect(page.getByRole('combobox', { name: 'Type' })).toHaveValue('profile');
});

test('POD: typed readings give a curve, and too few of them do not', async ({ page }) => {
  await start(page);
  await command(page, 'POD from own readings');
  const dialog = page.getByRole('dialog', { name: 'POD from own readings' });
  const typed = dialog.getByRole('textbox');
  await typed.fill('1 0\n2 1\nabc');
  await expect(dialog).toContainText('Not read, line 3');
  await expect(dialog.getByRole('status')).toContainText('at least 3 found and 3 missed');
  await typed.fill('1 0\n1.5 0\n2 0\n2.5 1\n3 0\n3.5 1\n4 0\n4.5 1\n5 1\n6 1\n7 1');
  await expect(dialog).toContainText('11 readings: 6 found, 5 missed');
  await expect(dialog.getByRole('img')).toBeVisible();
  await expect(dialog).toContainText('With few readings');
  // The curve says nothing past the largest flaw of the trial.
  await expect(dialog).toContainText('above 7 mm, your largest flaw');
  await axe(page);
  // The readings stay on this device.
  await page.reload();
  await command(page, 'POD from own readings');
  await expect(dialog.getByRole('textbox')).toHaveValue(/^1 0\n1\.5 0/);
});

test('the lessons on grain, HTHA and plate waves work with own numbers', async ({ page }) => {
  await start(page);
  await command(page, 'Guided lessons');
  const lessons = page.getByRole('dialog', { name: 'Guided lessons' });
  await lessons.getByRole('button', { name: 'Weld grain' }).click();
  await lessons.getByLabel(/angle/i).fill('0');
  // sqrt(216e9 / 7900) and sqrt(129e9 / 7900).
  await expect(lessons).toContainText('5229 m/s');
  await expect(lessons).toContainText('4041 m/s');
  await lessons.getByRole('button', { name: 'HTHA' }).click();
  await expect(lessons).toContainText('0.549');
  await lessons.getByRole('button', { name: 'Plate waves' }).click();
  await expect(lessons).toContainText('S0 pulse speed');
  await axe(page);
});
