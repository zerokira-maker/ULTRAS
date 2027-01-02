/** The focus stays in the panel whose button was pressed, even when the answer of the simulation is late. */
import { expect, test, type Page } from '@playwright/test';
import { answerLate, asRole, canBeLate, exportGame, LATE_MS, LIBRARY_MS, openSave } from './helpers';

let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  exported = await exportGame(browser);
});

/** An active member with goals to choose, on this screen; from now on the worker hears everything late. */
async function openLate(page: Page, screen: string, lateMs = LATE_MS): Promise<void> {
  await canBeLate(page);
  await openSave(page, asRole(exported, 'active-member'));
  await page.getByRole('navigation').getByRole('button', { name: screen, exact: true }).click();
  await expect(page.getByRole('button', { name: /^Segui/ })).toHaveCount(3);
  await answerLate(page, lateMs);
}

const followFirst = (page: Page): Promise<void> => page.getByRole('button', { name: /^Segui/ }).first().click();
const followed = (page: Page): Promise<void> => expect(page.getByRole('button', { name: /^Segui/ })).toHaveCount(2);

for (const [screen, id] of [['Home', 'home-goals'], ['Carriera', 'career-goals']] as const)
  test(`a goal followed in ${screen} leaves the focus on the next one`, async ({ page }) => {
    await openLate(page, screen);
    await followFirst(page);
    await followed(page);
    await page.waitForTimeout(LIBRARY_MS);
    await expect(page.getByTestId(id).getByRole('button', { name: /^Segui/ }).first()).toBeFocused();
  });

test('with the last place taken, the focus goes to a button that works', async ({ page }) => {
  await openLate(page, 'Carriera');
  await followFirst(page);
  await followed(page);
  await followFirst(page);
  const drop = page.getByTestId('career-goals').getByRole('button', { name: /^Rinuncia/ });
  await expect(drop).toHaveCount(2);
  await page.waitForTimeout(LIBRARY_MS);
  await expect(drop.first()).toBeFocused();
});

test('a goal given up after the question leaves the focus in the panel', async ({ page }) => {
  await openLate(page, 'Carriera');
  await followFirst(page);
  await followed(page);
  const panel = page.getByTestId('career-goals');
  const drop = panel.getByRole('button', { name: /^Rinuncia/ });
  await drop.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(drop).toHaveCount(0);
  await page.waitForTimeout(LIBRARY_MS);
  await expect(panel.getByRole('button', { name: /^Segui/ }).first()).toBeFocused();
});

test('who moves on while the answer is on its way is not called back', async ({ page }) => {
  // Time for the arrows, on a slow machine too.
  await openLate(page, 'Home', 1500);
  await followFirst(page);
  const menu = page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true });
  for (let i = 0; i < 6 && !(await menu.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('ArrowLeft');
  await expect(menu).toBeFocused();
  await expect(page.getByRole('button', { name: /^Segui/ })).toHaveCount(3);
  await followed(page);
  await page.waitForTimeout(LIBRARY_MS);
  await expect(menu).toBeFocused();
});
