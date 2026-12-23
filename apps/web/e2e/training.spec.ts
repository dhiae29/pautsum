import { expect, test, type Page } from '@playwright/test';
import { axe, command, start, stored } from './helpers.ts';

test.setTimeout(180_000);
let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
});
test.afterEach(() => expect(problems).toEqual([]));

const step = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();
const plate = async (page: Page) => {
  await start(page);
  await command(page, 'New from a template');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Plate, single V/ })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

test('the wizard goes from the part to a plan without gaps, and undo takes it back', async ({ page }) => {
  await start(page);
  await command(page, 'New project');
  await command(page, 'Wizard: from the part');
  const wizard = page.getByRole('dialog', { name: 'From the part to a scan plan' });
  await wizard.getByRole('textbox', { name: 'Thickness' }).fill('12');
  await page.keyboard.press('Enter');
  await axe(page);
  for (let i = 0; i < 3; i++) await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByText('Found a plan without gaps')).toBeVisible({ timeout: 90_000 });
  await axe(page);
  await wizard.getByRole('button', { name: 'Use this plan' }).click();
  await expect(wizard).toBeHidden();
  await expect(page.getByTestId('coverage-weld')).toHaveText(/^(100|99\.\d) %$/, { timeout: 30_000 });
  await expect(page.getByRole('navigation').getByRole('button', { name: /^Groups/ })).toContainText(
    '2 groups',
  );
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('navigation').getByRole('button', { name: /^Groups/ })).not.toContainText(
    '2 groups',
  );
});

test('the exam hides its flaw everywhere until the answer is given', async ({ page }) => {
  // Always the same flaw: a root crack, which this plan sees well.
  await page.addInitScript(() => (Math.random = () => 0.35));
  await plate(page);
  await step(page, /^Groups/);
  const drawing = () =>
    page
      .locator('canvas[aria-label^="Section through"]')
      .evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await step(page, /^Flaws/);
  await page.waitForTimeout(1500);
  const before = await drawing();
  await page.getByRole('button', { name: 'Learn' }).click();
  await page.getByRole('menuitem', { name: 'Exam: find a hidden flaw' }).click();
  const exam = page.getByRole('dialog', { name: 'Exam: find a hidden flaw' });
  await axe(page);
  await exam.getByRole('button', { name: 'Start the exam' }).click();
  await expect(exam).toBeHidden();
  await page.getByRole('button', { name: 'Indications', exact: true }).click();
  // The probes hear it.
  await expect(page.getByText(/^[1-9]\d* echo(es)? over gate A/).first()).toBeVisible({ timeout: 90_000 });
  // Nothing else shows it: not the list, not the drawing, not the stored project, not the browser storage.
  await step(page, /^Flaws/);
  await expect(page.getByRole('navigation').getByRole('button', { name: /^Flaws/ })).toContainText(
    'not chosen',
  );
  expect(await drawing()).toBe(before);
  await page.waitForTimeout(800);
  const kept = (await stored(page)).find((p) => p.project.name.startsWith('Exam:'));
  expect(kept?.project).toMatchObject({ flaws: [] });
  const local = await page.evaluate(() => JSON.stringify(localStorage));
  expect(local).not.toMatch(/"flaws\\*":\[\{/);
  expect(await page.evaluate(() => localStorage.getItem('ultrasim-exams'))).toBeNull();
  // The answer: wrong kind on purpose, one number, the others left empty.
  await page.getByRole('button', { name: 'Exam: give my answer' }).click();
  await expect(exam.getByTestId('exam-result')).toHaveCount(0);
  await exam.getByLabel('What is it?').selectOption({ label: 'Slag' });
  await exam.getByLabel('Middle, along the weld').fill('30');
  await exam.getByRole('button', { name: 'Give my answer and show the flaw' }).click();
  const result = exam.getByTestId('exam-result');
  await expect(result).toContainText('Root crack');
  await expect(result).toContainText('not the same');
  await expect(result.getByRole('row', { name: /^Middle, along the weld/ })).toContainText('30 mm');
  await expect(exam.getByTestId('past')).toContainText('1 exam so far. Kind found: 0');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation').getByRole('button', { name: /^Flaws/ })).toContainText('1 flaw');
  await page.waitForTimeout(1500);
  expect(await drawing()).not.toBe(before);
});

test('an exam ends without its answer when the part changes', async ({ page }) => {
  await plate(page);
  await command(page, 'Exam: find a hidden flaw');
  await page.getByRole('button', { name: 'Start the exam' }).click();
  await expect(page.getByRole('button', { name: 'Exam: give my answer' })).toBeVisible();
  await step(page, /^Component/);
  await page.getByRole('textbox', { name: 'Thickness' }).first().fill('30');
  await page.keyboard.press('Enter');
  await expect(page.locator('#message')).toContainText('The exam has ended');
  await expect(page.getByRole('button', { name: 'Exam: give my answer' })).toBeHidden();
});

test('questions: the answer is checked, explained, and counted after a reload', async ({ page }) => {
  await start(page);
  await command(page, 'Practice questions');
  const quiz = page.getByRole('dialog', { name: 'Practice questions' });
  await quiz.getByRole('button', { name: /^Skip distance/ }).click();
  const text = await quiz.getByTestId('question').innerText();
  const [T = NaN, angle = NaN] = [...text.matchAll(/[\d.]+(?= mm|°)/g)].map(Number);
  await quiz.getByLabel('Your answer').fill((2 * T * Math.tan((angle * Math.PI) / 180)).toFixed(1));
  await quiz.getByRole('button', { name: 'Check' }).click();
  await expect(quiz.getByText(/^Yes:/)).toBeVisible();
  await expect(quiz.getByText('skip = 2 · T · tan(angle)')).toBeVisible();
  await axe(page);
  await quiz.getByRole('button', { name: /^Decibels/ }).click();
  await quiz.getByLabel('Your answer').fill('90');
  await quiz.getByRole('button', { name: 'Check' }).click();
  await expect(quiz.getByText(/^Not yet/)).toBeVisible();
  await page.reload();
  await command(page, 'Practice questions');
  await expect(quiz.getByRole('button', { name: /^Skip distance/ })).toContainText('1 of 1');
  await expect(quiz.getByRole('button', { name: /^Decibels/ })).toContainText('0 of 1');
});

test('own readings stand beside ours and in the trust badge', async ({ page }) => {
  await plate(page);
  await step(page, /^Flaws/);
  await page.getByRole('combobox', { name: 'Type' }).first().selectOption({ label: 'Lack of fusion' });
  await page.getByRole('button', { name: 'Add a flaw' }).click();
  await page.getByRole('button', { name: 'Indications', exact: true }).click();
  await page.getByRole('button', { name: 'Keep', exact: true }).click({ timeout: 90_000 });
  const row = page.getByRole('row', { name: /^I1/ });
  const ours = parseFloat(await row.getByRole('cell').first().innerText());
  await row.getByRole('textbox', { name: 'Real height, % of I1' }).fill(String(ours * 2));
  await page.keyboard.press('Tab');
  await expect(row.getByTestId('apart')).toHaveText(/^6(\.\d)? dB$/);
  await page.getByRole('button', { name: 'How sure? formulas only' }).click();
  await expect(page.getByTestId('own-readings')).toContainText('1 height');
  await axe(page);
});
