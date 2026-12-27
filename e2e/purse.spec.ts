import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** One game for the whole file: every test starts from its own edit of it. */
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

/** The protagonist with this much in his pocket, fit, free today; a member of the strongest group if asked. */
function withMoney(money: number, member: boolean): Buffer {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const save = JSON.parse(exported);
  const world = save.world;
  const me = world.members[world.protagonistId];
  if (member) {
    const groups: any[] = world.fanbases[world.followedClubId].groupIds.map((id: string) => world.groups[id]);
    const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = ['card-holder'];
    mine.memberIds.push(me.id);
    mine.roles['card-holder'] = [...(mine.roles['card-holder'] ?? []), me.id];
    Object.assign(mine, { treasury: 1000, legalFund: 100 });
  }
  me.personalMoney = money;
  me.purse = { months: [], seasons: [], jobs: [], settled: [] };
  me.attributes.physique = 15;
  me.status.injuryUntil = null;
  me.career.matchPlan = {};
  me.career.seasonTicketSeason = null;
  // No match today: nobody looks for an odd job then.
  world.agenda = world.agenda.filter((a: any) => a.kind !== 'match' || a.date !== world.date);
  return Buffer.from(JSON.stringify(save));
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

async function open(page: Page, buffer: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer });
}

const focused = (el: Locator) => el.evaluate((b) => b === document.activeElement);

/** With the arrows only, towards the target. */
async function moveTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await focused(target)); i++) {
    const key = await target.evaluate((el) => {
      // Out of the menu first.
      if (!document.activeElement!.closest('main')) return 'ArrowRight';
      const to = el.getBoundingClientRect();
      const from = document.activeElement!.getBoundingClientRect();
      if (to.top >= from.bottom) return 'ArrowDown';
      if (to.bottom <= from.top) return 'ArrowUp';
      return to.left > from.left ? 'ArrowRight' : 'ArrowLeft';
    });
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

/** Nothing wider than its box, no text missing (it would show its key). */
async function expectTidy(page: Page): Promise<void> {
  const wide = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return main.scrollWidth - main.clientWidth;
  });
  expect(wide).toBe(0);
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:purseUi|profile|economyUi|error)\.[\w.-]+|[{}]|undefined|NaN/g) ?? []).toEqual([]);
}

test('a member gives to both funds and takes an odd job with the arrows only', async ({ page }) => {
  await open(page, withMoney(300, true));
  await goTo(page, 'Profilo');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('radio', { name: 'Soldi' }).click();
  await expect(page.getByTestId('purse-pocket')).toContainText('300');
  await expect(page.getByTestId('purse-give-left')).toContainText('100');

  const give = page.getByTestId('give-treasury').getByRole('button', { name: /50/ });
  await moveTo(page, give);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('purse-pocket')).toContainText('250');
  await expect(page.getByTestId('purse-give-left')).toContainText('50');
  // The button stays where it is, with the focus on it.
  await expect(give).toBeFocused();
  const fund = page.getByTestId('give-legalFund').getByRole('button', { name: /50/ });
  await moveTo(page, fund);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('purse-pocket')).toContainText('200');
  await expect(fund).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('purse-give')).toContainText('Oltre quello che puoi dare questo mese.');
  await expect(page.getByTestId('purse-book-months')).toContainText('Versati al gruppo');

  const job = page.getByTestId('purse-jobs').getByRole('button').first();
  await moveTo(page, job);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('purse-book-months')).toContainText('Lavoretti');
  await expect(job).toHaveAttribute('aria-disabled', 'true');
  await expect(job).toBeFocused();
  await expect(page.getByTestId('purse-jobs')).toContainText('Il prossimo non prima');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/purse-member.png', fullPage: true });

  await goTo(page, 'Economia');
  await expect(page.getByTestId('economy-cash')).toContainText('1050');
  await expect(page.getByTestId('economy-legal-fund')).toContainText('150');
  await expect(page.getByTestId('book-months')).toContainText('Versati da te');
});

test('who is in no group only has his register and the odd jobs, in English too', async ({ page }) => {
  await open(page, withMoney(900, false));
  await goTo(page, 'Impostazioni');
  await page.getByRole('radio', { name: 'English' }).click();
  await goTo(page, 'Profile');
  await page.getByRole('radio', { name: 'Money' }).click();
  await expect(page.getByTestId('purse-give')).toContainText('You are not a member of a group.');
  await expect(page.getByTestId('purse-give').getByRole('button')).toHaveCount(0);
  const job = page.getByTestId('purse-jobs').getByRole('button').first();
  await expect(job).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('purse-jobs')).toContainText('you have enough in your pocket');
  await expect(page.getByRole('main')).toContainText('No movements yet.');
  await expectTidy(page);
  await page.screenshot({ path: 'test-results/purse-english.png', fullPage: true });
});
