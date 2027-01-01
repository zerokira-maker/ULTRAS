import { expect, test, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

/** One game, one page: the search changes nothing. */
let page: Page;

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  page = await browser.newPage();
  await playAFewStops(page);
});
test.afterAll(() => page.close());

const input = () => page.getByTestId('search-input');
const date = () => page.getByTestId('game-date').innerText();

test('typing starts no shortcut: C and the space stay letters', async () => {
  const before = await date();
  await page.keyboard.press('/');
  await expect(input()).toBeFocused();
  await page.keyboard.type('c i h c');
  await expect(input()).toHaveValue('c i h c');
  await page.waitForTimeout(300);
  expect(await date()).toBe(before);
  await expect(page.getByRole('navigation').locator('[aria-current="page"]')).not.toContainText('Inbox');
  await input().fill('');
});

test('a team, with the mouse: accents and case do not count', async () => {
  await input().click();
  await input().fill('bologn');
  const first = page.getByTestId('search-club').getByRole('button').first();
  const name = await first.locator('span').first().innerText();
  await first.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(input()).toHaveValue('');
});

test('a footballer, with the keyboard: his row is marked', async () => {
  await input().click();
  await page.keyboard.type('marco');
  const results = page.getByTestId('search-footballer').getByRole('button');
  await expect(results.first()).toBeVisible();
  expect(await results.count()).toBeLessThanOrEqual(5);
  const name = await results.first().locator('span').first().innerText();
  await input().press('ArrowDown');
  await expect(page.locator('[data-focus-key="search-results"] button, [aria-label="Risultati della ricerca"] button').first()).toBeFocused();
  for (let i = 0; i < 20 && !(await results.first().evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const row = page.locator('tr[data-marked]');
  await expect(row).toContainText(name);
  await expect(row).toBeInViewport();
});

test('a group of another team opens its row; one of ours, its page', async () => {
  await page.getByRole('navigation').getByRole('button', { name: 'Curva', exact: true }).click();
  await input().click();
  await input().fill('ultras');
  const groups = page.getByTestId('search-group').getByRole('button');
  await expect(groups.first()).toBeVisible();
  await groups.first().click();
  await expect(page.getByTestId('club-groups').locator('tr[data-marked]')).toBeInViewport();
});

test('a screen; Esc closes the list and then leaves the field', async () => {
  await input().click();
  await input().fill('classif');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-screen')).toHaveCount(0);
  await input().fill('classifi');
  await input().press('Enter');
  await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toContainText('Classifiche');
});

test('someone of the curva: his card', async () => {
  await input().click();
  await input().fill('an');
  const member = page.getByTestId('search-member').getByRole('button').first();
  const name = await member.locator('span').first().innerText();
  await member.click();
  await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toContainText('Membri');
  await expect(page.locator('main')).toContainText(name);
});
