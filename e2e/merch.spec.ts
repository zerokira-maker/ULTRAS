import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { playAFewStops, actionsIn } from './helpers';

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

/** The strongest group of the curva with the protagonist in this role: a small place, nothing in store but last season's scarves. */
function withStall(role: 'group-leader' | 'card-holder', treasury: number): Buffer {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  for (const id of role === 'card-holder' ? [] : (mine.roles[role] ?? [])) {
    world.members[id].roles = ['card-holder'];
    mine.roles['card-holder'].push(id);
  }
  if (role !== 'card-holder') mine.roles[role] = [];
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.roles = [role];
  mine.memberIds.push(me.id);
  mine.roles[role] = [...(mine.roles[role] ?? []), me.id];
  const none = { scarf: 0, hoodie: 0, tshirt: 0, sticker: 0 };
  Object.assign(mine, {
    treasury,
    hq: { level: 'small', owed: 0 },
    inventory: [],
    merch: { ...mine.merch, stock: none, old: { ...none, scarf: 7 }, orders: [] },
    fundraising: { collectionOn: null, partyOn: null, partyFlop: false, party: null },
  });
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
  expect(text.match(/\b(?:merchUi|merchMsg|merch|economyUi|hqUi|groupUi|error)\.[\w.-]+|[{}]|undefined|NaN/g) ?? []).toEqual([]);
}

test('the leader orders, collects and plans a party with the arrows only', async ({ page }) => {
  await open(page, withStall('group-leader', 5000));
  await goTo(page, 'Economia');
  await page.getByRole('radio', { name: 'Merchandising' }).click();
  const scarf = page.getByTestId('merch-scarf');
  await expect(scarf).toContainText('In magazzino: 0 · Della stagione scorsa: 7');
  await expect(scarf).toContainText(/150\s€ per 25 pezzi, venduti a 12\s€ l'uno/);
  await expectTidy(page);

  await moveTo(page, scarf.getByRole('button'));
  await page.keyboard.press('Enter');
  await expect(scarf).toContainText('In arrivo: 25');
  await expect(page.getByTestId('treasury')).toContainText('4850');
  await expect(scarf.getByRole('button')).toBeFocused();

  const collection = page.getByTestId('fund-collection');
  await moveTo(page, collection.getByRole('button'));
  await page.keyboard.press('Enter');
  await expect(collection).toContainText('Non prima');
  await expect(collection.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  const party = page.getByTestId('fund-party');
  await expect(party).toContainText('da pagare subito');
  await moveTo(page, party.getByRole('button'));
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('escono subito dalla cassa');
  await dialog.getByRole('button', { name: 'Annulla' }).press('Enter');
  await expect(party).not.toContainText('In programma');
  await expect(party.getByRole('button')).toBeFocused();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(party).toContainText('In programma');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/merch-leader.png', fullPage: true });

  // The books keep each one on a line of its own.
  await page.getByRole('radio', { name: 'Mesi' }).click();
  await expect(page.getByTestId('book-months')).toContainText('Merchandising, produzione');
  await expect(page.getByTestId('book-months')).toContainText('Raccolte e feste');
  await expect(page.getByTestId('book-months')).toContainText('Feste, spese');
  await expectTidy(page);
  // Last season's scarves are a box in the store.
  await goTo(page, 'Sede');
  await expect(page.getByTestId('hq-boxes')).toContainText('Scatoloni di merce nel magazzino: 1');
  await expectTidy(page);
});

test('without money the buttons say why; a member only looks, in English too', async ({ page }) => {
  await open(page, withStall('group-leader', 30));
  await goTo(page, 'Economia');
  await page.getByRole('radio', { name: 'Merchandising' }).click();
  for (const id of ['merch-scarf', 'merch-hoodie', 'fund-party']) {
    await expect(page.getByTestId(id).getByRole('button')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId(id)).toContainText('In cassa non ci sono abbastanza soldi.');
  }
  await expect(page.getByTestId('fund-collection').getByRole('button')).toHaveAttribute('aria-disabled', 'false');

  await open(page, withStall('card-holder', 5000));
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Finances');
  await page.getByRole('radio', { name: 'Merchandise' }).click();
  await expect(page.getByTestId('merch-panel')).toContainText('Whoever leads the group sees to it');
  await expect(actionsIn(page.getByTestId('merch-panel'))).toHaveCount(0);
  await expect(page.getByTestId('fund-party')).toContainText('runs the clubhouse');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/merch-english.png', fullPage: true });
});
