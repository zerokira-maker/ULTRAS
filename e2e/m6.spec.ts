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

/** Presses Continue until `done(dateText)` is true (bounded). Returns the final date text. */
async function continueWhile(page: Page, done: (date: string) => boolean, max: number): Promise<string> {
  const date = page.getByTestId('game-date');
  const button = page.getByRole('button', { name: CONTINUE });
  let current = (await date.innerText()).trim();
  for (let i = 0; i < max && !done(current); i++) {
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
    current = (await date.innerText()).trim();
  }
  expect(done(current), `date stopped at "${current}"`).toBe(true);
  return current;
}

const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true });

test('one month and one season advance without errors', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newGame(page, '31337');
  await expect(page.getByTestId('game-date')).toHaveText('mercoledì 1 luglio 2026');

  // One month: the date reaches August.
  await continueWhile(page, (d) => /agosto 2026$/.test(d), 80);
  // A whole season: the date reaches July of the next year.
  await continueWhile(page, (d) => /luglio 2027$/.test(d), 1200);
  await expect(page.getByTestId('game-date')).toHaveText(/luglio 2027$/);
  await nav(page, 'Classifiche').click();
  await expect(page.getByTestId('standings-table').locator('tbody tr')).toHaveCount(20);
  expect(errors).toEqual([]);
});

test('away trip: the screen shows the next trip and it goes through to departure', async ({ page }) => {
  await newGame(page, '12345');
  await nav(page, 'Trasferte').click();
  await expect(page.getByRole('heading', { name: 'Trasferte', level: 1 })).toBeVisible();
  // A new protagonist (level 0) cannot organize the trip, but reads the plan and the questura prescriptions.
  await expect(page.getByText(/^Il gruppo organizza la trasferta nei giorni precedenti/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Offriti di occupartene' })).toHaveCount(0);
  await expect(page.getByTestId('trip-match')).toBeVisible();
  await expect(page.getByTestId('trip-prescriptions')).toBeVisible();

  // The group organizes it by itself and leaves: the status goes past "not yet organized".
  const status = page.getByTestId('trip-status');
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 150; i++) {
    const text = (await status.innerText()).trim();
    if (['Organizzata', 'In viaggio', 'Conclusa', 'Vietata dalla questura'].includes(text)) break;
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
  }
  await expect(status).toHaveText(/^(Organizzata|In viaggio|Conclusa|Vietata dalla questura)$/);
  await expect(page.getByTestId('trip-plan')).toBeVisible();
});

test('language switch shows English texts on other screens', async ({ page }) => {
  await newGame(page, '7');
  await nav(page, 'Impostazioni').click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();

  await nav(page, 'Standings').click();
  await expect(page.getByRole('heading', { name: 'Standings' })).toBeVisible();
  await nav(page, 'Away trips').click();
  await expect(page.getByRole('heading', { name: 'Away trips', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();

  // Back to Italian.
  await nav(page, 'Settings').click();
  await page.getByRole('radio', { name: 'Italiano' }).click();
  await expect(page.getByRole('heading', { name: 'Impostazioni', level: 1 })).toBeVisible();
});

test('save after a month, reload, load: the date and the state are restored', async ({ page }) => {
  await newGame(page, '2025');
  const saved = await continueWhile(page, (d) => /agosto 2026$/.test(d), 80);

  await nav(page, 'Salvataggi').click();
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await expect(page.getByRole('status')).toHaveText('Salvataggio completato.');

  await page.reload();
  await page.getByRole('button', { name: 'Carica partita' }).click();
  const slot = page.getByTestId('save-slot').filter({ hasNotText: 'Automatico' });
  await expect(slot).toHaveCount(1);
  await slot.getByRole('button', { name: 'Carica' }).click();
  await expect(page.getByTestId('game-date')).toHaveText(saved);

  // The loaded game keeps running.
  await answerPending(page);
  await page.getByRole('button', { name: CONTINUE }).click();
  await expect(page.getByTestId('game-date')).not.toHaveText(saved);
});
