import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerPending, inboxRows, openInbox, pressContinue, actionsIn } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** Longer than the delay after which the navigation library restores a focus it thinks lost (300 ms). */
const FOCUS_SETTLED = 600;

/** One game for the whole file, played to early September: every test imports its own edit of it. */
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
  await goTo(page, 'Curva');
  // Two month ends behind, and a match near enough for a common decision.
  const date = page.getByTestId('game-date');
  const plan = page.getByTestId('curva-common').getByRole('button', { name: /^Piano partita/ });
  for (let i = 0; i < 80; i++) {
    if (/ settembre /.test(await date.innerText())) {
      await page.waitForTimeout(300);
      if ((await plan.count()) > 0) break;
    }
    await answerPending(page);
    await pressContinue(page);
  }
  await expect(plan).toBeVisible();
  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  exported = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
});

interface Edit {
  /** Curva role of the protagonist, leader of the group that leads the curva; null: nobody in particular. */
  role: 'curva-spokesperson' | 'capo-ultras' | null;
  /** Relation of every other group, and of its leader, with the protagonist's. */
  others?: 'friends' | 'enemies';
}

/**
 * Nothing decided yet, everybody on good terms but one pair of other groups, in tension at -15.
 * Friends: utility >= 1 + 0.6 + 0.25 - 0.35, noise 0.2: always yes. Enemies: tension at -39 and
 * leaders at -100, always against. Mediation by a capo with these attributes: 98% at least, and always
 * the same answer with this seed and this day.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withCurva({ role, others = 'friends' }: Edit): { save: Buffer; mine: string; names: string[]; tense: string[] } {
  const save = JSON.parse(exported);
  const world = save.world;
  const base = world.fanbases[world.followedClubId];
  const groups: any[] = base.groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  const rest = groups.filter((g) => g !== mine);
  mine.stats.respect = 90;
  base.hegemonGroupId = mine.id;
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const relate = (a: any, b: any, value: number) => {
    const type = value >= 40 ? 'alliance' : value >= 0 ? 'coexistence' : 'tension';
    base.groupRelations[key(a.id, b.id)] = { value, type };
  };
  rest.forEach((g, i) => rest.slice(i + 1).forEach((h) => relate(g, h, 20)));
  const [first, second] = rest;
  relate(first, second, -15);
  Object.assign(world.curva, { common: null, nextCommonOn: null, nextMediationOn: null, restUntil: {}, mergeOffer: null });

  const me = world.members[world.protagonistId];
  const good = others === 'friends';
  for (const g of rest) {
    relate(mine, g, good ? 100 : -39);
    // Whoever is chosen as mediator needs the leaders on his side in the pair, so only the vote changes.
    for (const id of g.memberIds) world.relations[key(id, me.id)] = { value: good ? 100 : -100 };
  }
  if (role) {
    for (const id of mine.roles['group-leader']) {
      const m = world.members[id];
      m.roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    // Curva roles live on the member only.
    for (const m of Object.values<any>(world.members)) m.roles = m.roles.filter((r: string) => r !== role);
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = [role, 'group-leader'];
    me.joinedOn = '2015-01-01';
    me.status.respect = 95;
    me.attributes.negotiation = 20;
    me.attributes.charisma = 20;
    mine.memberIds.push(me.id);
    mine.roles['group-leader'] = [me.id];
  }
  return {
    save: Buffer.from(JSON.stringify(save)),
    mine: mine.name,
    names: rest.map((g) => g.name),
    tense: [first.name, second.name],
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function openCurva(page: Page, save: Buffer): Promise<Locator> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({
    name: 'curva.json',
    mimeType: 'application/json',
    buffer: save,
  });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Curva');
  await expect(page.getByTestId('curva-table')).toBeVisible();
  return page.getByTestId('curva-common');
}

const planButton = (section: Locator) => section.getByRole('button', { name: /^Piano partita/ });
const newest = (page: Page) => page.getByTestId('curva-story').getByRole('listitem').first();

test('without a voice: what the curva can decide, no buttons and one reason', async ({ page }) => {
  const section = await openCurva(page, withCurva({ role: null }).save);
  await expect(section.getByText('Qui decidono il capo ultras')).toHaveCount(1);
  await expect(section.getByTestId('common-support')).toContainText('Un solo lanciacori');
  await expect(section.getByTestId('common-protest')).toBeVisible();
  // The only button leads to the match plan.
  await expect(actionsIn(section)).toHaveCount(1);
  await expect(planButton(section)).toBeVisible();
  await expect(page.getByRole('main').getByText(/Non fai parte di nessun gruppo|Il tuo ruolo non basta/)).toHaveCount(0);
  await expect(page.getByTestId('curva-relations')).toContainText('Tensione (-15)');
  await expect(page.getByRole('button', { name: /^Fai da mediatore/ })).toHaveCount(0);
});

test('the spokesperson proposes, the leaders vote and the plan says so', async ({ page }) => {
  const { save, mine, names } = withCurva({ role: 'curva-spokesperson' });
  const section = await openCurva(page, save);
  await expect(section).toContainText('Da portavoce di curva fai la proposta');
  const option = section.getByTestId('common-support');
  await expect(option).toContainText('In gran parte favorevoli');
  await expect(option).not.toContainText('Contrari');
  await option.getByRole('button', { name: 'Proponi' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Proposta: tifo coordinato. I capi dei gruppi votano subito.');
  await dialog.getByRole('button', { name: 'Conferma' }).click();

  const decision = section.getByTestId('common-decision');
  await expect(decision).toContainText(`Deciso, su proposta del gruppo ${mine}: tifo coordinato.`);
  for (const name of [mine, ...names]) await expect(decision).toContainText(name);
  await expect(option).toHaveCount(0);
  await expect(newest(page)).toContainText(`su proposta del gruppo ${mine}: tifo coordinato.`);
  // The button is gone: the focus is on what is left, not lost.
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(planButton(section)).toBeFocused();
  await page.screenshot({ path: 'test-results/curva-decided.png' });

  await page.keyboard.press('Enter');
  const line = page.getByTestId('plan-common');
  await expect(line).toContainText('tifo coordinato');
  for (const name of [mine, ...names]) await expect(line).toContainText(name);

  await openInbox(page);
  await expect(inboxRows(page).filter({ hasText: 'Importante' }).first()).toBeVisible();
});

test('the capo ultras decides alone, and by keyboard finds out what is missing', async ({ page }) => {
  const { save, names } = withCurva({ role: 'capo-ultras', others: 'enemies' });
  const section = await openCurva(page, save);
  await expect(section).toContainText('Da capo ultras decidi per tutta la curva');
  const button = (kind: string) => section.getByTestId(`common-${kind}`).getByRole('button', { name: 'Decidi' });
  await expect(section.getByTestId('common-support')).toContainText('In gran parte contrari');

  // From the menu into the table, then down to the last option, which needs a protest in the plan.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('curva-table').locator('button:focus')).toHaveCount(1);
  const protest = button('protest');
  for (let i = 0; i < 12 && !(await protest.evaluate((b) => b === document.activeElement)); i++)
    await page.keyboard.press('ArrowDown');
  await expect(protest).toBeFocused();
  await expect(protest).toBeInViewport({ ratio: 1 });
  await expect(protest).toHaveAttribute('aria-disabled', 'true');
  await expect(protest).toHaveAccessibleDescription('Prima serve una contestazione nel piano partita.');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  for (let i = 0; i < 3 && !(await button('support').evaluate((b) => b === document.activeElement)); i++)
    await page.keyboard.press('ArrowUp');
  await expect(button('support')).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Vale subito per tutta la curva, senza voto.');
  for (const name of names) await expect(dialog).toContainText(name);
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(button('support')).toBeFocused();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(section.getByTestId('common-decision')).toContainText('tifo coordinato');
  for (const name of names) await expect(section.getByTestId('common-decision')).toContainText(name);
});

test('the capo ultras mediates between two groups in tension', async ({ page }) => {
  const { save, tense } = withCurva({ role: 'capo-ultras' });
  await openCurva(page, save);
  const row = page.getByTestId(/^mediate-/);
  await expect(row).toHaveCount(1);
  for (const name of tense) await expect(row).toContainText(name);
  await expect(row).toContainText('Tensione (-15)');
  await expect(row).toContainText(/Probabilità di un accordo: Buona/);
  await row.getByRole('button', { name: 'Fai da mediatore' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Metti allo stesso tavolo');
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('curva-relations')).toContainText('Convivenza (5)');
  // One of the two is called «Gruppo ...»: the word is said once (src/i18n/index.ts).
  await expect(newest(page)).toContainText('Riavvicinamento tra il');
  await expect(newest(page)).not.toContainText('gruppo Gruppo');
  for (const name of tense) await expect(newest(page)).toContainText(name);
  // The pair is still the one with the focus, now with nothing to press.
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(page.locator('[data-testid="curva-relations"] :focus')).toContainText(tense[0]!);
});

test('after two month ends every group has its trend, and nothing overflows', async ({ page }) => {
  await openCurva(page, withCurva({ role: null }).save);
  const rows = page.getByTestId('curva-table').locator('tbody tr');
  const count = await rows.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i++) {
    const trend = rows.nth(i).locator('td').nth(4);
    await expect(trend).toContainText(/Rispetto [+-]?\d+, membri [+-]?\d+ \(ultimi mesi: \d+\)/);
    // The protagonist's group has no phase: its story is what happens to it.
    const own = (await rows.nth(i).getByText('il tuo').count()) > 0;
    await expect(trend.getByText(/In crescita|Stabile|In calo/)).toHaveCount(own ? 0 : 1);
  }
  const overflow = await page.evaluate(() =>
    [document.querySelector('main')!, document.querySelector('[data-testid="curva-table"]')!.parentElement!].map(
      (e) => e.scrollWidth - e.clientWidth,
    ),
  );
  expect(overflow).toEqual([0, 0]);
});
