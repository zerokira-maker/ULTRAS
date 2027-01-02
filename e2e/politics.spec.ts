import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { playAFewStops, pressContinue } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

interface Club {
  id: string;
  name: string;
  region: string;
}
const clubs = (JSON.parse(readFileSync('src/data/world/clubs.json', 'utf8')) as { clubs: Club[] }).clubs;
const club = (id: string): Club => clubs.find((c) => c.id === id)!;

/** One game for the whole file. */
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

const plusDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The away sectors of the region of our next trip are shut from today, and he is in a group of ours. */
function withMeasure(): { save: Buffer; opponent: Club } {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const us = world.followedClubId;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[us].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  if (!me.groupId) {
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = ['card-holder'];
    mine.memberIds.push(me.id);
    mine.roles['card-holder'] = [...(mine.roles['card-holder'] ?? []), me.id];
  }
  const matches: any[] = world.football.leagues
    .flatMap((l: any) => l.tables)
    .flatMap((t: any) => t.rounds)
    .flatMap((r: any) => r.matches);
  const trip = matches.filter((m) => m.away === us && m.date > world.date).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const opponent = club(trip.home);
  // A plan made before the measure keeps the old prescriptions until the day goes on: here it is announced today, by hand.
  if (world.matchdayPlans[trip.id]) world.matchdayPlans[trip.id].travel = null;
  const measure = {
    id: 'e2e-measure',
    kind: 'regionTrips',
    region: opponent.region,
    season: world.season,
    decidedOn: plusDays(world.date, -8),
    from: world.date,
    until: plusDays(trip.date, 5),
    cause: { kind: 'clash', date: plusDays(world.date, -10), home: clubs[0]!.id, away: clubs[1]!.id },
  };
  world.politics = { measures: [measure], past: [], facts: [], tension: 0 };
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return { save: Buffer.from(JSON.stringify(save)), opponent };
}

async function open(page: Page, buffer: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('game-date')).toBeVisible();
}

test('the Questura screen says what is forbidden, where, until when, why and which trips of ours', async ({ page }) => {
  const { save, opponent } = withMeasure();
  await open(page, save);
  await goTo(page, 'Questura');
  const card = page.getByTestId('measure-regionTrips');
  await expect(card.getByRole('heading', { name: 'Settori ospiti chiusi' })).toBeVisible();
  await expect(card).toContainText('nessuno può andare in trasferta');
  await expect(card).toContainText(/In vigore (in|nel|nelle) .+ fino al/);
  await expect(card).toContainText(`Per gli scontri di ${clubs[0]!.name}-${clubs[1]!.name}`);
  await expect(card).toContainText('Per noi, trasferte vietate:');
  await expect(card).toContainText(opponent.name);
  await expect(page.getByTestId('justice-measures')).toContainText('Rischio di nuove misure');
  // Nothing left untranslated, nothing wider than the screen.
  await expect(card).not.toContainText(/politics\.|region\.|\{|\$t/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('the Trips screen says the government forbids it', async ({ page }) => {
  const { save, opponent } = withMeasure();
  await open(page, save);
  await goTo(page, 'Trasferte');
  const match = page.getByTestId('trip-match');
  await expect(match).toBeVisible();
  const choices = page.getByRole('radiogroup', { name: 'Partita' }).getByRole('radio', { name: opponent.name });
  if (await choices.count()) await choices.first().click();
  await expect(match).toContainText(opponent.name);
  await expect(page.getByTestId('trip-prescriptions')).toContainText('Misura del governo «Settori ospiti chiusi», fino al');
  await pressContinue(page);
});
