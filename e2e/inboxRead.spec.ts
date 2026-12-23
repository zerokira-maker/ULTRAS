import { expect, test, type Page } from '@playwright/test';
import { inboxRows, openInbox, playAFewStops } from './helpers';

/** Pressing a message reads it: no separate "mark as read" button. */

/** An unread row that is neither the newest nor the oldest one (those may be selected on opening). */
async function unreadInTheMiddle(page: Page): Promise<number> {
  const texts = await inboxRows(page).allInnerTexts();
  const index = texts.findIndex((text, i) => i > 0 && i < texts.length - 1 && text.includes('Non letto'));
  expect(index, 'an unread message in the middle of the list').toBeGreaterThan(0);
  return index;
}

async function expectRead(page: Page, index: number): Promise<void> {
  const row = inboxRows(page).nth(index);
  await expect(row).not.toContainText('Non letto');
  // The title loses the bold of unread messages.
  await expect(row.locator('span').first()).not.toHaveCSS('font-weight', '700');
}

test('clicking a message marks it read', async ({ page }) => {
  await playAFewStops(page);
  await openInbox(page);
  const index = await unreadInTheMiddle(page);
  await inboxRows(page).nth(index).click();
  await expectRead(page, index);
});

test('Enter on a message marks it read (keyboard and controller)', async ({ page }) => {
  await playAFewStops(page);
  await openInbox(page);
  const index = await unreadInTheMiddle(page);
  await inboxRows(page).nth(index - 1).click();
  await page.keyboard.press('ArrowDown');
  await expect(inboxRows(page).nth(index)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectRead(page, index);
});

test('there is no "mark as read" button', async ({ page }) => {
  await playAFewStops(page);
  await openInbox(page);
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Segna come letto' })).toHaveCount(0);
});
