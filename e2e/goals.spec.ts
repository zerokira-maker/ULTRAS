import { expect, test, type Page } from '@playwright/test';
import { asRole, exportGame, openSave, playAFewStops } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** One game for the whole file: every test starts from its own edit of it. */
let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  exported = await exportGame(browser);
});

const withRole = (roleId: string): Buffer => asRole(exported, roleId);
const open = openSave;

test('the first steps are on the Home screen, with where he is and by when', async ({ page }) => {
  await playAFewStops(page);
  await goTo(page, 'Home');
  const panel = page.getByTestId('home-goals');
  await expect(panel).toContainText('Passo 1 di 4');
  await expect(panel).toContainText(/\d su 3/);
  await expect(panel).toContainText('Entro il');
  await expect(panel.getByRole('progressbar')).toHaveCount(1);
});

test('a proposal is followed with the keyboard, and given up only after a question', async ({ page }) => {
  await open(page, withRole('active-member'));
  await goTo(page, 'Home');
  const panel = page.getByTestId('home-goals');
  const offers = panel.getByTestId('offered-goals').getByTestId('goal');
  await expect(offers).toHaveCount(3);
  const first = offers.first().getByRole('button', { name: /^Segui/ });
  // With the arrows alone, as with a controller: across to the panel, then down to the first one.
  const inside = () => panel.evaluate((el) => el.contains(document.activeElement));
  for (let i = 0; i < 6 && !(await inside()); i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 6 && !(await first.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel.getByTestId('active-goals').getByTestId('goal')).toHaveCount(1);
  await expect.poll(inside).toBe(true);

  await panel.getByRole('button', { name: 'Tutti gli obiettivi' }).click();
  const detail = page.getByTestId('career-goals');
  await detail.getByRole('button', { name: /^Rinuncia/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Il morale ne risente');
  await dialog.getByRole('button', { name: 'Annulla' }).click();
  await expect(detail.getByRole('button', { name: /^Rinuncia/ })).toHaveCount(1);
  await detail.getByRole('button', { name: /^Rinuncia/ }).click();
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(detail.getByRole('button', { name: /^Rinuncia/ })).toHaveCount(0);
  await expect(detail.getByTestId('closed-goals')).toContainText('Lasciato');
  await expect.poll(() => detail.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test('the leader chooses the two goals of the group', async ({ page }) => {
  await open(page, withRole('group-leader'));
  await goTo(page, 'Home');
  await page.getByTestId('home-goals').getByRole('button', { name: 'Scegli gli obiettivi del gruppo' }).click();
  const panel = page.getByTestId('group-goals');
  const confirm = panel.getByRole('button', { name: 'Conferma la scelta' });
  await expect(confirm).toBeDisabled();
  const picks = panel.getByRole('button', { name: /^Scegli:/ });
  await expect(picks).toHaveCount(4);
  await picks.nth(0).click();
  await expect(confirm).toBeDisabled();
  await picks.nth(2).click();
  await confirm.click();
  await expect(panel.getByTestId('group-goals-active').getByTestId('goal')).toHaveCount(2);
  await expect(confirm).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

for (const language of ['Italiano', 'English'])
  test(`nothing goes out of its panel at 1280x720 with the largest text, ${language}`, async ({ page }) => {
    await open(page, withRole('group-leader'));
    await goTo(page, 'Impostazioni');
    await page.getByRole('radio', { name: 'Molto grande' }).click();
    await page.getByRole('radio', { name: language }).click();
    const screens = [['Home', 'Home', 'home-goals'], ['Carriera', 'Career', 'career-goals'], ['Gruppo', 'Group', 'group-goals']] as const;
    for (const [italian, english, id] of screens) {
      await goTo(page, language === 'English' ? english : italian);
      const panel = page.getByTestId(id);
      await expect(panel).toBeVisible();
      const wide = await panel.evaluate((el) =>
        [...el.querySelectorAll<HTMLElement>('*')]
          .filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')
          .map((x) => x.textContent?.slice(0, 40)),
      );
      expect(wide, id).toEqual([]);
      await panel.screenshot({ path: `test-results/goals-${id}-${language}.png` });
    }
  });
