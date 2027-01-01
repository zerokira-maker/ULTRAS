import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import clubsFile from '../src/data/world/clubs.json' with { type: 'json' };
import { PLAY, answerPending, onMatchday, pressContinue, actionsIn } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** Longer than the delay after which the navigation library restores a focus it thinks lost (300 ms). */
const FOCUS_SETTLED = 600;

/** One game for the whole file, played to a September day without a match: every test imports its own edit of it. */
let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await browser.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  const date = page.getByTestId('game-date');
  const today = page.getByTestId('matchday-bar');
  for (let i = 0; i < 80; i++) {
    if (/ settembre /.test(await date.innerText())) {
      await page.waitForTimeout(300);
      if ((await today.count()) === 0) break;
    }
    await answerPending(page);
    await pressContinue(page);
  }
  await expect(date).toHaveText(/ settembre /);
  await answerPending(page);
  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  exported = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
});

interface Edit {
  /** Role of the protagonist in the group that leads the curva; null: he stays who he is. */
  role: 'institutional-relations-head' | 'group-leader' | null;
  /** Relation of that group with the club. */
  relation?: number;
  /** The sector is closed for the next home match. */
  closed?: boolean;
}

/** Nothing pending with the club, and six rounds on the books, all lost by us: a campaign can start. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withClub({ role, relation = 0, closed = false }: Edit): {
  save: Buffer;
  mine: string;
  opponent: string;
} {
  const save = JSON.parse(exported);
  const world = save.world;
  const us = world.followedClubId;
  const groups: any[] = world.fanbases[us].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  world.fanbases[us].hegemonGroupId = mine.id;
  const club = world.clubs[us];
  club.sanctions = [
    { id: 'e2e-fine', date: world.date, kind: 'fine', amount: 5000, matches: 0 },
    ...(closed
      ? [{ id: 'e2e-closure', date: world.date, kind: 'sectorClosure', amount: 0, matches: 1 }]
      : []),
  ];
  groups.forEach((g, i) => (club.relationWithGroups[g.id] = g === mine ? relation : 10 * i));

  const tables: any[] = world.football.leagues.flatMap((l: any) => l.tables);
  const table = tables.find((x) => x.clubIds.includes(us));
  const ours: any[] = tables
    .flatMap((x) => x.rounds.flatMap((r: any) => r.matches))
    .filter((m) => m.home === us && m.date > world.date)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const next = ours[0];
  Object.assign(world.clubAffairs, {
    request: null,
    agreements: [],
    nextRequestOn: null,
    restUntil: {},
    nextTalkOn: null,
    campaign: null,
    nextCampaignOn: null,
    nextPicketOn: null,
    closure: closed
      ? { sanctionId: 'e2e-closure', matchId: next.id, left: 1, choice: null, attends: null }
      : null,
  });
  // Played on paper only where the next match is not looked at: the plan needs it still to play.
  if (!closed)
    for (const round of table.rounds.slice(0, 6))
      for (const m of round.matches)
        m.result ??= {
          home: m.home === us ? 0 : 1,
          away: m.away === us ? 0 : 1,
          aet: false,
          pens: null,
          winnerId: null,
        };

  const me = world.members[world.protagonistId];
  if (role) {
    for (const id of mine.roles[role] ?? []) {
      world.members[id].roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = [role];
    me.joinedOn = '2015-01-01';
    me.status.respect = 95;
    mine.memberIds.push(me.id);
    mine.roles[role] = [me.id];
  }
  return {
    save: Buffer.from(JSON.stringify(save)),
    mine: mine.name,
    opponent: clubsFile.clubs.find((c) => c.id === next.away)!.name,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Without a say and with nothing granted yet there are no requests to show: `speaks` false. */
async function openSociety(page: Page, save: Buffer, speaks = true): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({
    name: 'society.json',
    mimeType: 'application/json',
    buffer: save,
  });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Società');
  await expect(page.getByTestId('society-president')).toBeVisible();
  await expect(page.getByTestId('society-requests')).toHaveCount(speaks ? 1 : 0);
}

const newest = (page: Page) => page.getByTestId('society-story').getByRole('listitem').first();
const focused = (button: Locator) => button.evaluate((b) => b === document.activeElement);
const confirm = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();

test('without a say: everything to read, no buttons, one reason each', async ({ page }) => {
  await openSociety(page, withClub({ role: null, closed: true }).save, false);
  for (const id of ['society-president', 'society-coach', 'society-slo'])
    await expect(page.getByTestId(id)).toContainText(/\d+ anni/);
  // What others can do is told once, with the roles it takes.
  const can = page.getByTestId('group-can');
  const closure = page.getByTestId('society-closure');
  await expect(can.getByTestId('can-tickets')).toContainText('Chi può: Capo del gruppo, Vice capo');
  await expect(can.getByTestId('can-campaign')).toContainText('Chi può: Capo del gruppo.');
  await expect(closure).toContainText('Il gruppo non ha ancora deciso');
  for (const section of [can, closure])
    await expect(actionsIn(section)).toHaveCount(0);
  const sanctions = page.getByTestId('society-sanctions');
  await expect(sanctions).toContainText(/Multa di 5\.?000/);
  await expect(sanctions.getByRole('listitem')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/society-read.png' });

  // To the page of the club and back.
  await page.getByRole('main').getByRole('button', { name: 'Scheda club' }).click();
  await expect(page.getByTestId('footballers-table')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Società', exact: true }).click();
  await expect(can).toBeVisible();

  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return main.scrollWidth - main.clientWidth;
  });
  expect(overflow).toBe(0);
});

test('the head of institutional relations asks for something and waits for the answer', async ({ page }) => {
  const { save, mine } = withClub({ role: 'institutional-relations-head', relation: -30 });
  await openSociety(page, save);
  await expect(page.getByTestId('society-relation')).toContainText('Teso (-30)');
  await expect(page.getByTestId('society-relation')).toContainText(mine);
  // The campaign is not up to this role.
  await expect(page.getByTestId('can-campaign')).toBeVisible();

  const row = page.getByTestId('request-storage');
  await expect(row).toContainText(/Probabilità di un sì: (Bassa|Media|Alta)/);
  await row.getByRole('button', { name: 'Chiedi' }).click();
  await expect(page.getByRole('dialog')).toContainText('la curva non ama chi è troppo vicino alla società');
  await confirm(page);
  await expect(row).toContainText(/Risposta entro (il |l')\d/);
  await expect(row.getByRole('button')).toHaveCount(0);
  // The row has lost its button, not the focus.
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(row).toBeFocused();
  const reason = page
    .getByTestId('society-requests')
    .getByText("C'è già una richiesta in attesa di risposta.");
  await expect(reason).toHaveCount(1);
  const tickets = page.getByTestId('request-tickets').getByRole('button', { name: 'Chiedi' });
  await expect(tickets).toHaveAttribute('aria-disabled', 'true');
  await expect(tickets).toHaveAccessibleDescription("C'è già una richiesta in attesa di risposta.");

  // A word with the SLO is another matter, and changes the relation at once.
  const talk = page.getByTestId('society-talk');
  await talk.getByRole('button', { name: "Parla con l'SLO" }).click();
  await confirm(page);
  await expect(talk).toContainText("L'ultimo colloquio è troppo recente");
  await expect(page.getByTestId('society-relation')).not.toContainText('(-30)');
  await expect(newest(page)).toContainText("colloquio con l'SLO");
});

test('the leader contests the coach, pickets and calls it off', async ({ page }) => {
  await openSociety(page, withClub({ role: 'group-leader' }).save);
  const campaign = page.getByTestId('society-campaign');
  await expect(campaign).toContainText('Può pesare su un addio, ma non lo decide mai.');
  await page.getByTestId('campaign-start-coach').getByRole('button', { name: 'Contesta' }).click();
  await expect(page.getByRole('dialog')).toContainText('Può aiutare un esonero, non deciderlo.');
  await confirm(page);
  await expect(campaign).toContainText("contesta l'allenatore");
  const pressure = campaign.getByRole('meter', { name: 'Pressione' });
  await expect(pressure).toHaveAttribute('aria-valuenow', '0');
  await expect(newest(page)).toContainText('apre la contestazione');
  // The start buttons are gone: the focus is on the first thing that can be done now.
  const picket = page.getByTestId('campaign-picket').getByRole('button', { name: 'Presidia' });
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(picket).toBeFocused();

  await picket.click();
  await confirm(page);
  await expect(pressure).not.toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByTestId('campaign-picket')).toContainText("L'ultimo presidio è troppo recente");
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(picket).toBeFocused();
  await page.screenshot({ path: 'test-results/society-campaign.png' });

  await page.getByTestId('campaign-end').getByRole('button', { name: 'Chiudi' }).click();
  await expect(page.getByRole('dialog')).toContainText('senza un prezzo per il gruppo');
  await confirm(page);
  await expect(pressure).toHaveCount(0);
  await expect(campaign).toContainText("L'ultima contestazione è troppo recente");
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(page.getByTestId('campaign-start-coach').getByRole('button')).toBeFocused();
});

test('the leader chooses for the closed sector, and the match plan and the match centre say it is closed', async ({
  page,
}) => {
  const { save, opponent } = withClub({ role: 'group-leader', closed: true });
  await openSociety(page, save);
  const closure = page.getByTestId('society-closure');
  await expect(closure).toContainText(opponent);
  await expect(closure).toContainText('Il gruppo non ha ancora deciso');
  await page.screenshot({ path: 'test-results/society-closure.png' });
  const outside = page.getByTestId('closure-outside').getByRole('button');
  const home = page.getByTestId('closure-home').getByRole('button');
  await outside.click();
  await expect(outside).toHaveText('Scelto');
  await expect(page.getByTestId('closure-choice')).toHaveText('Il gruppo sarà fuori dai cancelli.');
  await home.click();
  await expect(home).toHaveText('Scelto');
  await expect(outside).toHaveText('Scegli');
  await expect(page.getByTestId('closure-choice')).toHaveText('Il gruppo resta a casa.');

  await goTo(page, 'Piano partita');
  await page.getByRole('radio', { name: opponent }).first().click();
  await expect(page.getByRole('main')).toContainText('Settore chiuso: in curva non entra nessuno');
  await page.screenshot({ path: 'test-results/society-plan.png' });
  await page.getByRole('main').getByRole('button', { name: 'Società', exact: true }).click();
  await expect(closure).toBeVisible();

  // On the day, the match centre says why there is nothing to command.
  const today = page.getByTestId('matchday-bar').filter({ hasText: opponent });
  for (let i = 0; i < 25 && (await today.count()) === 0; i++) {
    await answerPending(page);
    if (await onMatchday(page)) {
      await expect(page.getByTestId('matchday-bar')).toBeVisible();
      if ((await today.count()) > 0) break;
    }
    await pressContinue(page);
    await page.waitForTimeout(300);
  }
  await today.getByRole('button', { name: PLAY }).click();
  await expect(page.getByTestId('curva-closed')).toContainText(
    'Settore chiuso: oggi la curva non è allo stadio.',
  );
  await expect(page.getByTestId('curva-panel')).toHaveCount(0);
  await expect(page.getByRole('meter', { name: 'Energia della curva' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/society-match.png' });
});

test('by keyboard only: from the menu to a request, to its reason and to the story', async ({ page }) => {
  await openSociety(page, withClub({ role: 'group-leader', relation: 10 }).save);
  const press = async (key: string, target: Locator, max: number) => {
    for (let i = 0; i < max && !(await focused(target)); i++) await page.keyboard.press(key);
    await expect(target).toBeFocused();
    // Whole, but for the rounding of the scroll.
    await expect(target).toBeInViewport({ ratio: 0.95 });
  };
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('main :focus')).toHaveCount(1);
  await press('ArrowDown', page.getByTestId('request-tickets').getByRole('button'), 2);

  const banners = page.getByTestId('request-banners').getByRole('button');
  await press('ArrowDown', banners, 8);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(banners).toBeFocused();

  // Nothing to mend: the button says why, and does nothing.
  const talk = page.getByTestId('society-talk').getByRole('button');
  await press('ArrowDown', talk, 3);
  await expect(talk).toHaveAccessibleDescription("Con la società non c'è niente da ricucire.");
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);

  const president = page.getByTestId('campaign-start-president').getByRole('button');
  await press('ArrowDown', president, 5);
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('society-campaign')).toContainText('contesta la presidenza');
  // As long as it lasts the club grants nothing: said once, above the requests.
  await expect(page.getByTestId('society-requests').getByText('la società non concede niente')).toHaveCount(
    1,
  );

  await page.waitForTimeout(FOCUS_SETTLED);
  await page.keyboard.press('ArrowRight');
  await expect(
    page.locator('[data-testid="society-story"] :focus, [data-testid="society-sanctions"] :focus'),
  ).toHaveCount(1);
});
