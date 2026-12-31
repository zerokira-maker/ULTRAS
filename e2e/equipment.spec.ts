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

/** The strongest group of the curva with the protagonist in this role: a small place, 3 flag wavers, one flag, no drum. */
function withStock(role: 'group-leader' | 'materials-keeper' | 'card-holder', treasury: number): Buffer {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  const retire = (roleId: string) => {
    for (const id of mine.roles[roleId] ?? []) {
      world.members[id].roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    mine.roles[roleId] = [];
  };
  if (role !== 'card-holder') retire(role);
  for (const roleId of ['flag-waver', 'drummer']) retire(roleId);
  const free = mine.roles['card-holder'].splice(0, 5);
  mine.roles['flag-waver'] = free.slice(0, 3);
  mine.roles.drummer = free.slice(3);
  for (const id of free) world.members[id].roles = [mine.roles.drummer.includes(id) ? 'drummer' : 'flag-waver'];
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.roles = [role];
  mine.memberIds.push(me.id);
  mine.roles[role] = [...(mine.roles[role] ?? []), me.id];
  const item = (type: string, quantity: number) => ({
    ...{ id: `${type}@hq`, type, illegal: false, impact: 0, searchRisk: 0, heatOnUse: 0 },
    ...{ quantity, storage: 'hq' },
  });
  Object.assign(mine, {
    treasury,
    hq: { level: 'small', owed: 0 },
    inventory: [item('flag', 1), item('megaphone', 1)],
    wear: { megaphone: 0.25, drum: 0, flag: 0.5 },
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
  expect(text.match(/\b(?:equipUi|equipMsg|equipment|item|groupUi|inventory|matchday|error)\.[\w.-]+/g) ?? []).toEqual([]);
}

test('the leader buys flags and drums with the arrows only, and they go to the match', async ({ page }) => {
  await open(page, withStock('group-leader', 9000));
  await goTo(page, 'Sede');
  const panel = page.getByTestId('equipment-panel');
  await expect(panel.getByTestId('equipment-flag-numbers')).toContainText(/In magazzino: 1 · Ne servono: 3 · Usura: 50% · 20\s€/);
  await expect(panel.getByTestId('equipment-drum-numbers')).toContainText('In magazzino: 0 · Ne servono: 2');
  await expectTidy(page);

  await moveTo(page, panel.getByTestId('equipment-flag').getByRole('button'));
  await page.keyboard.press('Enter');
  await expect(panel.getByTestId('equipment-flag-numbers')).toContainText('In magazzino: 2');
  await expect(page.getByTestId('treasury')).toContainText('8980');
  // The rest in one go: a flag and two drums. The row goes away and the focus stays in the panel.
  const all = panel.getByTestId('equipment-missing');
  await expect(all).toContainText(/Mancano bandiere e tamburi: 260\s€ in tutto/);
  await moveTo(page, all.getByRole('button'));
  await page.screenshot({ path: 'test-results/equipment-leader.png', fullPage: true });
  await page.keyboard.press('Enter');
  await expect(panel.getByTestId('equipment-complete')).toHaveText('Non manca niente.');
  await expect(page.getByTestId('treasury')).toContainText('8720');
  await expect(panel.getByTestId('equipment-flag').getByRole('button')).toBeFocused();

  // By itself what serves goes to the match; he can change it and take it back.
  await goTo(page, 'Piano partita');
  const carried = page.getByTestId('carried-panel');
  await expect(carried.getByTestId('carried-flag@hq')).toHaveText('3');
  await expect(carried.getByTestId('carried-drum@hq')).toHaveText('2');
  const reset = carried.getByRole('button', { name: 'Porta quello che serve' });
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
  await carried.getByRole('button', { name: 'Porta meno: Bandiera' }).click();
  await expect(carried.getByTestId('carried-flag@hq')).toHaveText('2');
  await expect(carried).toContainText('li hai scelti tu');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/equipment-plan.png', fullPage: true });
  await reset.click();
  await expect(carried.getByTestId('carried-flag@hq')).toHaveText('3');
  await expect(reset).toBeFocused();

  // The books keep it on a line of its own.
  await goTo(page, 'Economia');
  await expect(page.getByRole('main')).toContainText('Bandiere, tamburi e megafoni');
  await expectTidy(page);
});

test('without money the button says why; a member only looks, in English too', async ({ page }) => {
  await open(page, withStock('group-leader', 50));
  await goTo(page, 'Sede');
  const panel = page.getByTestId('equipment-panel');
  const drum = panel.getByTestId('equipment-drum');
  await expect(drum.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  await expect(drum).toContainText('cassa');
  await expect(panel.getByTestId('equipment-flag').getByRole('button')).toHaveAttribute('aria-disabled', 'false');

  await open(page, withStock('card-holder', 9000));
  await goTo(page, 'Sede');
  await expect(panel.getByTestId('equipment-flag')).toBeVisible();
  await expect(actionsIn(panel)).toHaveCount(0);
  await expect(panel).toContainText('Se ne occupa chi guida il gruppo');
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Group');
  await page.getByRole('button', { name: 'Clubhouse and inventory' }).click();
  await expect(panel).toContainText('In stock: 1 · Needed: 3 · Wear: 50%');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/equipment-english.png', fullPage: true });
});
