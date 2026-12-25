import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** Longer than the delay after which the navigation library restores a focus it thinks lost (300 ms). */
const FOCUS_SETTLED = 600;

/** One game for the whole file: every test imports its own edit of it. */
let exported = '';

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await browser.newPage();
  await playAFewStops(page);
  await goTo(page, 'Salvataggi');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta file' }).click();
  exported = gunzipSync(readFileSync(await (await download).path())).toString('utf8');
  await page.close();
});

interface Edit {
  /** Role of the protagonist in the group with most respect; null: he stays who he is, outside. */
  role: 'group-leader' | 'card-holder' | null;
  /** Days to the next date of his own trial and of the one of a member; null: no trial. */
  own?: number | null;
  member?: number | null;
}

/** Money for a trusted lawyer in the legal fund, and strong suspicion in the group. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withTrials({ role, own = null, member = null }: Edit): Buffer {
  const save = JSON.parse(exported);
  const world = save.world;
  const us = world.followedClubId;
  const me = world.members[world.protagonistId];
  const groups: any[] = world.fanbases[us].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  world.fanbases[us].hegemonGroupId = mine.id;
  const accused = world.members[mine.memberIds.find((id: string) => id !== me.id)];
  if (role) {
    if (role === 'group-leader')
      for (const id of mine.roles['group-leader'] ?? []) {
        world.members[id].roles = ['card-holder'];
        mine.roles['card-holder'].push(id);
      }
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = [role];
    me.joinedOn = '2015-01-01';
    me.status.respect = 95;
    mine.memberIds.push(me.id);
    mine.roles[role] = role === 'group-leader' ? [me.id] : [...(mine.roles[role] ?? []), me.id];
  }
  me.personalMoney = 1000;
  mine.legalFund = 500;
  mine.treasury = 3000;
  const inDays = (days: number) =>
    new Date(Date.parse(`${world.date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const trial = (id: string, who: any, charge: string, days: number) => ({
    id,
    memberId: who.id,
    name: `${who.firstName} ${who.lastName}`,
    charge,
    openedOn: world.date,
    stage: 'investigation',
    nextOn: inDays(days),
    lawyer: 'appointed',
    paid: 0,
    paidByFund: 0,
    odds: 0,
    outcome: null,
    fine: 0,
    months: 0,
    neglected: false,
    recordId: null,
  });
  world.law.trials = [
    ...(member === null ? [] : [trial('e2e-member', accused, 'arrest', member)]),
    ...(own === null ? [] : [trial('e2e-own', me, 'stop', own)]),
  ];
  world.law.security = {
    groupId: mine.id,
    informer: null,
    lastInformerEnd: null,
    suspicion: 80,
    check: null,
    lastCheckOn: null,
    suspect: null,
    fed: null,
    expelled: [],
  };
  return Buffer.from(JSON.stringify(save));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function openJustice(page: Page, save: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({
    name: 'justice.json',
    mimeType: 'application/json',
    buffer: save,
  });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Questura');
  await expect(page.getByRole('heading', { name: 'Questura e giustizia', level: 1 })).toBeVisible();
  await expect(page.getByTestId('justice-protagonist')).toBeVisible();
}

const tab = (page: Page, name: string | RegExp) =>
  page.getByRole('radiogroup', { name: 'Sezioni di questura e giustizia' }).getByRole('radio', { name });
const focused = (el: Locator) => el.evaluate((b) => b === document.activeElement);

/** With the arrows only, towards the target. */
async function moveTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 12 && !(await focused(target)); i++) {
    const key = await target.evaluate((el) => {
      const to = el.getBoundingClientRect();
      const from = document.activeElement!.getBoundingClientRect();
      if (to.top >= from.bottom) return 'ArrowDown';
      if (to.bottom <= from.top) return 'ArrowUp';
      return to.left > from.left ? 'ArrowRight' : 'ArrowLeft';
    });
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ ratio: 0.95 });
}

async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return main.scrollWidth - main.clientWidth;
  });
  expect(overflow).toBe(0);
}

/** A missing text shows its key: "justiceUi.tab.trials". */
async function expectNoRawKeys(page: Page): Promise<void> {
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:justiceUi|justice|law|error)\.[\w.-]+/g) ?? []).toEqual([]);
}

test('outside the groups and with a clean record: two tabs to read, nothing to decide', async ({ page }) => {
  await openJustice(page, withTrials({ role: null }));
  await expect(page.getByTestId('justice-questore')).toContainText('Severità');
  await expect(tab(page, 'Gruppo')).toHaveCount(0);
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
  await page.screenshot({ path: 'test-results/justice-situation.png' });

  await tab(page, /^Processi$/).click();
  await expect(page.getByRole('main')).toContainText('Nessun processo aperto.');
  await expect(page.getByTestId('justice-lawyers')).toHaveCount(0);
  await expectNoRawKeys(page);
  await expectNoOverflow(page);

  // The tab is still there after a visit to another screen.
  await goTo(page, 'Classifiche');
  await goTo(page, 'Questura');
  await expect(tab(page, /^Processi$/)).toHaveAttribute('aria-checked', 'true');
});

test('by keyboard only: the leader hires a lawyer for his own trial', async ({ page }) => {
  await openJustice(page, withTrials({ role: 'group-leader', own: 40, member: 20 }));
  await moveTo(page, tab(page, /^Processi · 2 da decidere$/));
  await page.keyboard.press('Enter');
  const trials = page.getByTestId('justice-trials').getByRole('radio');
  await expect(trials).toHaveCount(2);
  // His own first, though the other date is closer.
  await expect(trials.first()).toContainText('denuncia dopo un fermo');
  await expect(trials.first()).toHaveAttribute('aria-checked', 'true');
  await expect(trials.first()).toContainText('tra 40 giorni');
  await expect(trials.first()).toContainText("avvocato d'ufficio");
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
  await page.screenshot({ path: 'test-results/justice-trials.png' });

  const trusted = page.getByTestId('lawyer-trusted');
  await expect(trusted).toContainText('Dalla cassa legale');
  await moveTo(page, trusted);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('avvocato di fiducia');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  // Never by one press: Escape goes back to the card, with nothing paid.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(trusted).toBeFocused();
  await expect(trusted).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(trusted).toHaveAttribute('aria-pressed', 'true');
  await expect(trusted).toContainText('Incaricato');
  await expect(trials.first()).toContainText('avvocato di fiducia');
  // Still on his trial, though the other one waits for a lawyer.
  await expect(trials.first()).toHaveAttribute('aria-checked', 'true');
  await expect(tab(page, /^Processi · 1 da decidere$/)).toBeVisible();
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(trusted).toBeFocused();
});

test('too close to the date the lawyers are there to read, with the reason said once', async ({ page }) => {
  await openJustice(page, withTrials({ role: null, own: 3 }));
  await tab(page, /^Processi$/).click();
  const trusted = page.getByTestId('lawyer-trusted');
  await expect(trusted).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('lawyer-renowned')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('justice-lawyers').getByText('Mancano troppo pochi giorni')).toHaveCount(1);
  // It can take the focus but does nothing: Playwright would wait for it to be enabled.
  await trusted.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectNoRawKeys(page);
});

test('a member without a say reads the trial of another and who chooses the lawyer', async ({ page }) => {
  await openJustice(page, withTrials({ role: 'card-holder', member: 20 }));
  await expect(tab(page, 'Gruppo')).toHaveCount(0);
  await tab(page, /^Processi$/).click();
  await expect(page.getByTestId('justice-trials').getByRole('radio')).toHaveCount(1);
  await expect(page.getByTestId('justice-lawyers-who')).toContainText('responsabile legale');
  await expect(page.getByTestId('lawyer-trusted')).toHaveCount(0);
  await expectNoRawKeys(page);
});

test('the leader starts a check and moves money to the legal fund', async ({ page }) => {
  await openJustice(page, withTrials({ role: 'group-leader' }));
  await tab(page, 'Gruppo').click();
  await expect(page.getByTestId('security-suspicion')).toContainText('Non è una prova');
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
  await page.screenshot({ path: 'test-results/justice-group.png' });

  const check = page.getByTestId('security-check');
  await check.getByRole('button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('coesione e morale');
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(check).toContainText('Verifica interna in corso');
  await expect(check.getByRole('button')).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(check).toBeFocused();

  const fund = page.getByTestId('fund-legal');
  await expect(fund).toHaveText(/^500\s€$/);
  const step = page.getByTestId('fund-250');
  await step.click();
  await expect(fund).toHaveText(/^750\s€$/);
  await expect(page.getByTestId('fund-treasury')).toHaveText(/^2750\s€$/);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(step).toBeFocused();
});
