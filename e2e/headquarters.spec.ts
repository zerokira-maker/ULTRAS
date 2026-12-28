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

/** The strongest group of the curva with the protagonist in this role, a small place, no merchandise and 60 flags, 50 of them inside. */
function withPlace(role: 'group-leader' | 'hq-manager', owed: number): Buffer {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  for (const id of mine.roles[role] ?? []) {
    world.members[id].roles = ['card-holder'];
    mine.roles['card-holder'].push(id);
  }
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.roles = [role];
  mine.memberIds.push(me.id);
  mine.roles[role] = [me.id];
  const flags = (storage: string, quantity: number) => ({
    ...{ id: `flag@${storage}`, type: 'flag', illegal: false, impact: 0, searchRisk: 0, heatOnUse: 0 },
    ...{ quantity, storage },
  });
  const none = { scarf: 0, hoodie: 0, tshirt: 0, sticker: 0 };
  Object.assign(mine, {
    treasury: 9000,
    hq: { level: 'small', owed },
    inventory: [flags('hq', 50), flags('home', 10)],
    merch: { ...mine.merch, stock: none, old: none, orders: [] },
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
  for (let i = 0; i < 25 && !(await focused(target)); i++) {
    const key = await target.evaluate((el) => {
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
  // A table finds out that it is too wide just before it is painted.
  const wide = () =>
    page.evaluate(() => {
      const main = document.querySelector('main')!;
      return main.scrollWidth - main.clientWidth;
    });
  await expect.poll(wide).toBe(0);
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:hqUi|hqPlace|hqMsg|groupUi|inventory|error)\.[\w.-]+/g) ?? []).toEqual([]);
}

test('the leader changes the place of the group, with the arrows only', async ({ page }) => {
  await open(page, withPlace('group-leader', 90));
  await goTo(page, 'Sede');
  await expect(page.getByRole('heading', { name: 'Sede e inventario', level: 1 })).toBeVisible();
  const panel = page.getByTestId('hq-panel');
  await expect(page.getByTestId('hq-today')).toHaveText('Locale piccolo');
  await expect(page.getByTestId('hq-store')).toHaveText('50 pezzi su 50');
  await expect(page.getByTestId('hq-owed')).toContainText(/90\s€/);
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/hq-leader.png' });

  // A garage holds less: the dialog says what goes home, and nothing happens on Cancel.
  const garage = panel.getByTestId('hq-garage').getByRole('button');
  await moveTo(page, garage);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/270\s€/);
  await expect(dialog).toContainText('vanno a casa dei membri: 30');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('treasury')).toContainText('9000');

  const full = panel.getByTestId('hq-full').getByRole('button');
  await moveTo(page, full);
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByTestId('hq-today')).toHaveText('Sede completa');
  // The flags that were in the homes come in too.
  await expect(page.getByTestId('hq-store')).toHaveText('60 pezzi su 150');
  await expect(page.getByTestId('hq-owed')).toHaveCount(0);
  await expect(page.getByTestId('treasury')).toContainText('7770');
  // The focus stays on the row of the place just taken.
  await expect(panel.getByTestId('hq-full')).toBeFocused();
  await expectTidy(page);

  // The message and the news of the move; then from the page of the group, in English.
  await page.getByRole('navigation').getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.locator('[aria-labelledby="inbox-title"] li button').first()).toContainText('Si cambia sede');
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Group');
  await page.getByRole('button', { name: 'Clubhouse and inventory' }).click();
  await expect(page.getByTestId('hq-store')).toHaveText('60 items out of 150');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/hq-english.png' });
});

test('the hq-manager proposes and gets an answer at once', async ({ page }) => {
  await open(page, withPlace('hq-manager', 0));
  await goTo(page, 'Sede');
  const none = page.getByTestId('hq-none');
  await expect(none).toContainText('difficile');
  await none.getByRole('button', { name: /Proponi/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Lo proponi al capo');
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.locator('[aria-labelledby="inbox-title"] li button').first()).toContainText(/La sede resta|Niente più sede/);
  await goTo(page, 'Sede');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/hq-manager.png' });
});
