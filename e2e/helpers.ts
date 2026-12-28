import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';

/** The Continue button, under either of its labels (it changes while a choice is waiting). */
export const CONTINUE = /^(Continua|Continue|Devi decidere|Decide first)$/;
const DECIDE = /^(Devi decidere|Decide first)$/;

/** Rows of the inbox list, newest first. */
export const inboxRows = (page: Page) => page.locator('[aria-labelledby="inbox-title"] li button');

export const openInbox = (page: Page) =>
  page.getByRole('navigation').getByRole('button', { name: /^Inbox/ }).click();

/** Presses Continue and waits for the game to move on. */
export async function pressContinue(page: Page): Promise<void> {
  const date = page.getByTestId('game-date');
  const button = page.getByRole('button', { name: CONTINUE });
  const before = (await date.innerText()).trim();
  await button.click();
  await expect(date).not.toHaveText(before);
  await expect(button).toBeEnabled();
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
    const option = page
      .locator('[data-testid="decision-choices"], [data-testid="task-panel"]')
      .getByRole('button', { disabled: false })
      .first();
    const refuse = page.locator('[data-testid="role-proposal"], [data-testid="split-offer"]').getByRole('button').last();
    await option.or(refuse).first().click();
    await expect(notice).toBeHidden();
  }
  await expect(decide).toHaveCount(0);
  if (!screen.startsWith('Inbox')) await nav.getByRole('button', { name: screen, exact: true }).click();
}

/** The protagonist leads the chants of the sector: level 2, enough to use the curva panel. */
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
  me.roles = ['sector-chant-leader'];
  me.joinedOn = '2020-01-01';
  me.status.respect = 60;
  group.memberIds.push(me.id);
  group.roles['sector-chant-leader'] = [me.id];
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

  const play = page.getByTestId('match-plans').getByRole('button', { name: 'Gioca' });
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 120 && (await play.count()) === 0; i++) {
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
  }
  await play.first().click();
  await expect(page.getByTestId('curva-panel')).toContainText('Lancia coro');
}
