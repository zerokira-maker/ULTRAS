import { expect, test, type Page } from '@playwright/test';
import { answerPending, CONTINUE, pressContinue, settled, simulateToday } from './helpers';

/** Steps through the new game form: club (first one) -> character (defaults) -> orientation -> start. */
async function finishCreation(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
}

const FIRST_REPORT_DATE = 'sabato 1 agosto 2026';

/**
 * Presses Continue until the game date shows `target` (bounded). Events and tasks
 * may stop Continue before the first monthly report: tests must not rely on the
 * first stop date. `press` is how Continue is triggered (button or shortcut).
 */
async function continueUntilDate(page: Page, target: string, press?: () => Promise<void>): Promise<void> {
  const date = page.getByTestId('game-date');
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 40 && (await date.innerText()).trim() !== target; i++) {
    await answerPending(page);
    const before = (await date.innerText()).trim();
    await simulateToday(page);
    await (press ? press() : button.click());
    await expect(date).not.toHaveText(before);
    await settled(page);
  }
  await expect(date).toHaveText(target);
}

test('new game, continue, save, reload, load', async ({ page }) => {
  await page.goto('/');

  // Start menu -> new game with a fixed seed
  await expect(page.getByRole('button', { name: 'Nuova partita' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await finishCreation(page);

  const date = page.getByTestId('game-date');
  await expect(date).toHaveText('mercoledì 1 luglio 2026');

  // Continue until the first monthly report (an important message)
  await continueUntilDate(page, FIRST_REPORT_DATE);
  await expect(page.getByText('Messaggio importante')).toBeVisible();

  // Save to a new slot
  await page.getByRole('navigation').getByRole('button', { name: 'Salvataggi' }).click();
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Salvataggio completato.' })).toBeVisible();
  await expect(
    page.getByTestId('save-slot').filter({ hasText: 'Stagione 2026/27', hasNotText: 'Automatico' }),
  ).toHaveCount(1);

  // Reload the page: back at the start menu, then load the slot
  await page.reload();
  await page.getByRole('button', { name: 'Carica partita' }).click();
  const slot = page
    .getByTestId('save-slot')
    .filter({ hasText: 'Stagione 2026/27', hasNotText: 'Automatico' });
  await expect(slot).toHaveCount(1);
  await slot.getByRole('button', { name: 'Carica' }).click();
  await expect(page.getByTestId('game-date')).toHaveText(FIRST_REPORT_DATE);
});

test('keyboard shortcuts: I opens inbox, Escape goes back, C continues', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('7');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await finishCreation(page);
  await expect(page.getByTestId('game-date')).toHaveText('mercoledì 1 luglio 2026');

  await page.keyboard.press('i');
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();

  await page.keyboard.press('c');
  await expect(page.getByTestId('game-date')).not.toHaveText('mercoledì 1 luglio 2026');
});

test('inbox: reading a message; settings: language and interrupt toggle', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await finishCreation(page);
  await continueUntilDate(page, FIRST_REPORT_DATE);

  await page.getByRole('button', { name: /^Inbox/ }).click();
  // Other messages may be newer than the report: select it explicitly.
  await page.getByRole('button', { name: /Resoconto di cassa 7\/2026/ }).click();
  await expect(page.getByRole('heading', { name: 'Resoconto di cassa 7/2026', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Resoconto di cassa 7\/2026/ })).not.toContainText('Non letto');

  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  // Decisions always stop Continue: there is no switch for them.
  await expect(page.getByRole('switch', { name: 'Decision required' })).toHaveCount(0);
  await page.getByRole('switch', { name: 'Matchday' }).click();
  await expect(page.getByRole('switch', { name: 'Matchday' })).toHaveAttribute('aria-checked', 'false');
});

test('spatial navigation with arrows and Enter, dialog focus trap', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await finishCreation(page);
  await expect(page.getByTestId('game-date')).toBeVisible();

  // Initial focus is inside the content; go left to the sidebar, down to Inbox, Enter to open it.
  await expect(page.locator('main button:focus')).toHaveCount(1);
  for (let i = 0; i < 6 && (await page.locator('[role=navigation] button:focus').count()) === 0; i++)
    await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[role=navigation] button:focus')).toHaveCount(1);
  while ((await page.locator('[role=navigation] button:focus').innerText()).trim() !== 'Home')
    await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[role=navigation] button:focus')).toContainText('Inbox');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();

  // Save, then open the delete confirmation: focus stays trapped, Escape closes it.
  await page.getByRole('navigation').getByRole('button', { name: 'Salvataggi' }).click();
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await page.getByRole('button', { name: 'Elimina' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('club choice is mandatory; standings, results and club page open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeDisabled();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeEnabled();
  await finishCreation(page);
  await expect(page.getByTestId('game-date')).toBeVisible();

  await page.getByRole('button', { name: 'Classifiche' }).click();
  await expect(page.getByTestId('standings-table').locator('tbody tr')).toHaveCount(20);
  await expect(page.getByTestId('standings-table').locator('tr[data-followed]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Risultati' }).click();
  await expect(page.getByTestId('round-label')).toContainText('giornata');

  await page.getByRole('button', { name: 'Classifiche' }).click();
  await page.getByTestId('standings-table').locator('tbody tr').first().getByRole('button').click();
  await expect(page.getByTestId('footballers-table')).toBeVisible();
});

test('new game: character and orientation steps, profile, career and home panels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('2024');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();

  // Character step: an age incompatible with the default occupation is rejected before starting.
  await page.getByLabel('Nome', { exact: true }).fill('Luca');
  await page.getByLabel('Cognome').fill('Rossi');
  await page.getByLabel(/^Età/).fill('45');
  await expect(page.getByRole('alert')).toContainText('Occupazione non compatibile');
  await expect(page.getByRole('button', { name: 'Avanti' })).toBeDisabled();
  await page.getByLabel(/^Età/).fill('24');
  await page.getByRole('radio', { name: /^Lavoratore dipendente/ }).click();
  await page.getByRole('button', { name: /^Quartiere/ }).click();
  await page.getByRole('radiogroup', { name: 'Quartiere' }).getByRole('radio').nth(1).click();
  await page.getByRole('button', { name: 'Avanti' }).click();

  // Orientation step: explained as a mechanic; intensity only for non-apolitical choices.
  await expect(page.getByText("l'orientamento è una meccanica")).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Quanto conta per te' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Sinistra', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'Quanto conta per te' })).toBeVisible();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toBeVisible();

  // Home panels
  await expect(page.getByRole('heading', { name: 'La prossima partita' })).toBeVisible();
  // Decisions and tasks are among the things to do now.
  await expect(page.getByRole('heading', { name: 'Da fare adesso' })).toBeVisible();
  await expect(page.getByTestId('todo').getByRole('listitem').first().getByRole('button')).toBeEnabled();

  // Profile
  await page.getByRole('button', { name: 'Profilo' }).click();
  await expect(page.getByRole('heading', { name: 'Luca Rossi', level: 1 })).toBeVisible();
  await expect(page.getByText('Voce')).toBeVisible();
  await expect(page.getByLabel('Sconosciuto').first()).toBeVisible();

  // Career: level 0 actions and role list
  await page.getByRole('button', { name: 'Carriera' }).click();
  await expect(page.getByRole('heading', { name: 'Carriera', level: 1 })).toBeVisible();
  await page.getByRole('radio', { name: 'Cuore della curva' }).click();
  await expect(page.getByRole('radio', { name: 'Cuore della curva' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('radio', { name: 'Ruoli', exact: true }).click();
  await expect(page.getByTestId('role-node')).toHaveCount(36);
  await expect(page.locator('[data-testid=role-node][data-state=held]')).toHaveCount(1);

  // News and group screens open
  await page.getByRole('button', { name: 'Media', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Gruppo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Statistiche', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Direttivo', level: 2 })).toBeVisible();
  await expect(page.getByTestId('board-list').locator('li').first()).toBeVisible();
});

test('a decision in the inbox can be answered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('2024');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await finishCreation(page);
  await expect(page.getByTestId('game-date')).toBeVisible();

  // Continue (staying on Home) until a decision is pending (bounded).
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 80 && (await page.getByTestId('pending-decisions').count()) === 0; i++) {
    await answerPending(page);
    await pressContinue(page);
  }
  await expect(page.getByTestId('pending-decisions')).toBeVisible();

  // A decision is waiting: Continue (here the C key) shows it and time stands still.
  await expect(button).toHaveText('Devi decidere');
  const date = await page.getByTestId('game-date').innerText();
  await page.keyboard.press('c');
  await expect(page.getByTestId('decision-required')).toBeVisible();
  await expect(page.getByTestId('decision-choices')).toBeVisible();
  await expect(page.getByTestId('game-date')).toHaveText(date);
  await page.getByTestId('decision-choices').getByRole('button').first().click();
  await expect(page.getByTestId('decision-resolved')).toBeVisible();
  await expect(button).toHaveText('Continua');
});
