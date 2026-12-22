import { expect, type Page } from '@playwright/test';

/** The Continue button, under either of its labels (it changes while a choice is waiting). */
export const CONTINUE = /^(Continua|Continue|Devi decidere|Decide first)$/;
const DECIDE = /^(Devi decidere|Decide first)$/;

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
