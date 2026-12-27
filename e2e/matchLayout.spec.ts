import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { answerPending, CONTINUE } from './helpers';

/** The protagonist leads the chants of the sector: level 2, enough to use the curva panel. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function asChantLeader(save: any): void {
  const world = save.world;
  const me = world.members[world.protagonistId];
  const group = Object.values<any>(world.groups).find(
    (g) => g.clubId === world.followedClubId && g.memberIds.length > 5,
  );
  me.groupId = group.id;
  me.career.affiliatedGroupId = group.id;
  me.career.seasonTicketSeason = world.season;
  me.roles = ['sector-chant-leader'];
  me.joinedOn = '2020-01-01';
  me.status.respect = 60;
  group.memberIds.push(me.id);
  group.roles['sector-chant-leader'] = [me.id];
}

/** A match being played, with the curva panel in the protagonist's hands. */
async function playAsChantLeader(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();

  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: /^Salvataggi/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  asChantLeader(save);
  await page.getByTestId('import-file').setInputFiles({
    name: 'chant-leader.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();

  const play = page.getByTestId('match-plans').getByRole('button', { name: 'Gioca' });
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 120 && (await play.count()) === 0; i++) {
    await answerPending(page);
    await button.click();
    await expect(button).toBeEnabled();
  }
  await play.first().click();
  await expect(page.getByTestId('curva-panel')).toContainText('Lancia coro');
}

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

  await settings();
  await choose('Come si segue', 'Solo cronaca');
  await choose('Velocità iniziale della partita', '4×');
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
  await choose('Velocità iniziale della partita', '1×');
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
