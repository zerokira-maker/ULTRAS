import { expect, test, type Page } from '@playwright/test';
import { answerPending, CONTINUE, playAFewStops, pressContinue } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + name) }).click();

/** Level 0 tasks need a curva fan: stand in the curva, go to the next match, drop by the hub. */
async function liveTheCurva(page: Page): Promise<void> {
  await goTo(page, 'Carriera');
  await page.getByRole('radio', { name: 'Lato della curva' }).click();
  const hub = page.getByRole('button', { name: 'Passa in sede' });
  if (await hub.isEnabled()) await hub.click();
  const next = page.getByTestId('match-plans').locator('li').first().locator('button[aria-pressed]');
  if ((await next.count()) > 0 && (await next.getAttribute('aria-pressed')) === 'false') await next.click();
}

/** Plays until a task is open, then shows its message in the inbox. */
async function openTaskMessage(page: Page): Promise<void> {
  await playAFewStops(page);
  // Still to be taken in hand: among the things to do now, at the top of the home.
  const tasks = page.getByTestId('todo').locator('li[data-kind="task"]');
  for (let i = 0; i < 40; i++) {
    await goTo(page, 'Home');
    await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();
    if ((await tasks.count()) > 0) break;
    await liveTheCurva(page);
    await answerPending(page);
    await pressContinue(page);
  }
  await tasks.first().getByRole('button').click();
  await expect(page.getByTestId('task-panel')).toBeVisible();
}

test('the name of who assigned a task opens their profile, and Back returns to the message', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openTaskMessage(page);
  const panel = page.locator('[aria-labelledby="inbox-title"] article');
  const title = await panel.getByRole('heading', { level: 2 }).innerText();
  const link = page.getByTestId('task-facts').getByRole('link');
  const name = await link.innerText();

  // Yellow and underlined, and taller to the touch than the line it sits in.
  await expect(link).toHaveCSS('color', 'rgb(240, 192, 64)');
  await expect(link).toHaveCSS('text-decoration-line', 'underline');
  const box = (await link.boundingBox())!;
  const hitAbove = await link.evaluate((el, y) => {
    const r = el.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, y) === el;
  }, box.y - 8);
  expect(hitAbove).toBe(true);

  await link.click();
  // The card itself is on screen, not just the members list above it.
  await expect(page.getByTestId('member-profile').getByRole('heading', { level: 2 })).toHaveText(name);
  await expect(page.getByTestId('member-profile').getByRole('heading', { level: 2 })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Torna al messaggio' })).toBeFocused();
  await expect(page.getByRole('button', { name: CONTINUE })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(title);

  // Reached with the arrows alone (controller and keyboard), then the visible button for touch.
  await page.locator('[aria-labelledby="inbox-title"] li button[aria-current="true"]').click();
  const focused = panel.locator('a:focus');
  for (const key of ['ArrowRight', 'ArrowUp']) {
    await page.keyboard.press(key);
    if ((await focused.count()) > 0) break;
  }
  await expect(focused).toHaveText(name);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('member-profile')).toContainText(name);
  await page.getByRole('button', { name: 'Torna al messaggio' }).click();
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(title);
  await expect(page.getByTestId('message-body').getByRole('link', { name }).first()).toBeVisible();
});
