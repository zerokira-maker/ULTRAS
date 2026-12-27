import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** One game for the whole file: every test starts from its own edit of it. */
let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await browser.newPage();
  await playAFewStops(page);
  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  exported = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
});

/** The strongest group of the curva with the protagonist in this role, 3000 euro, and somebody else with the cash box. */
function withAccounts(role: 'group-leader' | 'treasurer' | 'card-holder'): Buffer {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  const stepDown = (roleId: string) => {
    for (const id of mine.roles[roleId] ?? []) {
      world.members[id].roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    mine.roles[roleId] = [];
  };
  if (role !== 'card-holder') stepDown(role);
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.roles = [role];
  mine.memberIds.push(me.id);
  mine.roles[role] = [...(mine.roles[role] ?? []), me.id];
  if (role !== 'treasurer' && !mine.roles.treasurer?.length) {
    const other = mine.roles['card-holder'].find((id: string) => id !== me.id);
    mine.roles['card-holder'] = mine.roles['card-holder'].filter((id: string) => id !== other);
    world.members[other].roles = ['treasurer'];
    mine.roles.treasurer = [other];
  }
  me.personalMoney = 300;
  const quiet = { voices: 20, taken: [], scared: null, check: null, lastCheck: null, caught: null, repaying: [], covered: [], barred: [] };
  Object.assign(mine, { treasury: 3000, hq: { level: 'small', owed: 0 }, accounts: quiet });
  return Buffer.from(JSON.stringify(save));
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

async function open(page: Page, buffer: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer });
}

const focused = (el: Locator) => el.evaluate((b) => b === document.activeElement);

/** With the arrows only, towards the target. */
async function moveTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await focused(target)); i++) {
    const key = await target.evaluate((el) => {
      // Out of the menu first.
      if (!document.activeElement!.closest('main')) return 'ArrowRight';
      const to = el.getBoundingClientRect();
      const from = document.activeElement!.getBoundingClientRect();
      if (to.top >= from.bottom) return 'ArrowDown';
      if (to.bottom <= from.top) return 'ArrowUp';
      return to.left > from.left ? 'ArrowRight' : 'ArrowLeft';
    });
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

/** Nothing wider than its box, no text missing (it would show its key). */
async function expectTidy(page: Page): Promise<void> {
  const wide = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return main.scrollWidth - main.clientWidth;
  });
  expect(wide).toBe(0);
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:accountsUi|accMsg|economyUi|groupUi|error)\.[\w.-]+|[{}]|undefined|NaN/g) ?? []).toEqual([]);
}

test('the leader has the accounts checked with the arrows only', async ({ page }) => {
  await open(page, withAccounts('group-leader'));
  await goTo(page, 'Economia');
  await page.getByRole('radio', { name: 'Conti' }).click();
  await expect(page.getByTestId('accounts-treasurer')).toContainText('La cassa la tiene');
  await expect(page.getByTestId('accounts-voices')).toHaveText('Voci tra i membri: qualcuna.');
  await expect(page.getByTestId('accounts-last')).toHaveText('Nessun controllo finora.');
  await expect(page.getByTestId('cashbox-panel')).toHaveCount(0);
  await expectTidy(page);
  const check = page.getByTestId('check-accounts');
  await moveTo(page, check.getByRole('button'));
  await page.keyboard.press('Enter');
  await expect(check).toContainText('la risposta arriva');
  await expect(check.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  await expect(check.getByRole('button')).toBeFocused();
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/accounts-leader.png' });
});

test('the protagonist with the cash box takes, waits and puts back; a member only looks, in English too', async ({ page }) => {
  await open(page, withAccounts('treasurer'));
  await goTo(page, 'Economia');
  await page.getByRole('radio', { name: 'Conti' }).click();
  await expect(page.getByTestId('check-accounts')).toHaveCount(0);
  const take = page.getByTestId('take-50');
  await moveTo(page, take.getByRole('button'));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cashbox-taken')).toContainText(/50\s€/);
  await expect(page.getByTestId('treasury')).toContainText('2950');
  await expect(take.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  await expect(take).toContainText('Non prima');
  await expect(page.getByTestId('accounts-receipts')).toContainText(/50\s€/);
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/accounts-own.png', fullPage: true });
  const back = page.getByTestId('return-cash').getByRole('button');
  await moveTo(page, back);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cashbox-taken')).toHaveText('Non hai preso niente.');
  await expect(page.getByTestId('treasury')).toContainText('3000');
  // The button is gone: the focus goes to the first one of the panel.
  await expect(page.getByTestId('take-20').getByRole('button')).toBeFocused();
  await page.getByRole('radio', { name: 'Mesi' }).click();
  await expect(page.getByTestId('book-months')).toContainText('Spese senza ricevuta');
  await expect(page.getByTestId('book-months')).toContainText('Soldi restituiti');

  await open(page, withAccounts('card-holder'));
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Finances');
  await page.getByRole('radio', { name: 'Accounts' }).click();
  await expect(page.getByTestId('accounts-panel')).toContainText('has the accounts checked');
  await expect(page.getByTestId('check-accounts')).toHaveCount(0);
  await expect(page.getByTestId('cashbox-panel')).toHaveCount(0);
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/accounts-english.png' });
});
