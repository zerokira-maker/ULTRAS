import { expect, test, type Page } from '@playwright/test';
import { CONTINUE } from './helpers';

async function saveNewSlot(page: Page): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: 'Salvataggi' }).click();
  await page.getByRole('button', { name: 'Salva in un nuovo slot' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Salvataggio completato.' })).toBeVisible();
}

test('start menu: resume loads the most recent save', async ({ page }) => {
  await page.goto('/');
  const resume = page.getByRole('button', { name: /^Riprendi/ });
  // Nothing saved yet: nothing to resume.
  await expect(page.getByRole('button', { name: 'Nuova partita' })).toBeVisible();
  await expect(resume).toHaveCount(0);

  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  // An older save, then a newer one further in the game.
  const date = page.getByTestId('game-date');
  await expect(date).toHaveText('mercoledì 1 luglio 2026');
  await saveNewSlot(page);
  await page.getByRole('button', { name: CONTINUE }).click();
  await expect(date).not.toHaveText('mercoledì 1 luglio 2026');
  const latest = await date.innerText();
  await saveNewSlot(page);

  await page.reload();
  // It says which date it resumes from, and works from the keyboard as the first choice.
  await expect(resume).toContainText(latest.replace(/^\S+ /, ''));
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(date).toHaveText(latest);
});
