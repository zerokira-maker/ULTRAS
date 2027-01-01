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

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The leader's books at the end of a season: twelve months with every kind of movement, two seasons
 * behind. Only to look at: the calendar has not been played up to this day.
 */
function withBooks(): Buffer {
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  for (const id of mine.roles['group-leader'] ?? []) {
    world.members[id].roles = ['card-holder'];
    mine.roles['card-holder'].push(id);
  }
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.roles = ['group-leader'];
  mine.memberIds.push(me.id);
  mine.roles['group-leader'] = [me.id];
  Object.assign(mine, { treasury: 12_345.6, legalFund: 780.4 });
  const months = Array.from({ length: 12 }, (_, i) => `${i < 6 ? 2026 : 2027}-${String(((i + 6) % 12) + 1).padStart(2, '0')}`);
  const lines = (i: number) => ({
    ...{ dues: 1035.4, bar: 412.3, rent: -900, material: -88.7, trips: -1240.5, choreography: -650.2 },
    ...(i < 3 && { cards: 2150.5 }),
    ...(i === 4 && { eventsIn: 150.5, eventsOut: -80, legal: -400, legalFund: -250, merger: 1320.1 }),
  });
  const legal = (i: number) => ({ dues: 51.8, ...(i === 4 && { transfer: 250, lawyers: -300, costs: -120.5, search: -60, events: 40, merger: 90 }) });
  mine.ledger = months.map((month, i) => ({ month, lines: lines(i), legal: legal(i) }));
  const add = (all: any[]) => {
    const out: Record<string, number> = {};
    for (const one of all) for (const [k, v] of Object.entries(one)) out[k] = Math.round(((out[k] ?? 0) + (v as number)) * 10) / 10;
    return out;
  };
  mine.ledgerSeasons = [
    { season: 2024, lines: { dues: 9000, rent: -7000.5 }, legal: {} },
    { season: 2025, lines: { dues: 10_400.4, rent: -9600, trips: -2000 }, legal: { dues: 300 } },
    { season: 2026, lines: add(months.map((_, i) => lines(i))), legal: add(months.map((_, i) => legal(i))) },
  ];
  world.date = '2027-06-20';
  return Buffer.from(JSON.stringify(save));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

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
  const wide = await page.evaluate(() =>
    ['main', 'main table']
      .flatMap((s) => [...document.querySelectorAll(s)].map((el) => (s === 'main' ? el : el.parentElement!)))
      .map((el) => el.scrollWidth - el.clientWidth),
  );
  expect(Math.max(...wide)).toBe(0);
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:economyUi|groupUi|error)\.[\w.-]+/g) ?? []).toEqual([]);
}

/** Numbers of a table, row by row, without their name. */
const numbers = (table: Locator) =>
  table.locator('tbody tr').evaluateAll((rows) =>
    rows.map((r) => [...r.querySelectorAll('td')].map((c) => Number(c.textContent!.replace(/[^\d-]/g, '')))),
  );
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

test('economy: months, seasons, forecast and legal fund add up on screen', async ({ page }) => {
  await open(page, withBooks());
  await goTo(page, 'Economia');
  await expect(page.getByRole('heading', { name: 'Economia', level: 1 })).toBeVisible();
  const tab = (name: string) => page.getByRole('radiogroup', { name: 'Sezioni dei conti' }).getByRole('radio', { name });

  // Twelve months and their total in one screen, no scrolling sideways.
  const months = page.getByTestId('book-months');
  await expect(months.locator('thead th')).toHaveCount(14);
  await expect(page.getByTestId('economy-cash')).toHaveText(/^12\.346\s€$/);
  await expect(page.getByTestId('treasury')).toContainText('12.346');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/economy-months.png' });
  const m = await numbers(months);
  // Kinds, then income, expenses, balance, what is left.
  const [income, expenses, net, closing] = m.slice(-4) as [number[], number[], number[], number[]];
  for (let i = 0; i < 13; i++) {
    expect(sum(m.slice(0, -4).map((r) => r[i]!))).toBe(net[i]);
    expect(income[i]! + expenses[i]!).toBe(net[i]);
  }
  for (const r of m.slice(0, -1)) expect(sum(r.slice(0, 12))).toBe(r[12]);
  expect(closing[11]).toBe(12_346);

  // With the arrows only. The season in progress is the total of its months.
  await moveTo(page, tab('Stagioni'));
  await page.keyboard.press('Enter');
  const seasons = page.getByTestId('book-seasons');
  await expect(seasons.locator('thead th')).toHaveText(['Euro', '2024/25', '2025/26', '2026/27']);
  const s = await numbers(seasons);
  expect(s.at(-2)![2]).toBe(net[12]);
  expect(s.at(-1)![2]).toBe(12_346);
  await expectTidy(page);

  await moveTo(page, tab('Previsione'));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('book-forecast').locator('thead th')).toHaveCount(7);
  // In June: the next season has no calendar yet.
  await expect(page.getByRole('main')).toContainText('Cassa prevista a fine giugno');
  await expect(page.getByRole('main')).toContainText('Il calendario della prossima stagione non è ancora uscito');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/economy-forecast.png' });

  await moveTo(page, tab('Cassa legale'));
  await page.keyboard.press('Enter');
  const l = await numbers(page.getByTestId('book-legal'));
  expect(l.at(-1)![11]).toBe(780);
  await expectTidy(page);
  // Down the rows of the table to the button, which opens where the money is moved.
  await moveTo(page, page.getByRole('button', { name: 'Versa dalla cassa del gruppo' }));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fund-legal')).toHaveText(/^780\s€$/);

  // The same books from the page of the group, in English too.
  await goTo(page, 'Gruppo');
  await page.getByRole('button', { name: 'Apri i conti' }).click();
  await expect(months).toBeVisible();
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Finances');
  await expect(months.locator('thead th')).toHaveCount(14);
  await expectTidy(page);

  // With the largest text the year does not fit: from a row, the arrows bring the last column in sight and back.
  await goTo(page, 'Settings');
  await page.getByRole('radio', { name: 'Extra large' }).click();
  await goTo(page, 'Finances');
  const rows = months.locator('tbody tr');
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 6 && !(await focused(rows.first())); i++) await page.keyboard.press('ArrowDown');
  await expect(rows.first()).toBeFocused();
  const last = months.locator('thead th').last();
  await expect(last).not.toBeInViewport({ ratio: 0.9 });
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(last).toBeInViewport({ ratio: 0.9 });
  await expect(rows.first()).toBeFocused();
  await page.screenshot({ path: 'test-results/economy-large-text.png' });
});

test('a career of an earlier version: the file is refused, and it says to start a new one', async ({ page }) => {
  const old = JSON.parse(exported) as { version: number };
  old.version -= 1;
  await open(page, Buffer.from(JSON.stringify(old)));
  await expect(page.getByRole('alert')).toContainText('non si può più aprire. Iniziane una nuova.');
  await expect(page.getByTestId('game-date')).toHaveCount(0);

  // The same file as this version writes it opens.
  await open(page, Buffer.from(exported));
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Salvataggi');
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Salvataggio completato.' })).toBeVisible();

  // Every save in this browser becomes one of the version before.
  await page.evaluate(async () => {
    const done = <T,>(r: IDBRequest<T>) =>
      new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const db = await done(indexedDB.open('ultras'));
    const slots = db.transaction('slots', 'readwrite').objectStore('slots');
    for (const slot of await done(slots.getAll())) await done(slots.put({ ...slot, version: slot.version - 1 }));
    db.close();
  });
  await page.goto('/');
  await expect(page.getByTestId('old-saves')).toContainText('Iniziane una nuova');
  await expect(page.getByRole('button', { name: /^Riprendi/ })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/old-saves-start.png' });
  await page.getByRole('button', { name: 'Carica partita' }).click();
  const slot = page.getByTestId('save-slot').first();
  await expect(slot.getByTestId('old-save')).toContainText('non si può più aprire');
  await expect(slot.getByRole('button', { name: 'Carica' })).toHaveCount(0);
  await expect(slot.getByRole('button', { name: 'Elimina' })).toBeVisible();
  await page.screenshot({ path: 'test-results/old-saves-list.png' });
});
