/** Feedback of the interface (sez. 26.2): nothing gets in the way of clicks, keys and focus; headers stay; changes are true. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { CONTINUE, answerPending, pressContinue, simulateToday } from './helpers';

const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true });
const focusVisible = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (el === null || el === document.body) return false;
    // The ring of the focus, not a border that is always there.
    const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(el);
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--focus)';
    const ring = getComputedStyle(probe).color;
    probe.remove();
    return outlineStyle === 'solid' && parseFloat(outlineWidth) >= 3 && outlineColor === ring;
  });

async function newGame(page: Page, prefs: Record<string, string> = {}): Promise<void> {
  await page.addInitScript((p) => {
    if (!localStorage.getItem('ultras.prefs')) localStorage.setItem('ultras.prefs', JSON.stringify(p));
  }, prefs);
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByLabel('Seed').fill('12345');
  await page.getByTestId('club-list').getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Inizia' }).click();
  await expect(page.getByTestId('game-date')).toBeVisible();
}

const plusDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** A new game, changed in its file and opened again. */
/* eslint-disable @typescript-eslint/no-explicit-any */
async function openEdited(page: Page, edit: (world: any, me: any) => void): Promise<void> {
  await newGame(page);
  await nav(page, 'Salvataggi').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  const save = JSON.parse(gunzipSync(readFileSync(await (await download).path())).toString('utf8'));
  edit(save.world, save.world.members[save.world.protagonistId]);
  const buffer = Buffer.from(JSON.stringify(save));
  await page.getByTestId('import-file').setInputFiles({ name: 'edited.json', mimeType: 'application/json', buffer });
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();
}
/* eslint-enable @typescript-eslint/no-explicit-any */

test('clicks and keys arrive while a screen is still opening', async ({ page }) => {
  await newGame(page);
  // The densest tables open at once (interface.json, `still`). All in the same moment: every screen is opened over one that has not finished to open.
  const titles = await page.evaluate(async () => {
    const button = (name: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('[role=navigation] button')].find((b) => b.innerText.trim() === name)!;
    const seen: string[] = [];
    for (const name of ['Classifiche', 'Profilo', 'Curva', 'Impostazioni']) {
      button(name).click();
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      seen.push(`${document.querySelector('[aria-current=page]')?.textContent}:${document.getAnimations().length > 0}`);
    }
    return seen;
  });
  expect(titles).toEqual(['Classifiche:false', 'Profilo:true', 'Curva:true', 'Impostazioni:true']);
  // A control of a screen that is opening, then a key.
  const pressed = await page.evaluate(async () => {
    const large = [...document.querySelectorAll<HTMLButtonElement>('main button')].find((b) => b.innerText === 'Grande')!;
    large.click();
    await new Promise((r) => setTimeout(r, 30));
    return large.getAttribute('aria-checked');
  });
  expect(pressed).toBe('true');
  await nav(page, 'Home').click({ force: true });
  await page.keyboard.press('i');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
});

for (const textScale of ['normal', 'xlarge']) {
  test(`the header of a table is in sight at its end (${textScale})`, async ({ page }) => {
    await newGame(page, { textScale });
    for (const [screen, table] of [['Classifiche', 'standings-table'], ['Membri', 'members-table'], ['Scheda club', 'footballers-table']] as const) {
      await nav(page, screen).click();
      const last = page.getByTestId(table).locator('tbody tr').last();
      // As the focus does when it gets there.
      await last.evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
      await expect(last).toBeInViewport();
      // The header is what is really drawn there: nothing over it, and it hides the rows below.
      const onTop = await page.getByTestId(table).evaluate((el) => {
        const r = el.querySelector('thead')!.querySelector('th')!.getBoundingClientRect();
        const box = el.parentElement!.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, r.top + r.height / 2);
        return r.top >= 0 && r.bottom <= innerHeight && hit != null && hit.closest('thead') !== null;
      });
      expect(onTop, screen).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
}

test('sorting keeps the focus, says the order, and works with the keyboard alone', async ({ page }) => {
  await newGame(page);
  await nav(page, 'Classifiche').click();
  const header = page.getByRole('columnheader', { name: 'Ordina per Gol fatti' });
  await expect(header).toHaveAttribute('aria-sort', 'none');
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await page.keyboard.press('Enter');
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect(header.getByRole('button')).toBeFocused();
  expect(await focusVisible(page)).toBe(true);
});

test('changes: right way, right colour, none when a game is opened', async ({ page }) => {
  await newGame(page);
  await expect(page.getByTestId('change')).toHaveCount(0);
  const money = async () => Number((await page.getByTestId('personal-money').innerText()).replace(/[^\d-]/g, ''));
  const mark = page.locator('span:has(> [data-testid="personal-money"]) > [data-testid="change"]');
  let seen = 0;
  for (let i = 0; i < 40 && seen === 0; i++) {
    await answerPending(page);
    // The count of what the answer cost takes a moment, and so does the next one.
    await page.waitForTimeout(800);
    const before = await money();
    await pressContinue(page);
    await page.waitForTimeout(800);
    const delta = (await money()) - before;
    if (delta === 0) {
      await expect(mark).toHaveCount(0);
      continue;
    }
    seen = delta;
    await expect(mark).toHaveAttribute('data-tone', delta > 0 ? 'better' : 'worse');
    await expect(mark).toContainText(delta > 0 ? '▲' : '▼');
    expect(Number((await mark.innerText()).split('\n')[0]?.replace(/[^\d-]/g, ''))).toBe(delta);
  }
  expect(seen).not.toBe(0);
  // The same game again from a save: nothing has changed since.
  await nav(page, 'Salvataggi').click();
  await page.getByTestId('save-slot').first().getByRole('button', { name: 'Carica' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Riepilogo' })).toBeVisible();
  await expect(page.getByTestId('change')).toHaveCount(0);
  await expect(page.getByTestId('notice')).toHaveCount(0);
  await nav(page, 'Profilo').click();
  await expect(page.getByTestId('change')).toHaveCount(0);
});

test('the cash of another group is not a change of ours', async ({ page }) => {
  await openEdited(page, (world, me) => {
    const [from, to] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
    me.groupId = from.id;
    me.career.affiliatedGroupId = from.id;
    me.roles = ['card-holder'];
    from.memberIds.push(me.id);
    from.roles['card-holder'] = [...(from.roles['card-holder'] ?? []), me.id];
    from.treasury = 5000;
    to.treasury = 1200;
    const messageId = 'e2e-split';
    const params = { group: from.name, newGroup: to.name };
    world.inbox.push({ id: messageId, date: world.date, kind: 'group', titleKey: 'inbox.group.splitOffer.title', bodyKey: 'inbox.group.splitOffer.body', params, important: true, read: true });
    me.career.splitOffer = { fromGroupId: from.id, toGroupId: to.id, factionId: 'e2e', asLeader: false, expiresOn: plusDays(world.date, 9), messageId };
  });
  await expect(page.getByTestId('treasury')).toContainText('5000');
  await page.getByRole('button', { name: CONTINUE }).click();
  // Looked at in every frame: a wrong one would not last long.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { __sums: seen });
    const look = () => {
      const sum = document.querySelector('[data-testid="treasury"]')?.parentElement?.textContent ?? '';
      if (seen.at(-1) !== sum) seen.push(sum);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByTestId('split-offer').getByRole('button').first().click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Conferma' });
  if (await confirm.count()) await confirm.click();
  await expect(page.getByTestId('treasury')).toContainText('1200');
  await page.waitForTimeout(800);
  const sums = await page.evaluate(() => (window as unknown as { __sums: string[] }).__sums);
  expect(sums.map((x) => x.replace(/\D/g, ''))).toEqual(['5000', '1200']);
});

test('Continue keeps the focus and says what comes next; the notice never takes it', async ({ page }) => {
  await newGame(page);
  const button = page.getByRole('button', { name: CONTINUE });
  const note = page.getByTestId('continue-note');
  const notice = page.getByTestId('notice');
  let noticed = false;
  for (let i = 0; i < 12; i++) {
    await answerPending(page);
    await simulateToday(page);
    await expect(note).not.toHaveAttribute('data-state', 'decide');
    await expect(note).not.toBeEmpty();
    // The arrows alone reach Continue from the menu.
    if (!(await button.evaluate((el) => el === document.activeElement))) {
      await nav(page, 'Home').click();
      await page.keyboard.press('ArrowUp');
    }
    await expect(button).toBeFocused();
    const before = await page.getByTestId('game-date').innerText();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('game-date')).not.toHaveText(before);
    await expect(button).toBeFocused();
    expect(await focusVisible(page)).toBe(true);
    if (!noticed && (await notice.count()) > 0) {
      noticed = true;
      const hide = notice.getByRole('button', { name: 'Nascondi' });
      await page.keyboard.press('ArrowDown');
      await expect(notice.getByRole('button', { name: 'Apri' })).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(hide).toBeFocused();
      // Somebody is on it: it waits.
      await page.waitForTimeout(9_000);
      await expect(notice).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(notice).toHaveCount(0);
      await expect.poll(() => focusVisible(page)).toBe(true);
    }
  }
  expect(noticed).toBe(true);
});

test('on the day of a match, Continue still shows whether it has the focus', async ({ page }) => {
  await newGame(page);
  const button = page.getByRole('button', { name: CONTINUE });
  for (let i = 0; i < 40 && (await button.getAttribute('data-state')) !== 'match'; i++) {
    await answerPending(page);
    if ((await button.getAttribute('data-state')) !== 'match') await pressContinue(page);
  }
  await expect(button).toHaveAttribute('data-state', 'match');
  await nav(page, 'Home').click();
  await page.keyboard.press('ArrowUp');
  await expect(button).toBeFocused();
  expect(await focusVisible(page)).toBe(true);
  await page.keyboard.press('ArrowDown');
  await expect(button).not.toBeFocused();
  expect(await button.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
});

test('the focus is not lost when the bar of a deadline goes away under it', async ({ page }) => {
  await openEdited(page, (world, me) => {
    const id = 'e2e-task';
    const dueOn = plusDays(world.date, 1);
    const text = { titleKey: 'task.carry-drum.title', params: { supervisor: 'Mario', due: dueOn } };
    world.agenda.unshift({ id: `${id}-a`, date: dueOn, kind: 'deadline', labelKey: text.titleKey, params: text.params, refId: id });
    world.inbox.push({ id: `${id}-m`, date: world.date, kind: 'task', bodyKey: 'task.carry-drum.body', important: true, read: true, refId: id, ...text });
    const task = { id, taskId: 'carry-drum', assignedBy: null, assignedOn: world.date, dueOn, approachId: null };
    me.career.tasks = [{ ...task, agendaId: `${id}-a`, messageId: `${id}-m` }];
  });
  const choose = page.getByTestId('deadline-bar').getByRole('button', { name: 'Scegli' });
  await expect(page.getByTestId('deadline-bar')).toContainText('Il tamburo');
  await expect(page.getByTestId('continue-note')).toContainText('Il tamburo');
  // From the menu, with the arrows.
  await nav(page, 'Home').click();
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 6 && !(await choose.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('ArrowUp');
  await expect(choose).toBeFocused();
  await page.keyboard.press('c');
  await expect(page.getByTestId('continue-note')).toHaveAttribute('data-state', 'decide');
  await expect(choose).toHaveCount(0);
  await expect.poll(() => focusVisible(page)).toBe(true);
  // And the arrows still move it.
  const from = await page.evaluate(() => document.activeElement?.textContent);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => document.activeElement?.textContent)).not.toBe(from);
});

test('the controller reaches the notice and opens it', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    Object.assign(window, { __pad: buttons });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  await newGame(page);
  const press = async (index: number) => {
    await page.evaluate((i) => ((window as unknown as { __pad: { pressed: boolean; value: number }[] }).__pad[i] = { pressed: true, value: 1 }), index);
    await page.waitForTimeout(60);
    await page.evaluate((i) => ((window as unknown as { __pad: { pressed: boolean; value: number }[] }).__pad[i] = { pressed: false, value: 0 }), index);
    await page.waitForTimeout(60);
  };
  const notice = page.getByTestId('notice');
  for (let i = 0; i < 12 && (await notice.count()) === 0; i++) {
    await answerPending(page);
    await pressContinue(page);
  }
  await expect(notice).toBeVisible();
  // pressContinue has left the focus on Continue: down to the notice, and A opens it.
  await press(13);
  await expect(notice.getByRole('button', { name: 'Apri' })).toBeFocused();
  expect(await focusVisible(page)).toBe(true);
  await press(0);
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
  await expect.poll(() => focusVisible(page)).toBe(true);
});

test('with reduced animations nothing moves and the changes are still there', async ({ page }) => {
  await newGame(page, { motion: 'reduced' });
  const moving = () => page.evaluate(() => document.getAnimations().length);
  for (const screen of ['Curva', 'Economia', 'Profilo', 'Home']) {
    await nav(page, screen).click();
    expect(await moving()).toBe(0);
  }
  // Every text the sum of the pocket goes through: with the count there would be many.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { __seen: seen });
    const look = () => {
      const text = document.querySelector('[data-testid="personal-money"]')?.textContent ?? '';
      if (seen.at(-1) !== text) seen.push(text);
      requestAnimationFrame(look);
    };
    look();
  });
  const mark = page.locator('span:has(> [data-testid="personal-money"]) > [data-testid="change"]');
  for (let i = 0; i < 40 && (await mark.count()) === 0; i++) {
    await answerPending(page);
    await page.waitForTimeout(100);
    await page.evaluate(() => ((window as unknown as { __seen: string[] }).__seen.length = 0));
    await pressContinue(page);
    expect(await moving()).toBe(0);
    await page.waitForTimeout(300);
  }
  await expect(mark).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.length)).toBe(2);
});
