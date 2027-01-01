import { expect, test, type Page } from '@playwright/test';
import { answerPending, asRole, CONTINUE, exportGame, moveTo, openSave, pressContinue, settled, simulateToday } from './helpers';

/** The boxes that explain the game, the tree of the roles, and what each role may do on match day. */
test.setTimeout(120_000);
let exported: string;
test.beforeAll(async ({ browser }) => {
  exported = await exportGame(browser);
});

const go = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
const node = (page: Page, name: string) => page.getByTestId('role-node').filter({ hasText: name });

test.describe('boxes', () => {
  test.use({ hasTouch: true });

  test('open with the mouse, the keys and a tap, and never change the screen', async ({ page }) => {
    await openSave(page, asRole(exported, 'social-media-manager'));
    await go(page, 'Profilo');
    const box = page.getByRole('tooltip');

    // Mouse: resting on the word is enough, leaving it closes.
    await page.getByRole('button', { name: 'Social media manager' }).hover();
    await expect(box).toContainText('Filma la curva');
    await expect(box).toContainText('Può solo proporre');
    await expect(box).toBeInViewport({ ratio: 1 });
    await page.mouse.move(2, 2);
    await expect(box).toHaveCount(0);

    // Keys: the arrows alone reach a word, Enter opens, Back closes the box and not the screen.
    const voice = page.getByRole('button', { name: 'Voce', exact: true });
    await moveTo(page, voice);
    await expect(voice).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(box).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(voice).toBeVisible();

    // Touch: a tap opens, a tap elsewhere closes.
    await voice.tap();
    await expect(box).toBeVisible();
    await page.getByText('ULTRAS', { exact: true }).tap();
    await expect(box).toHaveCount(0);
  });

  test('explain a hidden attribute without telling its value', async ({ page }) => {
    await openSave(page, asRole(exported, 'social-media-manager'));
    await go(page, 'Profilo');
    const honesty = page.getByRole('button', { name: 'Onestà', exact: true });
    await honesty.click();
    const box = page.getByRole('tooltip');
    await expect(box).toBeVisible();
    expect(await box.innerText()).not.toMatch(/\d/);
  });
});

test('the fixed words and the buttons explain themselves', async ({ page }) => {
  await openSave(page, asRole(exported, 'group-leader'));
  const box = page.getByRole('tooltip');
  const away = () => page.mouse.move(2, 2);

  // The titles of the boxes, by the mouse.
  await go(page, 'Carriera');
  for (const word of ['Abbonamento', 'Posto in curva', 'Sede', 'Obiettivi']) {
    await page.getByRole('main').getByRole('button', { name: word, exact: true }).hover();
    await expect(box).toHaveCount(1);
    await expect(box).toContainText(word);
    await expect(box).toBeInViewport({ ratio: 1 });
    await away();
    await expect(box).toHaveCount(0);
  }

  // A choice says what it means before it is pressed, and pressing it still chooses.
  const heart = page.getByRole('radio', { name: 'Cuore della curva' });
  await heart.hover();
  await expect(box).toContainText('dove si canta');
  await heart.click();
  await expect(heart).toBeChecked();
  await expect(box).toHaveCount(0);

  // A voice of the menu, and the heading of a column: resting explains, pressing opens or sorts.
  const table = page.getByRole('navigation').getByRole('button', { name: 'Classifiche', exact: true });
  await table.hover();
  await expect(box).toContainText('Classifiche');
  await table.click();
  const difference = page.getByRole('main').getByRole('button', { name: 'Differenza reti' }).first();
  await difference.hover();
  await expect(box).toContainText('Gol fatti meno gol subiti');
  await difference.click();
  await expect(page.getByRole('columnheader', { name: 'Differenza reti' })).toHaveAttribute(
    'aria-sort',
    /ending/,
  );
});

test('the key H explains where the focus is', async ({ page }) => {
  await openSave(page, asRole(exported, 'group-leader'));
  const box = page.getByRole('tooltip');
  const screen = page.getByRole('heading', { level: 1 });

  // A row that takes the focus as a whole: the word inside it.
  await go(page, 'Economia');
  const row = page.getByRole('main').getByRole('row').filter({ hasText: 'Quote' });
  await moveTo(page, row);
  await page.keyboard.press('h');
  await expect(box).toContainText('Quote');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(screen).toHaveText('Economia');

  // Nothing to say about the button itself: the screen.
  await go(page, 'Trasferte');
  await moveTo(page, page.getByRole('main').getByRole('radio').first());
  await page.keyboard.press('h');
  await expect(box).toContainText('Trasferte');
  await page.keyboard.press('Escape');

  // Continue stays where it is when the days go by: its box does not.
  const next = page.getByRole('button', { name: CONTINUE });
  await simulateToday(page);
  await next.focus();
  await page.keyboard.press('h');
  await expect(box).toContainText('Manda avanti i giorni');
  await page.keyboard.press('c');
  await expect(box).toHaveCount(0);
  await settled(page);

  // While writing it is a letter.
  await go(page, 'Membri');
  const search = page.getByRole('main').getByRole('searchbox');
  await search.click();
  await page.keyboard.press('h');
  await expect(search).toHaveValue('h');
  await expect(box).toHaveCount(0);
});

test('the tree says where he is, what is missing, and lets him apply', async ({ page }) => {
  const save = asRole(exported, 'materials-keeper', (world, me, group) => {
    me.career.roleHistory = [{ roleId: 'materials-keeper', from: '2024-01-01', to: null }];
    // A free office of the next level.
    for (const id of group.roles['hq-manager'] ?? [])
      world.members[id].roles = world.members[id].roles.filter((r: string) => r !== 'hq-manager');
    group.roles['hq-manager'] = [];
  });
  await openSave(page, save);
  await go(page, 'Carriera');
  await page.getByRole('radio', { name: 'Ruoli', exact: true }).click();
  await expect(page.getByTestId('role-node')).toHaveCount(36);
  await expect(node(page, 'Addetto materiale')).toHaveAttribute('data-state', 'held');
  await expect(node(page, 'Membro del direttivo')).toHaveAttribute('data-state', 'locked');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

  const detail = page.getByTestId('role-detail');
  await node(page, 'Membro del direttivo').click();
  await expect(detail.getByTestId('role-needs')).toContainText('✗');

  await node(page, 'Responsabile sede').click();
  // With the keys alone: the focus stays on the button while it changes.
  await moveTo(page, detail.getByRole('button', { name: /^Candidati/ }));
  await page.keyboard.press('Enter');
  await expect(node(page, 'Responsabile sede')).toHaveAttribute('data-state', 'applied');
  await expect(detail.getByRole('button', { name: /^Ritira/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(node(page, 'Responsabile sede')).toHaveAttribute('data-state', 'open');
});

// Friends of everybody, or of nobody: the two answers, as good as sure.
for (const trust of [100, -100])
  test(`the match plan says who is in charge, and he may offer once (${trust})`, async ({ page }) => {
    await openSave(
      page,
      asRole(exported, 'social-media-manager', (world, me, group) => {
        me.status.respect = trust > 0 ? 100 : 0;
        for (const id of group.memberIds)
          if (id !== me.id) world.relations[[id, me.id].sort().join('|')] = { value: trust, label: null };
      }),
    );
    await go(page, 'Piano partita');
    // Not his job and not his level: no button at all.
    const choreography = page.getByTestId('access-choreography');
    await expect(choreography).toContainText('Se ne occupa');
    await expect(choreography.getByRole('button')).toHaveCount(0);

    // The banners he can offer to see to, once the plan is open: one answer, whatever it is.
    const banners = page.getByTestId('others-banners');
    const offer = banners.getByRole('button', { name: 'Offriti di occupartene' });
    for (let i = 0; i < 20 && (await offer.count()) === 0; i++) {
      await answerPending(page);
      await pressContinue(page);
    }
    await answerPending(page);
    await offer.click();
    // In place of the button, and with the focus: one green line for a yes, a red box for a no.
    const answer = banners.locator('[data-answer]');
    await expect(answer).toHaveText(/^(Te ne occupi tu|Se ne occupa .+ ha detto di no, per questa partita\.)$/);
    await expect(answer).toBeFocused();
    await expect(answer).toBeInViewport();
    await expect(offer).toHaveCount(0);
    // A yes opens the panel of the part too, with who said it.
    if ((await answer.getAttribute('data-answer')) === 'granted')
      await expect(page.getByTestId('access-banners').last()).toHaveText(/^Te ne occupi tu.+ ha detto di sì, per questa partita\.$/);
    // Still there after leaving the screen.
    await go(page, 'Carriera');
    await go(page, 'Piano partita');
    await expect(answer).toBeVisible();
  });
