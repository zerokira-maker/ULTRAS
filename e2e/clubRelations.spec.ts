import { expect, test } from '@playwright/test';
import { actionsIn } from './helpers';

/** The club page lists who the fanbase gets on with, and each name opens that club. */
test('club: fanbase relations, with clickable names', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Scheda club' }).click();

  const panel = page.getByTestId('club-relations');
  await expect(panel.getByRole('heading', { name: 'Rapporti della tifoseria' })).toBeVisible();
  await expect(panel.locator('dt').first()).toHaveText(/Gemellaggio|Amicizia|Rivalità|Odio storico/);

  const title = page.locator('#club-title');
  const mine = (await title.innerText()).trim();
  const other = actionsIn(panel).first();
  const name = (await other.innerText()).trim();
  await other.click();
  await expect(title).toHaveText(name);
  // Their page shows the same relation from the other side.
  await expect(page.getByTestId('club-relations').getByRole('button', { name: `Apri la scheda: ${mine}` })).toBeVisible();
  await page.screenshot({ path: 'test-results/club-relations.png' });
});
