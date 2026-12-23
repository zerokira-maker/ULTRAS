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
