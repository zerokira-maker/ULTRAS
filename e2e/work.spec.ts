import { expect, test, type Page } from '@playwright/test';
import { asRole, exportGame, openSave, simulateToday } from './helpers';

/** The Work screen: the week hour by hour, the matches on it, and the leave. */
test.setTimeout(120_000);
let exported: string;
test.beforeAll(async ({ browser }) => {
  exported = await exportGame(browser);
});

const as = (kind: string) =>
  asRole(exported, 'social-media-manager', (_world, me) => {
    me.job = { kind, monthlySalary: 1300, standing: 65, absences: 0 };
  });
const open = async (page: Page, kind: string) => {
  await openSave(page, as(kind));
  // On the day of a match its bar takes room above every screen.
  await simulateToday(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Lavoro', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lavoro', level: 1 })).toBeVisible();
};

test('a shift worker sees what overlaps, asks once and is told yes or no', async ({ page }) => {
  await open(page, 'shift-worker');
  const calendar = page.getByTestId('work-calendar');
  // Five days, but for a week across two months.
  await expect(calendar.locator('[data-block="work"]').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

  // One slot for each hour of the day, all in one screen: nothing has to be scrolled to see the evening.
  await page.screenshot({ path: test.info().outputPath('top.png') });
  const main = page.getByRole('main');
  expect(await main.evaluate((el) => el.scrollTop)).toBe(0);
  const box = (await calendar.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(720);
  for (const hour of ['00:00', '09:00', '12:00', '23:00']) await expect(calendar.getByText(hour, { exact: true })).toHaveCount(1);

  const ask = page.getByRole('button', { name: 'Richiedi permesso' });
  const week = page.getByTestId('work-week');
  for (let i = 0; i < 20 && (await ask.count()) === 0; i++) {
    const before = await week.innerText();
    await page.getByRole('button', { name: 'Settimana dopo' }).click();
    await expect(week).not.toHaveText(before);
  }
  await expect(calendar.locator('[data-block="match"][data-clash]').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('week.png') });
  const row = page.locator('[data-testid^="work-match-"]').filter({ has: ask }).first();
  const id = await row.getAttribute('data-testid');
  await row.getByRole('button').click();
  const answer = page.getByTestId(id!).locator('[data-answer]');
  await expect(answer).toHaveText(/^(Permesso accordato.+ha detto di sì|Permesso negato.+ha detto di no)/);
  await expect(answer).toBeFocused();
  await expect(page.getByTestId(id!).getByRole('button')).toHaveCount(0);
  await page.getByRole('button', { name: 'Questa settimana' }).click();
  await expect(page.getByRole('button', { name: 'Questa settimana' })).toHaveCount(0);
});

test('who has no boss has nothing to ask', async ({ page }) => {
  await open(page, 'unemployed');
  await expect(page.getByTestId('work-calendar').locator('[data-block="work"]')).toHaveCount(0);
  await expect(page.getByTestId('work-facts')).toContainText('Nessun orario');
  await expect(page.getByRole('button', { name: 'Richiedi permesso' })).toHaveCount(0);
});
