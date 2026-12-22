import { expect, test } from '@playwright/test';

test('new game: the neighbourhood is picked from the list of the city', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio', { name: /Atalanda/ }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();

  // No free text: the field opens the neighbourhoods of the club's city (Bergamo).
  await expect(page.getByRole('textbox', { name: 'Quartiere' })).toHaveCount(0);
  // Keyboard / controller: back closes the list only, and the focus stays on the toggle.
  const toggle = page.getByRole('button', { name: /^Quartiere/ });
  await toggle.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radiogroup', { name: 'Quartiere' })).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await page.getByRole('radio', { name: 'Città Alta' }).click();
  await expect(page.getByRole('button', { name: /^Quartiere.*Città Alta/ })).toBeVisible();

  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await page.getByRole('button', { name: 'Profilo' }).click();
  await expect(page.getByText('Città Alta, Bergamo')).toBeVisible();
});
