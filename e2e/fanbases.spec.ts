import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/**
 * Two pairs with a past, as the game leaves them (tests/rivals.test.ts covers how it gets there):
 * one of ours, a rivalry turned to hatred, and one between two other fanbases, now friends.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withHistory(save: any): void {
  const world = save.world;
  const mine = world.followedClubId;
  const others = Object.keys(world.clubs).filter(
    (id) => id !== mine && !Object.keys(world.rivalries).some((k) => k.split('|').includes(id)),
  );
  const add = (x: string, y: string, value: number, type: string, history: unknown[]) => {
    const [a, b] = x < y ? [x, y] : [y, x];
    world.rivalries[`${a}|${b}`] = { a, b, value, base: value, type, history };
  };
  add(mine, others[0]!, -90, 'hatred', [
    { date: '2026-05-03', kind: 'insult', delta: -6 },
    { date: '2026-06-14', kind: 'clashWon', delta: -12, change: { from: 'rival', to: 'hatred' } },
  ]);
  add(others[1]!, others[2]!, 40, 'friendly', [
    { date: '2026-06-20', kind: 'favour', delta: 9, change: { from: 'neutral', to: 'friendly' } },
  ]);
}

test('fanbases: our relations, the whole country, the history of a pair', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  // Before anything has happened: the initial relations, with no history.
  await goTo(page, 'Tifoserie');
  const card = page.getByTestId('fanbase-card');
  const changes = page.getByTestId('fanbase-changes');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('fanbase-history')).toHaveCount(0);
  await expect(changes.getByRole('button')).toHaveCount(0);

  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  withHistory(save);
  await page.getByTestId('import-file').setInputFiles({
    name: 'fanbases.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.locator('#fanbases-title')).toHaveCount(0);
  await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toHaveText(/^Home/);

  // Our relations, filtered by type.
  await goTo(page, 'Tifoserie');
  const table = page.getByTestId('fanbases-table');
  const rows = table.locator('tbody tr');
  const filter = page.getByRole('radiogroup').nth(1);
  await expect(page.getByRole('radio', { name: 'I nostri rapporti' })).toBeChecked();
  const ours = await rows.count();
  expect(ours).toBeGreaterThan(1);
  await filter.getByRole('radio', { name: 'Odio storico' }).click();
  for (const text of await rows.locator('td:nth-child(2)').allInnerTexts()) expect(text).toBe('Odio storico');
  const row = rows.filter({ hasText: 'Scontro vinto' });
  await expect(row).toContainText('14 giugno 2026');
  await row.getByRole('button').click();
  await expect(row).toHaveAttribute('aria-selected', 'true');
  const history = page.getByTestId('fanbase-history').getByRole('listitem');
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText('Scontro vinto (-12)');
  await expect(history.first()).toContainText(/Rivalità.*Odio storico/);
  await expect(history.last()).toContainText('Offesa (-6)');
  await page.screenshot({ path: 'test-results/fanbases-own.png' });

  // A club page and back: the same pair is still open, with the focus on its row.
  const other = (await row.getByRole('button').innerText()).trim();
  await card.getByRole('button').last().click();
  await expect(page.locator('#club-title')).toHaveText(other);
  await page.getByRole('main').getByRole('button', { name: 'Indietro' }).click();
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect(row.getByRole('button')).toBeFocused();

  // What happened between the two has nothing to press: the arrows go through it all the same.
  await card.getByRole('button').last().focus();
  for (let i = 0; i < 8 && !(await history.last().evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press('ArrowDown');
  await expect(history.last()).toBeFocused();

  // Latest changes, newest first: the pair of others opens in the whole country.
  await filter.getByRole('radio').first().click();
  await expect(rows).toHaveCount(ours);
  await expect(changes.getByRole('button')).toHaveCount(2);
  const pair = (await changes.getByRole('button').first().innerText()).trim();
  await changes.getByRole('button').first().click();
  await expect(page.getByRole('radio', { name: 'Tutta Italia' })).toBeChecked();
  expect(await rows.count()).toBeGreaterThan(ours);
  const picked = table.locator('tr[aria-selected="true"]');
  await expect(picked).toContainText(pair);
  await expect(picked.getByRole('button')).toBeFocused();
  await expect(picked).toBeInViewport({ ratio: 1 });
  await expect(card.getByRole('button').first()).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('fanbase-history')).toContainText('Favore reso (+9)');
  await page.screenshot({ path: 'test-results/fanbases-all.png' });

  // Keyboard only: next row, then right to the panels beside the list and up to the clubs of the card.
  await page.keyboard.press('ArrowDown');
  await expect(picked).toContainText(pair);
  await page.keyboard.press('Enter');
  await expect(picked).not.toContainText(pair);
  await expect(picked.getByRole('button')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(table.locator('button:focus')).toHaveCount(0);
  await expect(card.or(changes).locator('button:focus')).toHaveCount(1);
  for (let i = 0; i < 3 && (await card.locator('button:focus').count()) === 0; i++)
    await page.keyboard.press('ArrowUp');
  await expect(card.locator('button:focus')).toHaveCount(1);

  // Back to ours: the selection does not stay on a hidden row.
  await page.getByRole('radio', { name: 'I nostri rapporti' }).click();
  await expect(rows).toHaveCount(ours);
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');

  // Nothing makes the page scroll sideways, not even the long names of the whole country.
  for (const scope of ['I nostri rapporti', 'Tutta Italia']) {
    await page.getByRole('radio', { name: scope }).click();
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        document.querySelector('main')!,
        document.querySelector('[data-testid="fanbases-table"]')!.parentElement!,
      ].map((e) => e.scrollWidth - e.clientWidth),
    );
    expect(overflow).toEqual([0, 0, 0]);
  }
});
