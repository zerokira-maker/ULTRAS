import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerPending, CONTINUE, pressContinue } from './helpers';

const screen = (page: Page) => page.getByTestId('ventures-screen');
/** Of what the engine says now, not of the day before. */
async function stageOf(page: Page): Promise<string | null> {
  await expect(screen(page)).toHaveAttribute('aria-busy', 'false');
  return screen(page).getAttribute('data-stage');
}
/** Those that can be pressed: a move out of reach stays on the list, and takes the focus. */
const open = (page: Page, testId: string): Locator => page.locator(`[data-testid="${testId}"]:not([aria-disabled="true"])`);

async function openVentures(page: Page): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: 'Imprese', exact: true }).click();
  await expect(screen(page)).toHaveAttribute('aria-busy', 'false');
}

/** Spends the evenings of the week, wherever there is something to do. */
async function fillWeek(page: Page): Promise<number> {
  let made = 0;
  for (let i = 0; i < 6; i++) {
    const before = (await screen(page).getAttribute('data-evenings')) ?? '0';
    if (before === '0') break;
    const place = page.locator('[data-testid="venture-place"]:not([data-open="0"])').first();
    if ((await place.count()) === 0) break;
    if ((await place.getAttribute('aria-pressed')) !== 'true') await place.click();
    await expect(place).toHaveAttribute('aria-pressed', 'true');
    await open(page, 'venture-move').first().click();
    await expect(screen(page)).not.toHaveAttribute('data-evenings', before);
    // What came of it is read at once, and has the focus.
    await expect(page.getByTestId('venture-told')).toBeVisible();
    await expect(page.getByTestId('venture-told')).toBeFocused();
    made += 1;
  }
  return made;
}

test('a whole story: the offer, the evenings, the sacrifice and the finale', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await openVentures(page);
  await expect(screen(page)).toHaveAttribute('data-stage', 'none');

  // The first story comes within a month.
  for (let i = 0; i < 40 && (await stageOf(page)) !== 'offer'; i++) {
    await answerPending(page);
    await pressContinue(page);
  }
  await answerPending(page);
  await expect(screen(page)).toHaveAttribute('data-stage', 'offer');
  await expect(screen(page)).toContainText('Non era lui');

  // In Home too, with the way there.
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByTestId('home-venture').getByRole('button').click();

  // To refuse has a price, said first.
  await page.getByTestId('venture-refuse').click();
  await expect(page.getByRole('dialog')).toContainText('rispetto');
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla' }).click();
  await page.getByTestId('venture-accept').click();
  await expect(screen(page)).toHaveAttribute('data-stage', 'running');
  await expect(page.getByTestId('venture-person').first()).toBeVisible();
  expect(await fillWeek(page)).toBeGreaterThan(0);

  // The notebook keeps what has been done.
  await page.getByRole('radio', { name: 'Taccuino' }).click();
  await expect(page.getByTestId('venture-theory')).toHaveCount(3);
  await expect(page.getByTestId('venture-log').locator('li').first()).toBeVisible();
  await page.getByRole('radio', { name: 'In giro' }).click();

  for (let i = 0; i < 80 && (await stageOf(page)) === 'running'; i++) {
    await answerPending(page);
    await fillWeek(page);
    await pressContinue(page);
  }

  // No day goes by before the finale.
  await expect(screen(page)).toHaveAttribute('data-stage', 'sacrifice');
  await answerPending(page);
  await expect(page.getByTestId('venture-sacrifice')).toHaveCount(2);
  const date = await page.getByTestId('game-date').innerText();
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  const toFinale = page.getByTestId('matchday-venture').getByRole('button').or(page.getByRole('button', { name: 'Vai al finale' }));
  await toFinale.first().click();
  await expect(page.getByTestId('game-date')).toHaveText(date);
  await page.getByTestId('venture-sacrifice').first().click();
  await expect(screen(page)).toHaveAttribute('data-stage', 'finale');
  await expect(page.getByTestId('venture-clock')).toBeVisible();

  for (let i = 0; i < 14 && (await stageOf(page)) === 'finale'; i++) {
    const turn = (await screen(page).getAttribute('data-turn')) ?? '';
    await open(page, 'venture-finale-move').first().click();
    await expect.poll(async () => (await stageOf(page)) !== 'finale' || (await screen(page).getAttribute('data-turn')) !== turn).toBe(true);
  }
  await expect(page.getByTestId('venture-outcome')).toBeVisible();
  await expect(page.getByTestId('venture-outcome')).toHaveAttribute('data-outcome', /^(triumph|costly|saved|rout)$/);
  await expect(page.getByRole('button', { name: CONTINUE })).toBeVisible();
  expect(errors).toEqual([]);
});
