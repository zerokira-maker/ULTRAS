import { expect, test, type Page } from '@playwright/test';
import { playAsChantLeader } from './helpers';

/** Pixels the page can scroll: 0 = everything is on screen. */
const hiddenPixels = (page: Page) =>
  page.getByRole('main').evaluate((el) => Math.max(0, el.scrollHeight - el.clientHeight));

test('the whole match fits one fixed screen, also while choosing a chant', async ({ page }) => {
  test.setTimeout(180_000);
  await playAsChantLeader(page);
  await expect(page.getByTestId('chronicle')).toContainText(/./, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Pausa' }).click();
  await page.screenshot({ path: test.info().outputPath('match.png') });

  const panel = page.getByTestId('curva-panel');
  const always = [
    page.getByTestId('scoreboard'),
    page.getByRole('meter').first(),
    page.getByRole('meter').nth(1),
    page.getByTestId('pitch'),
    page.getByRole('meter', { name: 'Energia della curva' }),
    panel.getByRole('button', { name: /^Lancia coro/ }),
    panel.getByRole('button', { name: /^Pirotecnica/ }),
    panel.getByRole('button', { name: /^Striscione estemporaneo/ }),
  ];
  expect.soft(await hiddenPixels(page), 'pixels to scroll').toBe(0);
  for (const item of always) await expect.soft(item).toBeInViewport({ ratio: 1, timeout: 1000 });

  // The chant list opens over the screen, and closes once a chant is picked.
  await panel.getByRole('button', { name: /^Altri cori/ }).click();
  await page.screenshot({ path: test.info().outputPath('chants.png') });
  expect.soft(await hiddenPixels(page), 'pixels to scroll with the chants open').toBe(0);
  await expect.soft(page.getByTestId('scoreboard')).toBeInViewport({ ratio: 1, timeout: 1000 });
  const chants = panel.getByRole('button', { name: /noto al/ });
  await chants.and(page.locator(':enabled')).first().click();
  await expect(chants).toHaveCount(0, { timeout: 3000 });
});

test('the match waits while a menu is open, then goes on by itself', async ({ page }) => {
  test.setTimeout(180_000);
  await playAsChantLeader(page);
  const lines = page.getByTestId('chronicle').getByRole('listitem');
  await expect(lines.nth(1)).toBeVisible({ timeout: 15_000 });
  const panel = page.getByTestId('curva-panel');
  const energy = page.getByRole('meter', { name: 'Energia della curva' });
  const picture = () => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());

  // The pitch moves while the match is being played.
  const moving = await picture();
  await expect.poll(picture).not.toBe(moving);

  await panel.getByRole('button', { name: /^Altri cori/ }).click();
  await expect(panel.getByRole('dialog')).toContainText('partita in pausa');
  await page.waitForTimeout(500); // a line already on its way
  const [held, frozen] = [await lines.count(), await picture()];
  await page.waitForTimeout(5000);
  expect(await lines.count()).toBe(held);
  expect(await picture()).toBe(frozen);

  // Back closes the menu and stays on the match; the keyboard alone launches a chant.
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('scoreboard')).toBeVisible();
  await expect(panel.getByRole('button', { name: /^Altri cori/ })).toBeFocused();
  const before = Number(await energy.getAttribute('aria-valuenow'));
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => Number(await energy.getAttribute('aria-valuenow'))).toBeLessThan(before);
  await expect.poll(() => lines.count(), { timeout: 15_000 }).toBeGreaterThan(held);

  // The end keeps the fixed screen, with the match sheet in place of the pitch.
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await expect(page.getByTestId('reports')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('final.png') });
  expect(await hiddenPixels(page)).toBe(0);
});

test('settings of the match: text alone, still pictures, starting speed, very large text', async ({ page }) => {
  test.setTimeout(180_000);
  await playAsChantLeader(page);
  const lines = page.getByTestId('chronicle').getByRole('listitem');
  await expect(lines.nth(1)).toBeVisible({ timeout: 15_000 });
  // From the keyboard: Enter pauses, the arrows reach the speeds.
  await expect(page.getByRole('button', { name: 'Pausa' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Riprendi' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: '2×' })).toBeChecked();
  const told = await lines.count();

  const choose = (group: string, option: string) =>
    page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).click();
  const settings = () => page.getByRole('navigation').getByRole('button', { name: /^Impostazioni/ }).click();
  const back = () => page.getByRole('button', { name: 'Torna alla partita' }).click();

  // The speed chosen in the match is the one of the settings, and the other way round.
  const speed = (name: string) =>
    page.getByRole('radiogroup', { name: 'Velocità della partita' }).getByRole('radio', { name, exact: true });
  await settings();
  await expect(speed('2×')).toBeChecked();
  await choose('Velocità della partita', 'Solo occasioni');
  await page.screenshot({ path: test.info().outputPath('settings.png') });
  await back();
  await expect(page.getByRole('radio', { name: 'Occasioni' })).toBeChecked();
  await page.getByRole('radio', { name: '1×' }).click();
  await settings();
  await expect(speed('1×')).toBeChecked();

  await choose('Come si segue', 'Solo cronaca');
  await choose('Velocità della partita', '4×');
  await back();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('radio', { name: '4×' })).toBeChecked();
  await expect.poll(() => lines.count(), { timeout: 15_000 }).toBeGreaterThan(told);
  expect(await hiddenPixels(page)).toBe(0);

  // Reduced motion: a new picture only with a new line. The screen still fits with the largest text.
  await settings();
  await choose('Come si segue', 'Campo e cronaca');
  await choose('Animazioni', 'Ridotte');
  await choose('Dimensione del testo', 'Molto grande');
  await choose('Velocità della partita', '1×');
  await back();
  const before = await lines.count();
  const pictures = new Set<string>();
  for (let i = 0; i < 40; i++) {
    pictures.add(await page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL()));
    await page.waitForTimeout(100);
  }
  // One more for the picture found at the start, one for a line told while the last one was taken.
  expect(pictures.size).toBeLessThanOrEqual((await lines.count()) - before + 2);
  expect(await hiddenPixels(page)).toBe(0);
  await expect(page.getByTestId('pitch')).toBeInViewport({ ratio: 1 });
});
