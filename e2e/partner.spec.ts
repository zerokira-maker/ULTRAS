import { expect, test } from '@playwright/test';

test('a single protagonist has no partner tolerance in the profile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  await page.getByRole('button', { name: 'Profilo' }).click();
  await expect(page.getByText('Single', { exact: true })).toBeVisible();
  await expect(page.getByText('Tolleranza del partner')).toHaveCount(0);
});
