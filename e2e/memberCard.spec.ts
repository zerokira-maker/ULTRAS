import { expect, test, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

/** One game, one page: looking at cards changes nothing. */
let page: Page;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  page = await browser.newPage();
  await playAFewStops(page);
});
test.afterAll(() => page.close());

const nav = (name: string) => page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + name) });
const card = () => page.getByTestId('member-profile');
const list = () => card().getByRole('button', { name: "Torna all'elenco" });

/** The card starts at the top of what is seen, and stays there. */
async function cardInSight(name: string) {
  const title = card().getByRole('heading', { level: 2, name });
  await expect(title).toBeInViewport();
  await expect(list()).toBeFocused();
  await page.waitForTimeout(400);
  await expect(title).toBeInViewport();
  expect((await card().boundingBox())!.y).toBeLessThan(200);
}

test('a name in another screen leads to the card, not to the list', async () => {
  await nav('Organigramma').click();
  const holder = page.getByRole('main').locator('button[data-variant="nav"], button').filter({ hasText: /^\p{Lu}\p{L}+ \p{Lu}/u }).first();
  const name = (await holder.innerText()).trim().split('\n')[0]!;
  await holder.click();
  await cardInSight(name);
  await page.screenshot({ path: 'test-results/member-card.png' });
});

test('from the menu the screen starts from the list', async () => {
  await nav('Home').click();
  await nav('Membri').click();
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  await expect(card()).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('a row leads to its card, and back to the same row', async () => {
  const row = page.getByTestId('members-table').locator('tbody tr').nth(4).getByRole('button');
  const name = (await row.innerText()).trim();
  await row.click();
  await cardInSight(name);
  await page.keyboard.press('Enter');
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
  // The same row again: still to its card.
  await page.keyboard.press('Enter');
  await cardInSight(name);
});
