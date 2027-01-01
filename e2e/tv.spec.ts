import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator } from '@playwright/test';
import { continueToMatchday, playAFewStops } from './helpers';

test('without a ticket the match is on television, with two buttons in place of the commands', async ({ page }) => {
  test.setTimeout(300_000);
  await playAFewStops(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  await continueToMatchday(page);
  // Every place says so, and changes with his plan: who goes plays, who does not watches it on television.
  const plans = page.getByTestId('match-plans');
  const watch = (where: Locator) => where.getByRole('button', { name: 'Guarda in TV', exact: true });
  const play = (where: Locator) => where.getByRole('button', { name: 'Gioca', exact: true });
  const nav = page.getByRole('navigation');
  await expect(watch(plans)).toHaveCount(1);
  await expect(plans.getByRole('button', { name: 'Simula', exact: true })).toHaveCount(1);
  await expect(play(page.locator('body'))).toHaveCount(0);
  const going = plans.getByRole('button', { name: /^Presenza alla partita/ }).first();
  await going.click();
  await expect(play(plans)).toHaveCount(1);
  await expect(watch(page.locator('body'))).toHaveCount(0);
  await going.click();
  await expect(watch(plans)).toHaveCount(1);
  for (const screen of ['Calendario', 'Partita']) {
    await nav.getByRole('button', { name: screen, exact: true }).click();
    await expect(watch(page.getByRole('main')).first()).toBeVisible();
    await expect(play(page.locator('body'))).toHaveCount(0);
  }
  await nav.getByRole('button', { name: 'Gruppo', exact: true }).click();
  await expect(page.getByTestId('matchday-bar')).toContainText('Guarda in TV o Simula');
  await page.screenshot({ path: test.info().outputPath('bar.png') });
  await watch(page.getByTestId('matchday-bar')).click();

  const tv = page.getByTestId('tv-panel');
  await expect(tv).toBeVisible();
  await expect(page.getByTestId('pitch')).toHaveAttribute('data-tv', 'true');
  await expect(page.getByTestId('curva-panel')).toHaveCount(0);
  await expect(tv.getByRole('button')).toHaveText(['Urla contro la TV', 'Lancia il telecomando']);
  await tv.getByRole('button', { name: 'Urla contro la TV' }).click();
  await tv.getByRole('button', { name: 'Lancia il telecomando' }).click();
  // The keys alone are enough: the focus stays on the button while it changes.
  await expect(tv.getByRole('button', { name: 'Riprendi il telecomando' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tv.getByRole('button', { name: 'Lancia il telecomando' })).toBeFocused();
  // The match itself can still be stopped, and everything fits.
  await page.getByRole('button', { name: 'Pausa' }).click();
  await expect(page.getByRole('button', { name: 'Riprendi', exact: true })).toBeVisible();
  expect(await page.getByRole('main').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('tv.png') });

  // At least once in a match the signal goes: the match goes on underneath, until he hits the television.
  await page.getByRole('button', { name: 'Riprendi', exact: true }).click();
  await page.getByRole('radio', { name: '4×' }).click();
  const second = page.getByRole('button', { name: 'Inizia secondo tempo' });
  const hit = tv.getByRole('button', { name: 'Dai una botta alla TV' });
  await expect(hit.or(second).first()).toBeVisible({ timeout: 100_000 });
  if (!(await hit.isVisible())) await second.click();
  await expect(hit).toBeVisible({ timeout: 100_000 });
  await expect(page.getByTestId('tv-static')).toHaveText('NO SIGNAL');
  const lines = page.getByTestId('chronicle').getByRole('listitem');
  const told = await lines.count();
  await page.screenshot({ path: test.info().outputPath('static.png') });
  if (await second.isVisible()) await second.click();
  await expect.poll(() => lines.count(), { timeout: 15_000 }).toBeGreaterThan(told);
  await expect(page.getByTestId('tv-static')).toBeVisible();
  // Reached with the arrows, like with a controller.
  await tv.getByRole('button', { name: 'Urla contro la TV' }).click();
  await page.keyboard.press('ArrowUp');
  await expect(hit).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('tv-static')).toHaveCount(0);
  await expect(hit).toHaveCount(0);
  await expect(tv.getByRole('button', { name: 'Urla contro la TV' })).toBeFocused();
});

test('at the stadium the television never shows, not even while the last minutes run', async ({ page }) => {
  test.setTimeout(300_000);
  await playAFewStops(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  await continueToMatchday(page);
  const plans = page.getByTestId('match-plans');
  await plans.getByRole('button', { name: /^Presenza alla partita/ }).first().click();
  await plans.getByRole('button', { name: 'Gioca', exact: true }).click();
  await expect(page.getByTestId('pitch')).toBeVisible();
  // Whatever appears, even for one frame, is written down.
  await page.evaluate(() => {
    const seen = ((window as unknown as { seenTv: string[] }).seenTv = []) as string[];
    new MutationObserver(() => {
      for (const what of ['[data-tv]', '[data-testid="tv-panel"]', '[data-testid="tv-static"]'])
        if (document.querySelector(what) && !seen.includes(what)) seen.push(what);
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('radio', { name: '4×' }).click();
  const board = page.getByTestId('scoreboard');
  await page.getByRole('button', { name: 'Inizia secondo tempo' }).click({ timeout: 120_000 });
  await expect(board).toContainText('Finale', { timeout: 150_000 });
  expect(await page.evaluate(() => (window as unknown as { seenTv: string[] }).seenTv)).toEqual([]);
});

test('the answer to a candidacy is green or red, in the message and in the tree of the roles', async ({ page }) => {
  await playAFewStops(page);
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: /^Salvataggi/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  const { world } = save;
  const verdict = (id: string, roleId: string, won: boolean) => ({ id, roleId, date: world.date, body: 'supervisor', won, rival: null, yes: [], no: [], lacks: [] });
  world.members[world.protagonistId].career.verdicts = [verdict('v-yes', 'drummer', true), verdict('v-no', 'flag-waver', false)];
  const message = (id: string, key: string, body: string, roleId: string, refId: string) => ({
    id, date: world.date, kind: 'info', titleKey: `inbox.career.${key}.title`, bodyKey: `inbox.career.${key}.${body}`, params: { roleId, group: 'X' }, read: false, important: true, refId,
  });
  world.inbox.push(message('m-yes', 'roleGranted', 'body', 'drummer', 'v-yes'), message('m-no', 'applicationRejected', 'body.score', 'flag-waver', 'v-no'));
  await page.getByTestId('import-file').setInputFiles({ name: 'answers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save)) });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();

  await nav.getByRole('button', { name: /^Inbox/ }).click();
  const answer = page.locator('[data-answer]');
  await page.getByRole('main').getByRole('button', { name: /^Nuovo ruolo/ }).first().click();
  await expect(answer).toHaveAttribute('data-answer', 'granted');
  await expect(answer).toHaveText('Ti hanno dato il ruoloTamburino');
  await page.screenshot({ path: test.info().outputPath('yes.png') });
  await page.getByRole('main').getByRole('button', { name: /^Candidatura respinta/ }).first().click();
  await expect(answer).toHaveAttribute('data-answer', 'refused');
  await expect(answer).toHaveText('Non ti hanno dato il ruoloSbandieratore');
  await page.screenshot({ path: test.info().outputPath('no.png') });

  await nav.getByRole('button', { name: 'Carriera', exact: true }).click();
  await page.getByRole('radio', { name: 'Ruoli', exact: true }).click();
  await page.getByTestId('role-node').filter({ hasText: 'Sbandieratore' }).click();
  await expect(page.getByTestId('role-detail').locator('[data-answer]')).toHaveAttribute('data-answer', 'refused');
  await page.screenshot({ path: test.info().outputPath('tree.png') });
});
