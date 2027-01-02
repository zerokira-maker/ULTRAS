import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';

/** The Continue button, under either of its labels (it changes while a choice is waiting). */
export const CONTINUE = /^(Continua|Continue|Devi decidere|Decide first|Vai al finale|Go to the finale)$/;
const DECIDE = /^(Devi decidere|Decide first)$/;

/** Today's match, minute by minute: from the stadium, or on television for who is not there. */
export const PLAY = /^(Gioca|Guarda in TV)$/;

/** Rows of the inbox list, newest first. */
export const inboxRows = (page: Page) => page.locator('[aria-labelledby="inbox-title"] li button');

export const openInbox = (page: Page) =>
  page.getByRole('navigation').getByRole('button', { name: /^Inbox/ }).click();

/** The engine has answered: Continue is free again, or off because the match is today. */
export const settled = (page: Page) =>
  expect(page.getByRole('button', { name: CONTINUE })).toHaveAttribute('aria-busy', 'false');

/** Today's match is still to be played: Continue is off. */
export const onMatchday = async (page: Page): Promise<boolean> =>
  (await page.getByTestId('continue-note').getAttribute('data-state')) === 'match';

/** Continue is off on the day of a match: simulates it, answers what comes of it, and goes back to the same screen. */
export async function simulateToday(page: Page): Promise<void> {
  if (!(await onMatchday(page))) return;
  const nav = page.getByRole('navigation');
  const screen = nav.locator('[aria-current="page"]');
  const index = await nav.getByRole('button').evaluateAll((all) => all.findIndex((el) => el.getAttribute('aria-current') === 'page'));
  await expect(screen).toHaveCount(1);
  await page.getByTestId('matchday-bar').getByRole('button', { name: 'Simula' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await nav.getByRole('button').nth(index).click();
  await answerPending(page);
}

/** Presses Continue from Home until today's match can be played (bounded). */
export async function continueToMatchday(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 120; i++) {
    await answerPending(page);
    if (await onMatchday(page)) break;
    await button.click();
    await settled(page);
  }
  await expect(page.getByTestId('match-plans').getByRole('button', { name: PLAY }).first()).toBeVisible();
}

/** Presses Continue and waits for the game to move on. A match still to be played today is simulated first. */
export async function pressContinue(page: Page): Promise<void> {
  const date = page.getByTestId('game-date');
  const button = page.getByRole('button', { name: CONTINUE });
  await simulateToday(page);
  const before = (await date.innerText()).trim();
  await button.click();
  await expect(date).not.toHaveText(before);
  await settled(page);
}

/** New game, then a few Continues so that several unread messages pile up. */
export async function playAFewStops(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  for (let i = 0; i < 6; i++) {
    await answerPending(page);
    await pressContinue(page);
  }
  await answerPending(page);
}

/**
 * Answers every choice Continue is waiting for, in the inbox: first available
 * option of a decision or task, offers declined. Goes back to the screen it came from.
 */
export async function answerPending(page: Page): Promise<void> {
  const decide = page.getByRole('button', { name: DECIDE });
  if ((await decide.count()) === 0) return;
  const nav = page.getByRole('navigation');
  const screen = (await nav.locator('[aria-current="page"]').innerText()).trim();
  for (let i = 0; i < 10 && (await decide.count()) > 0; i++) {
    await decide.click();
    const notice = page.getByTestId('decision-required');
    await expect(notice).toBeVisible();
    // The choices are the rows of the list: the words with a box and the names above it are buttons too.
    const option = page
      .locator('[data-testid="decision-choices"] li, [data-testid="task-panel"] li')
      .getByRole('button', { disabled: false })
      .first();
    const refuse = page.locator('[data-testid="role-proposal"], [data-testid="split-offer"]').getByRole('button').last();
    await option.or(refuse).first().click();
    await expect(notice).toBeHidden();
  }
  await expect(decide).toHaveCount(0);
  if (!screen.startsWith('Inbox')) await nav.getByRole('button', { name: screen, exact: true }).click();
}

/** The protagonist is the main chant leader: the first role with the whole curva panel in its hands. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function asChantLeader(save: any): void {
  const world = save.world;
  const me = world.members[world.protagonistId];
  const group = Object.values<any>(world.groups).find(
    (g) => g.clubId === world.followedClubId && g.memberIds.length > 5,
  );
  me.groupId = group.id;
  me.career.affiliatedGroupId = group.id;
  me.career.seasonTicketSeason = world.season;
  me.roles = ['chief-chant-leader'];
  me.joinedOn = '2020-01-01';
  me.status.respect = 60;
  group.memberIds.push(me.id);
  for (const id of group.roles['chief-chant-leader'] ?? []) world.members[id].roles = ['active-member'];
  group.roles['chief-chant-leader'] = [me.id];
}

/** A match being played, with the curva panel in the protagonist's hands. */
export async function playAsChantLeader(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: /^Salvataggi/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  asChantLeader(save);
  await page.getByTestId('import-file').setInputFiles({
    name: 'chant-leader.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();

  const play = page.getByTestId('match-plans').getByRole('button', { name: PLAY });
  await continueToMatchday(page);
  await play.first().click();
  await expect(page.getByTestId('curva-panel')).toContainText('Lancia coro');
}

/** A new game played for a few stops, as the text of its save: every test starts from its own edit of it. */
export async function exportGame(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  await playAFewStops(page);
  await page.getByRole('navigation').getByRole('button', { name: /^Salvataggi/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const text = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
  return text;
}

/** The protagonist in the strongest group with this role, no goals yet: they are proposed at the next Continue. */
export function asRole(exported: string, roleId: string, change: (world: any, me: any, group: any) => void = () => undefined): Buffer {
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  me.groupId = mine.id;
  me.career.affiliatedGroupId = mine.id;
  me.joinedOn = '2020-01-01';
  me.status.respect = 60;
  me.roles = [roleId];
  mine.memberIds.push(me.id);
  if (roleId === 'group-leader') for (const id of mine.roles[roleId]) world.members[id].roles = ['board-member'];
  mine.roles[roleId] = roleId === 'board-member' ? [...(mine.roles[roleId] ?? []), me.id] : [me.id];
  world.goals = { offered: [], active: [], first: null, history: [], group: null, groupHistory: [] };
  change(world, me, mine);
  return Buffer.from(JSON.stringify(save));
}

/** Loads a save from the start screen and goes on to the next stop. */
export async function openSave(page: Page, buffer: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await answerPending(page);
  await pressContinue(page);
  await answerPending(page);
}

/** Moves the focus there with the arrows alone, as with a controller. */
/** The buttons that do something: the words with a box are buttons too, and they are everywhere. */
export const actionsIn = (scope: Locator): Locator => scope.locator('button:not([data-word])');

export async function moveTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await target.evaluate((el) => el === document.activeElement)); i++) {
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

/** Long enough for the browser to take the focus off a button disabled while its command runs. */
export const LATE_MS = 300;
/** The navigation library moves a lost focus by itself after 300 ms. */
export const LIBRARY_MS = 600;

/** To call before the page opens: from answerLate() on, the worker hears everything late. */
export async function canBeLate(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage as (this: Worker, ...args: unknown[]) => void;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      const { lateMs } = window as unknown as { lateMs?: number };
      if (lateMs) window.setTimeout(() => post.apply(this, args), lateMs);
      else post.apply(this, args);
    };
  });
}

export const answerLate = (page: Page, ms = LATE_MS): Promise<unknown> =>
  page.evaluate((lateMs) => Object.assign(window, { lateMs }), ms);
