import { expect, test, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

const rootPx = (page: Page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

test('the interface grows with the screen, and the text size setting still counts', async ({ page }) => {
  test.setTimeout(120_000);
  await playAFewStops(page);
  const nav = page.getByRole('navigation');
  const home = nav.getByRole('button', { name: 'Home', exact: true });
  expect(await rootPx(page)).toBe(16);
  const small = (await home.boundingBox())!;

  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(() => rootPx(page)).toBe(24);
  expect((await home.boundingBox())!.height).toBeCloseTo(small.height * 1.5, 0);

  // No screen spills over sideways.
  const count = await nav.getByRole('button').count();
  for (let i = 0; i < count; i++) {
    const button = nav.getByRole('button').nth(i);
    await button.click();
    await expect(button).toHaveAttribute('aria-current', 'page');
    const spill = await page.getByRole('main').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect.soft(spill, await button.innerText()).toBeLessThanOrEqual(0);
  }

  await nav.getByRole('button', { name: 'Impostazioni' }).click();
  await page.getByRole('radio', { name: 'Molto grande' }).click();
  await expect.poll(() => rootPx(page)).toBeCloseTo(31.2, 1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(() => rootPx(page)).toBeCloseTo(20.8, 1);
});
