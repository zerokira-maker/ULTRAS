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
  await expect(page.getByText(/^Tolleranza di/)).toHaveCount(0);
});

test('a career can start in a couple, unless too young for it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();

  const choices = page.getByRole('radiogroup', { name: 'Situazione sentimentale' });
  await expect(page.getByText('Situazione sentimentale', { exact: true })).toBeVisible();
  await expect(choices.getByRole('radio', { name: 'Single' })).toBeChecked();
  await page.getByLabel(/^Età/).fill('17');
  await expect(choices).toHaveCount(0);
  await page.getByLabel(/^Età/).fill('24');
  await choices.getByRole('radio', { name: 'Con una compagna' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  await page.getByRole('button', { name: 'Profilo' }).click();
  await expect(page.getByText(/^In coppia con \p{L}+ \p{L}+/u)).toBeVisible();
  await expect(page.getByText('Insieme dal', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Tolleranza di \p{L}+$/u)).toBeVisible();
});
