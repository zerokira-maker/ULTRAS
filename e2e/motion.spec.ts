import { expect, test } from '@playwright/test';
import { answerPending, asRole, exportGame, inboxRows, moveTo, openInbox, openSave, pressContinue } from './helpers';

/** "il 9 settembre", "l'8 settembre". */
const DECIDES = /L'assemblea decide (il |l')/;

let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  exported = await exportGame(browser);
});

test('from the board he asks for a vote of no confidence, and it is held a week later', async ({ page }) => {
  test.setTimeout(120_000);
  await openSave(page, asRole(exported, 'board-member', (_, me) => (me.status.respect = 95)));
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Gruppo', exact: true }).click();
  const panel = page.getByTestId('motion');
  await expect(panel).toContainText('Quanto è probabile');
  const ask = panel.getByRole('button', { name: 'Chiedi il voto' });
  await moveTo(page, ask);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/La richiesta non si ritira\. \S+ .*lo saprà subito/);
  await dialog.getByRole('button', { name: 'Annulla' }).click();
  await expect(ask).toHaveCount(1);
  await ask.click();
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(panel).toContainText(DECIDES);
  await expect(ask).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);

  for (let i = 0; i < 12 && (await panel.getByText(DECIDES).count()) > 0; i++) {
    await answerPending(page);
    await pressContinue(page);
  }
  // Either he leads now, and there is nobody to ask a vote against, or the panel remembers it.
  const lost = (await panel.count()) > 0;
  if (lost) await expect(page.getByTestId('motion-history')).toContainText('su cento');
  await openInbox(page);
  await expect(inboxRows(page).filter({ hasText: lost ? /Resta |L'assemblea ha deciso/ : /Il gruppo lo guidi tu|L'assemblea ha scelto te/ }).first()).toBeAttached();
});

for (const language of ['Italiano', 'English'])
  test(`the panel holds the largest text at 1280x720, ${language}`, async ({ page }) => {
    await openSave(page, asRole(exported, 'board-member', (_, me) => (me.status.respect = 95)));
    const nav = page.getByRole('navigation');
    await nav.getByRole('button', { name: 'Impostazioni', exact: true }).click();
    await page.getByRole('radio', { name: 'Molto grande' }).click();
    await page.getByRole('radio', { name: language }).click();
    await nav.getByRole('button', { name: language === 'English' ? 'Group' : 'Gruppo', exact: true }).click();
    const panel = page.getByTestId('motion');
    await expect(panel).toBeVisible();
    const wide = await panel.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('*')]
        .filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')
        .map((x) => x.textContent?.slice(0, 40)),
    );
    expect(wide).toEqual([]);
    await panel.screenshot({ path: `test-results/motion-${language}.png` });
  });
