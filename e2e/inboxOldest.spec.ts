import { expect, test } from '@playwright/test';
import { answerPending, inboxRows, openInbox, playAFewStops, pressContinue, simulateToday } from './helpers';

/** The inbox shows the oldest unread message, so that nothing is left above the reader's place. */

test('opening the inbox shows the oldest unread message', async ({ page }) => {
  await playAFewStops(page);
  await openInbox(page);
  // Nothing was opened yet but the answered choices: the oldest message is still unread.
  await expect(inboxRows(page).last()).toHaveAttribute('aria-current', 'true');
});

test('a selected row below the fold is brought into view, without moving the text', async ({ page }) => {
  await playAFewStops(page);
  // Short window: the list cannot show every row at once.
  await page.setViewportSize({ width: 1280, height: 480 });
  await openInbox(page);
  const oldest = inboxRows(page).last();
  await expect(oldest).toHaveAttribute('aria-current', 'true');
  await expect(oldest).toBeInViewport();
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  await expect(page.getByRole('heading', { level: 2 })).toBeInViewport();
});

test('Continue from the inbox moves to the oldest unread message', async ({ page }) => {
  await playAFewStops(page);
  await openInbox(page);
  // Read the newest message, then go on. A stop on a choice is answered first:
  // a blocking decision has its own precedence and is not what is tested here.
  const decide = page.getByRole('button', { name: 'Devi decidere' });
  // New messages come in on top: the expected row is counted from the bottom.
  let fromBottom = -1;
  for (let i = 0; i < 5; i++) {
    await answerPending(page);
    // A match of today would be played by pressContinue, and what it brings read on the way: it comes before the count.
    await simulateToday(page);
    await inboxRows(page).first().click();
    await expect(inboxRows(page).first()).not.toContainText('Non letto');
    const texts = await inboxRows(page).allInnerTexts();
    fromBottom = [...texts].reverse().findIndex((text) => text.includes('Non letto'));
    await pressContinue(page);
    if ((await decide.count()) === 0) break;
  }
  await expect(decide).toHaveCount(0);
  expect(fromBottom, 'an unread message before the last Continue').toBeGreaterThanOrEqual(0);
  const total = await inboxRows(page).count();
  await expect(inboxRows(page).nth(total - 1 - fromBottom)).toHaveAttribute('aria-current', 'true');
});
