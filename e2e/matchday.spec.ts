import { expect, test, type Page } from '@playwright/test';
import { answerPending, CONTINUE } from './helpers';

/** New game with the first club and default character, fixed seed. */
async function newGame(page: Page, seed: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill(seed);
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toBeVisible();
}

/** Presses Continue (staying on Home) until a "Gioca" button is shown for a match played today (bounded). */
async function continueToMatchday(page: Page): Promise<void> {
  const play = page.getByTestId('match-plans').getByRole('button', { name: 'Gioca' });
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 120 && (await play.count()) === 0; i++) {
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
  }
  await expect(play.first()).toBeVisible();
}

test('plan screen and curva panel are read-only at level 0; the match plays to full time', async ({ page }) => {
  await newGame(page, '12345');

  // The plan opens within three weeks of the match: continue until it is editable.
  const button = page.getByRole('button', { name: CONTINUE });
  const nav = page.getByRole('navigation').getByRole('button', { name: 'Piano partita', exact: true });
  for (let i = 0; i < 60; i++) {
    await nav.click();
    await expect(page.getByRole('heading', { name: 'Piano partita', level: 1 })).toBeVisible();
    if ((await page.getByText('Troppo presto').count()) === 0) break;
    await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
  }
  await expect(page.getByTestId('plan-it')).toContainText('Indice di tifo atteso');
  // A new protagonist (level 0) can read the plan but not edit it: every part says who sees to it.
  for (const part of ['setlist', 'banners', 'choreography', 'arrival'])
    await expect(page.getByTestId(`access-${part}`)).toContainText('Se ne occupa');
  // No lists he cannot choose from.
  await expect(page.getByRole('button', { name: /^Non siamo mai soli/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Aggiungi striscione' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'In anticipo' })).toHaveCount(0);

  // Home -> matchday -> Gioca
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  await continueToMatchday(page);
  await page.getByTestId('match-plans').getByRole('button', { name: 'Gioca' }).first().click();
  await expect(page.getByTestId('scoreboard')).toBeVisible();

  // The curva panel is there, but a level 0 protagonist does not lead the curva.
  const panel = page.getByTestId('curva-panel');
  await expect(panel).toBeVisible();
  // His own voice if he is there, nothing from home; no orders and nothing to propose.
  await expect(panel).toContainText(/Canta a squarciagola|Non sei allo stadio/);
  await expect(panel.getByRole('button', { name: /Lancia coro/ })).toHaveCount(0);
  await expect(page.getByTestId('chronicle')).toContainText(/./, { timeout: 15_000 });

  // Simulate the rest: the match ends (full time on the scoreboard, the curva panel goes away).
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await expect(panel).toBeHidden();
});
