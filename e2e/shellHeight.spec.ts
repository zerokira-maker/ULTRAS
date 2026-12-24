import { expect, test } from '@playwright/test';
import { CONTINUE, playAFewStops } from './helpers';

test('at 1280x720 the page never scrolls: Continue stays put, the menu scrolls by itself', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await playAFewStops(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(await overflow()).toBeLessThanOrEqual(0);

  // The last entry of the menu is below the fold: reaching it must not move the page.
  const last = page.getByRole('navigation').getByRole('button').last();
  await last.click();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: CONTINUE })).toBeInViewport({ ratio: 1 });
});
