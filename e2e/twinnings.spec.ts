import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerPending, inboxRows, openInbox, pressContinue } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** Longer than the delay after which the navigation library restores a focus it thinks lost (300 ms). */
const FOCUS_SETTLED = 600;

/** One new game for the whole file: every test imports its own edit of it. */
let exported = '';

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  exported = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
});

/**
 * The protagonist with `role` in the group that leads the curva, and one tie of ours of `value`:
 * nobody else is friend or enemy of either, ideas do not matter, the group is well known and
 * everybody trusts him. So the board says yes whatever the lots (utility >= 0.65 + 0.5 - 0.35,
 * noise 0.15), and the other fanbase accepts at 99%: always the same answer with this seed.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withTie(role: string, value: number, type: 'friendly' | 'twinned'): Buffer {
  const save = JSON.parse(exported);
  const world = save.world;
  const mine = world.followedClubId;
  const other = Object.keys(world.clubs).find((id) => id !== mine)!;
  const pair = (x: string, y: string, v: number, t: string) => {
    const [a, b] = x < y ? [x, y] : [y, x];
    world.rivalries[`${a}|${b}`] = { a, b, value: v, base: v, type: t, history: [] };
  };
  for (const id of Object.keys(world.clubs)) {
    if (id === mine || id === other) continue;
    pair(mine, id, 0, 'neutral');
    pair(other, id, 0, 'neutral');
  }
  pair(mine, other, value, type);

  const me = world.members[world.protagonistId];
  const group = Object.values<any>(world.groups)
    .filter((g) => g.clubId === mine)
    .sort((a, b) => b.stats.respect - a.stats.respect)[0];
  group.stats.reputation = 100;
  group.ideology.intensity = 0;
  for (const id of group.memberIds) {
    world.members[id].ideology.intensity = 0;
    world.relations[id < me.id ? `${id}|${me.id}` : `${me.id}|${id}`] = { value: 100 };
  }
  // The seat is taken from whoever has it: he stays as a card-holder.
  if (role !== 'card-holder')
    for (const id of group.roles[role] ?? []) {
      const m = world.members[id];
      m.roles = m.roles.filter((r: string) => r !== role);
      if (m.roles.length > 0) continue;
      m.roles = ['card-holder'];
      group.roles['card-holder'].push(id);
    }
  me.groupId = group.id;
  me.career.affiliatedGroupId = group.id;
  me.roles = [role];
  me.joinedOn = '2015-01-01';
  me.status.respect = 90;
  me.ideology.intensity = 0;
  me.attributes.negotiation = 20;
  me.attributes.contacts = 20;
  group.memberIds.push(me.id);
  group.roles[role] = role === 'card-holder' ? [...group.roles[role], me.id] : [me.id];
  return Buffer.from(JSON.stringify(save));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Imports the save from the start menu and opens our only tie. */
async function openTie(page: Page, save: Buffer): Promise<{ section: Locator; row: Locator; club: string }> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({
    name: 'twinnings.json',
    mimeType: 'application/json',
    buffer: save,
  });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Tifoserie');
  const row = page.getByTestId('fanbases-table').locator('tbody tr');
  await expect(row).toHaveCount(1);
  const club = (await row.getByRole('button').innerText()).trim();
  return { section: page.getByTestId('fanbase-tie'), row, club };
}

const twin = (section: Locator) => section.getByRole('button', { name: 'Proponi il gemellaggio' });
const breakFriendly = (section: Locator) => section.getByRole('button', { name: "Rompi l'amicizia" });
const breakTwinned = (section: Locator) => section.getByRole('button', { name: 'Rompi il gemellaggio' });

const typeOf = (row: Locator) => row.locator('td:nth-child(2)');

async function expectBlocked(button: Locator, blocked: boolean): Promise<void> {
  await expect(button).toHaveAttribute('aria-disabled', String(blocked));
}

/** The whole card in one picture, also the part below the screen. */
const shoot = (page: Page, name: string) =>
  page.getByTestId('fanbase-card').screenshot({ path: `test-results/twinnings-${name}.png` });

test('the head of external relations proposes and the board votes', async ({ page }) => {
  const { section, club } = await openTie(page, withTie('external-relations-head', 65, 'friendly'));
  const moods = section.getByTestId('tie-twin').locator('dl');
  await expect(moods).toContainText(/Direttivo\s*In gran parte favorevole/);
  await expect(moods).toContainText(/La loro risposta\s*Probabile un sì/);
  await expectBlocked(twin(section), false);

  await twin(section).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Il direttivo vota subito sul gemellaggio');
  await expect(dialog).toContainText(club);
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(section.getByTestId('tie-pending')).toContainText('Proposta inviata');

  await openInbox(page);
  const outcome = inboxRows(page).filter({ hasText: 'Gemellaggio, il direttivo dice sì' });
  await expect(outcome).toContainText('Importante');
  await outcome.click();
  await expect(page.getByTestId('message-body')).toContainText(club);
});

test('the leader proposes alone, and the answer comes some days later', async ({ page }) => {
  test.setTimeout(120_000);
  const { section, row, club } = await openTie(page, withTie('group-leader', 65, 'friendly'));
  await expectBlocked(twin(section), false);
  await expectBlocked(breakFriendly(section), false);
  await shoot(page, 'before');
  await page.screenshot({ path: 'test-results/twinnings-before-screen.png' });

  await twin(section).click();
  await expect(page.getByRole('dialog')).toContainText('parte senza voto');
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  const pending = section.getByTestId('tie-pending');
  await expect(pending).toContainText(/Risposta attesa per: \d+ luglio 2026/);
  await expectBlocked(twin(section), true);
  await expectBlocked(breakFriendly(section), true);
  await expect(section.getByText("C'è già una proposta in corso")).toHaveCount(1);
  // Blocked now, but the focus is still where it was.
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(twin(section)).toBeFocused();
  await shoot(page, 'after');
  await page.screenshot({ path: 'test-results/twinnings-after-screen.png' });

  const day = Number(/(\d+) luglio/.exec(await pending.innerText())![1]);
  for (let i = 0; i < 15 && (await pending.count()) > 0; i++) {
    await answerPending(page);
    await pressContinue(page);
    // The section follows the date with a query of its own.
    await page.waitForTimeout(200);
  }
  await expect(pending).toHaveCount(0);
  await expect(page.getByTestId('game-date')).toContainText(` ${day} luglio 2026`);
  await expect(typeOf(row)).toHaveText('Gemellaggio');
  await expect(page.getByTestId('fanbase-history').getByRole('listitem').first()).toContainText(
    /Gemellaggio stretto.*Amicizia → Gemellaggio/s,
  );
  await expect(twin(section)).toHaveCount(0);
  await expectBlocked(breakTwinned(section), true);

  await openInbox(page);
  const answer = inboxRows(page).filter({ hasText: 'Gemellaggio con la curva' });
  await expect(answer).toContainText('Importante');

  await answerPending(page);
  await pressContinue(page);
  await goTo(page, 'Notizie');
  const news = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ hasText: club })
    .filter({ hasText: /gemellaggio|patto/i });
  await expect(news).toHaveCount(1);
  await expect(news).toContainText(` ${day + 1} luglio 2026`);
});

test('the leader breaks a twinning', async ({ page }) => {
  const { section, row } = await openTie(page, withTie('group-leader', 80, 'twinned'));
  await expect(typeOf(row)).toHaveText('Gemellaggio');
  await expect(twin(section)).toHaveCount(0);
  await breakTwinned(section).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText("finisce subito e resta un'amicizia");
  // A break never looks like the main action.
  const confirm = dialog.getByRole('button', { name: 'Conferma' });
  await expect(confirm).toHaveClass(/danger/);
  await confirm.click();
  await expect(typeOf(row)).toHaveText('Amicizia');
  await expect(page.getByTestId('fanbase-history').getByRole('listitem').first()).toContainText(
    'Gemellaggio → Amicizia',
  );
  await expectBlocked(breakFriendly(section), true);
  await expectBlocked(twin(section), true);
});

test('an ordinary member reads how things stand, and nothing more', async ({ page }) => {
  const { section } = await openTie(page, withTie('card-holder', 65, 'friendly'));
  const reason = section.getByText('Decide il capo del gruppo');
  await expect(reason).toHaveCount(1);
  const reasonId = await reason.getAttribute('id');
  for (const button of [twin(section), breakFriendly(section)]) {
    await expectBlocked(button, true);
    await expect(button).toHaveAttribute('aria-describedby', reasonId!);
    // Playwright waits for an aria-disabled button to be enabled: a user does not.
    await button.click({ force: true });
    await button.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(section.getByTestId('tie-pending')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await shoot(page, 'member');
});

test('keyboard only: reach the action, open it, cancel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { section, row } = await openTie(page, withTie('group-leader', 65, 'friendly'));
  await row.getByRole('button').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 4 && !(await twin(section).evaluate((b) => b === document.activeElement)); i++)
    await page.keyboard.press('ArrowDown');
  await expect(twin(section)).toBeFocused();
  await expect(twin(section)).toBeInViewport({ ratio: 1 });

  const dialog = page.getByRole('dialog');
  for (const close of ['Enter', 'Escape']) {
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
    await page.keyboard.press(close);
    await expect(dialog).toHaveCount(0);
    await page.waitForTimeout(FOCUS_SETTLED);
    await expect(twin(section)).toBeFocused();
  }
  await page.keyboard.press('ArrowDown');
  await expect(breakFriendly(section)).toBeFocused();
  await expect(breakFriendly(section)).toBeInViewport({ ratio: 1 });

  const overflow = await page.evaluate(() =>
    [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth),
  );
  expect(overflow).toEqual([0, 0]);
});
