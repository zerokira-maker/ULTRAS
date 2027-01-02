import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { answerLate, canBeLate, CONTINUE, LIBRARY_MS, playAFewStops, simulateToday } from './helpers';

const goTo = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** A group ends at the start of the next day. The saved game can have stopped on a day of ours: the match comes first. */
async function nextDay(page: Page): Promise<void> {
  await simulateToday(page);
  await page.getByRole('button', { name: CONTINUE }).click();
}

/** One game for the whole file: every test imports its own edit of it. */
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

interface Edit {
  /** He leads the group; otherwise he is a member of it. */
  leads?: boolean;
  /** His group has ended today. */
  fallen?: boolean;
}

/** An old game: the group has one pezza, known only to the group itself. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function edited({ leads = false, fallen = false }: Edit): { file: Buffer; victim: string; club: string } {
  const save = JSON.parse(exported);
  const world = save.world;
  const us = world.followedClubId;
  const groups: any[] = world.fanbases[us].groupIds.map((id: string) => world.groups[id]);
  const mine = groups[0];
  const me = world.members[world.protagonistId];
  const club = Object.keys(world.fanbases).find((id) => id !== us && world.fanbases[id].aggregateGroups.length > 2)!;
  const victim = world.fanbases[club].aggregateGroups[0];
  delete world.banners;
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.joinedOn = '2015-01-01';
  me.roles = [leads ? 'group-leader' : 'card-holder'];
  if (leads) {
    for (const id of mine.roles['group-leader'] ?? []) {
      world.members[id].roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    mine.roles['group-leader'] = [me.id];
  } else mine.roles['card-holder'].push(me.id);
  if (!mine.memberIds.includes(me.id)) mine.memberIds.push(me.id);
  mine.capturedBanners = [{ fromClubId: club, fromGroupId: victim.id, groupName: victim.name, capturedOn: '2026-07-02' }];
  if (fallen) world.banners = { thefts: [], rebirths: [], ending: [mine.id], downfall: null };
  return { file: Buffer.from(JSON.stringify(save)), victim: victim.name, club };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function open(page: Page, file: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'banners.ultras.json', mimeType: 'application/json', buffer: file });
  await expect(page.getByTestId('game-date')).toBeVisible();
}

test('the leader burns a pezza of an old game: confirmation, remains, history', async ({ page }) => {
  const { file, victim } = edited({ leads: true });
  await open(page, file);
  await goTo(page, 'Pezze');
  await expect(page.getByTestId('banners-who')).toContainText('lo decidi solo tu');
  const card = page.getByTestId('trophy');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(victim);
  await card.getByRole('button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Non si torna indietro');
  await dialog.getByRole('button', { name: 'Annulla' }).click();
  await expect(card).toHaveAttribute('data-burned', 'false');
  await card.getByRole('button').click();
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(card).toHaveAttribute('data-burned', 'true');
  await expect(card).toContainText('Resti della pezza');
  await expect(card).toContainText('Bruciata il');
  await expect(card.getByRole('button')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Storico' }).click();
  await expect(page.getByTestId('banners-history').locator('tbody tr')).toHaveCount(1);
  await page.getByRole('radio', { name: 'Gemellati' }).click();
  await expect(page.getByText('Nessun furto con questi filtri.')).toBeVisible();
});

test('without a level 5 role the screen says who decides', async ({ page }) => {
  await open(page, edited({}).file);
  await goTo(page, 'Pezze');
  await expect(page.getByTestId('banners-who')).toContainText('lo decide chi è al vertice');
  await expect(page.getByTestId('trophy').getByRole('button')).toHaveCount(0);
});

test('the group ends: every screen opens, and he founds his own', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, edited({ leads: true, fallen: true }).file);
  await nextDay(page);
  await goTo(page, 'Gruppo');
  await expect(page.getByTestId('restart')).toBeVisible({ timeout: 15_000 });
  const nav = page.getByRole('navigation').getByRole('button');
  for (let i = 0; i < (await nav.count()); i++) {
    await nav.nth(i).click();
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
    await expect(page.getByTestId('failure')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
  await goTo(page, 'Gruppo');
  await page.getByLabel('Nome del gruppo').fill('Vento del Nord');
  await page.getByRole('button', { name: 'Fonda il gruppo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByTestId('restart')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Vento del Nord');
});

test('a name already taken is refused, and the focus is still on the button', async ({ page }) => {
  await canBeLate(page);
  await open(page, edited({ leads: true, fallen: true }).file);
  await nextDay(page);
  await goTo(page, 'Gruppo');
  const panel = page.getByTestId('restart');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await page.getByLabel('Nome del gruppo').fill(await panel.locator('li strong').first().innerText());
  await answerLate(page);
  const found = page.getByRole('button', { name: 'Fonda il gruppo' });
  await found.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText("In curva c'è già stato un gruppo con questo nome.")).toBeVisible();
  await page.waitForTimeout(2 * LIBRARY_MS);
  await expect(found).toBeFocused();
});
