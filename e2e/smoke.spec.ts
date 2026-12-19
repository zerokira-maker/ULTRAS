import { expect, test } from '@playwright/test';

test('new game, continue, save, reload, load', async ({ page }) => {
  await page.goto('/');

  // Start menu -> new game with a fixed seed
  await expect(page.getByRole('button', { name: 'Nuova partita' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  const date = page.getByTestId('game-date');
  await expect(date).toHaveText('mercoledì 1 luglio 2026');

  // Continue until the first interruption
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(date).toHaveText('sabato 1 agosto 2026');
  await expect(page.getByText('Messaggio importante')).toBeVisible();

  // Save to a new slot
  await page.getByRole('button', { name: 'Salvataggi' }).click();
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await expect(page.getByRole('status')).toHaveText('Salvataggio completato.');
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
  await expect(page.getByTestId('game-date')).toHaveText('sabato 1 agosto 2026');
});

test('keyboard shortcuts: I opens inbox, Escape goes back, C continues', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('7');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toHaveText('mercoledì 1 luglio 2026');

  await page.keyboard.press('i');
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();

  await page.keyboard.press('c');
  await expect(page.getByTestId('game-date')).toHaveText('sabato 1 agosto 2026');
});

test('inbox: mark as read; settings: language and interrupt toggle', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByTestId('game-date')).toHaveText('sabato 1 agosto 2026');

  await page.getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.getByRole('heading', { name: 'Resoconto di cassa 7/2026', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Segna come letto' }).click();
  await expect(page.getByRole('button', { name: 'Segna come letto' })).toBeDisabled();

  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await page.getByRole('switch', { name: 'Matchday' }).click();
  await expect(page.getByRole('switch', { name: 'Matchday' })).toHaveAttribute('aria-checked', 'false');
});

test('spatial navigation with arrows and Enter, dialog focus trap', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toBeVisible();

  // Initial focus is inside the content; go left to the sidebar, down to Inbox, Enter to open it.
  await expect(page.getByRole('button', { name: 'Apri inbox' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[role=navigation] button:focus')).toHaveCount(1);
  while ((await page.locator('[role=navigation] button:focus').innerText()).trim() !== 'Home')
    await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[role=navigation] button:focus')).toContainText('Inbox');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();

  // Save, then open the delete confirmation: focus stays trapped, Escape closes it.
  await page.getByRole('button', { name: 'Salvataggi' }).click();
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
  await expect(page.getByRole('button', { name: 'Inizia' })).toBeDisabled();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await expect(page.getByRole('button', { name: 'Inizia' })).toBeEnabled();
  await page.getByRole('button', { name: 'Inizia' }).click();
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
