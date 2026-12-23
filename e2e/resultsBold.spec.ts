import { expect, test } from '@playwright/test';

/** In the results the followed club's match stands out in bold. */
test('results: the followed match is in bold, the others are not', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Risultati' }).click();

  const followed = page.locator('[data-testid="match-row"][data-followed]');
  await expect(followed).toHaveCount(1);
  const teams = followed.getByRole('button');
  await expect(teams).toHaveCount(2);
  for (const team of await teams.all()) await expect(team).toHaveCSS('font-weight', '700');

  const other = page.locator('[data-testid="match-row"]:not([data-followed])').first();
  await expect(other.getByRole('button').first()).toHaveCSS('font-weight', '400');
});
