import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { inboxRows, moveTo, openInbox } from './helpers';

/** An injury as the game leaves it (tests/injuryCause.test.ts covers how it gets there). */
test('an injury is in the inbox, and its date in the profile recalls how it happened', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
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
  const { world } = save;
  const params = { opponent: 'Prova', place: '$t(clash.place.station)' };
  const until = `${Number(world.date.slice(0, 4)) + 1}-03-12`;
  Object.assign(world.members[world.protagonistId].status, {
    injuryUntil: until,
    injuryCause: { on: world.date, key: 'clash', params },
  });
  world.inbox.push({
    id: `injury-${world.date}`,
    date: world.date,
    kind: 'info',
    titleKey: 'inbox.career.injury.title',
    bodyKey: 'inbox.career.injury.body',
    params: { ...params, cause: 'clash', until },
    important: true,
    read: false,
  });
  await page.getByTestId('import-file').setInputFiles({
    name: 'injury.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();

  const title = 'Infortunio: resti fuori';
  await expect(page.getByRole('main')).toContainText(title);
  await openInbox(page);
  await inboxRows(page).filter({ hasText: title }).click();
  await expect(page.getByTestId('message-body')).toContainText('alla stazione');
  await page.screenshot({ path: test.info().outputPath('inbox.png') });

  await nav.getByRole('button', { name: /^Profilo/ }).click();
  const date = page.getByRole('button', { name: /^Fino al 12 marzo/ });
  const box = page.getByRole('tooltip');
  await date.hover();
  await expect(box).toContainText('Come è successo');
  await expect(box).toContainText('nello scontro con i tifosi');
  await page.screenshot({ path: test.info().outputPath('profile.png') });
  await page.mouse.move(5, 5);
  await expect(box).toHaveCount(0);

  // Without a mouse: pressed from the focus, closed by back.
  await moveTo(page, date);
  await page.keyboard.press('Enter');
  await expect(box).toContainText('Come è successo');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(date).toBeVisible();
});
