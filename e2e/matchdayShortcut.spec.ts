import { expect, test, type Page } from '@playwright/test';
import { CONTINUE, continueToMatchday, onMatchday } from './helpers';

/** New game, then Continue from Home until a match is played today (bounded). */
async function newGameOnMatchday(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toBeVisible();

  await continueToMatchday(page);
}

function goTo(page: Page, screen: string): Promise<void> {
  return page.getByRole('navigation').getByRole('button', { name: screen, exact: true }).click();
}

test('on match day Play and Simulate can be reached from any screen', async ({ page }) => {
  await newGameOnMatchday(page);
  const bar = page.getByTestId('matchday-bar');

  // A screen that has nothing to do with matches still says so, and offers both.
  await goTo(page, 'Gruppo');
  await expect(bar).toContainText('Oggi si gioca');
  await expect(bar.getByRole('button', { name: 'Gioca' })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Simula' })).toBeVisible();

  // The calendar offers them on today's row.
  await goTo(page, 'Calendario');
  const table = page.getByTestId('fixtures-table');
  await expect(table.getByRole('button', { name: 'Gioca' })).toHaveCount(1);
  await expect(table.getByRole('button', { name: 'Simula' })).toHaveCount(1);

  // Simulating from the bar leads to the match; once played there is nothing left to offer.
  await goTo(page, 'Gruppo');
  await bar.getByRole('button', { name: 'Simula' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await goTo(page, 'Calendario');
  await expect(table).toBeVisible();
  await expect(table.getByRole('button', { name: 'Gioca' })).toHaveCount(0);
  await expect(bar).toHaveCount(0);
});

test('Continue is off until the match is over: only Play or Simulate lead on', async ({ page }) => {
  await newGameOnMatchday(page);
  const button = page.getByRole('button', { name: CONTINUE });
  const date = page.getByTestId('game-date');
  const today = await date.innerText();
  const stillToday = async () => {
    await expect(button).toBeDisabled();
    await button.click({ force: true });
    await page.keyboard.press('Enter');
    await page.keyboard.press('c');
    await page.waitForTimeout(300);
    await expect(date).toHaveText(today);
    expect(await onMatchday(page)).toBe(true);
  };
  await stillToday();
  await expect(page.getByTestId('scoreboard')).toHaveCount(0);

  // Left half way it is still to be finished.
  const bar = page.getByTestId('matchday-bar');
  await bar.getByRole('button', { name: 'Gioca' }).click();
  await expect(page.getByTestId('scoreboard')).toBeVisible();
  await goTo(page, 'Gruppo');
  await stillToday();
  await page.screenshot({ path: 'test-results/continue-off.png' });

  await bar.getByRole('button', { name: 'Torna alla partita' }).click();
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await expect(button).toBeEnabled();
});

test('the next match starts at the speed chosen in the last one, not at that of "Simula il resto"', async ({ page }) => {
  await newGameOnMatchday(page);
  const play = page.getByTestId('matchday-bar').getByRole('button', { name: 'Gioca' });
  await play.click();
  await expect(page.getByRole('radio', { name: '1×' })).toBeChecked();
  await page.getByRole('radio', { name: 'Occasioni' }).click();
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await goTo(page, 'Home');
  await continueToMatchday(page);
  await play.click();
  await expect(page.getByRole('radio', { name: 'Occasioni' })).toBeChecked();
});

test('a match left half way is offered again, and only that', async ({ page }) => {
  await newGameOnMatchday(page);
  const bar = page.getByTestId('matchday-bar');

  await goTo(page, 'Gruppo');
  await bar.getByRole('button', { name: 'Gioca' }).click();
  await expect(page.getByTestId('scoreboard')).toBeVisible();
  // The match screen needs no reminder.
  await expect(bar).toHaveCount(0);

  await goTo(page, 'Gruppo');
  await expect(bar).toContainText('La partita è in corso');
  await expect(bar.getByRole('button', { name: 'Simula' })).toHaveCount(0);
  await bar.getByRole('button', { name: 'Torna alla partita' }).click();
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await goTo(page, 'Gruppo');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(bar).toHaveCount(0);
});
