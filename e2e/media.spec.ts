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
  /** The protagonist leads the group with most respect; otherwise he stays who he is. */
  leads: boolean;
  /** A communications crisis of that group, begun today. */
  crisis?: boolean;
}

/** Nothing published yet, and a fine of today to answer. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function withMedia({ leads, crisis = false }: Edit): Buffer {
  const save = JSON.parse(exported);
  const world = save.world;
  const us = world.followedClubId;
  const groups: any[] = world.fanbases[us].groupIds.map((id: string) => world.groups[id]);
  const mine = groups.reduce((a, b) => (b.stats.respect > a.stats.respect ? b : a));
  world.fanbases[us].hegemonGroupId = mine.id;
  world.clubs[us].sanctions = [{ id: 'e2e-fine', date: world.date, kind: 'fine', amount: 5000, matches: 0 }];
  const until = new Date(Date.parse(`${world.date}T00:00:00Z`) + 28 * 86_400_000).toISOString().slice(0, 10);
  Object.assign(world.media, {
    posts: [],
    statements: [],
    crisis: crisis ? { groupId: mine.id, since: world.date, until, postId: null } : null,
    crisisEndedOn: null,
  });
  if (leads) {
    const me = world.members[world.protagonistId];
    for (const id of mine.roles['group-leader'] ?? []) {
      world.members[id].roles = ['card-holder'];
      mine.roles['card-holder'].push(id);
    }
    me.groupId = mine.id;
    me.career.affiliatedGroupId = mine.id;
    me.roles = ['group-leader'];
    me.joinedOn = '2015-01-01';
    me.status.respect = 95;
    mine.memberIds.push(me.id);
    mine.roles['group-leader'] = [me.id];
  }
  return Buffer.from(JSON.stringify(save));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function openMedia(page: Page, save: Buffer): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Carica partita' }).click();
  await page.getByTestId('import-file').setInputFiles({
    name: 'media.json',
    mimeType: 'application/json',
    buffer: save,
  });
  await expect(page.getByTestId('game-date')).toBeVisible();
  await goTo(page, 'Media');
  await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible();
  await expect(page.getByTestId('media-press')).toBeVisible();
}

const openTab = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).click();
const focused = (el: Locator) => el.evaluate((b) => b === document.activeElement);
/** Text of a card, one line per block. */
const linesOf = async (page: Page, id: string) =>
  (await page.locator(`#${id}-text`).innerText())
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return main.scrollWidth - main.clientWidth;
  });
  expect(overflow).toBe(0);
}

/** A missing text shows its key: "mediaUi.tab.news". */
async function expectNoRawKeys(page: Page): Promise<void> {
  const text = await page.getByRole('main').innerText();
  expect(text.match(/\b(?:mediaUi|social|statement|mediaMsg|news|error)\.[\w.-]+/g) ?? []).toEqual([]);
}

test('without a say: three tabs to read, no buttons to publish, one line on who decides', async ({
  page,
}) => {
  await openMedia(page, withMedia({ leads: false }));
  await expect(page.getByTestId('media-image')).toContainText(/\d+ su 100/);
  await expect(page.getByTestId('media-press').getByRole('listitem')).toHaveCount(6);
  await openTab(page, 'Su di noi');
  await expect(page.getByRole('radio', { name: 'Su di noi' })).toHaveAttribute('aria-checked', 'true');
  await openTab(page, 'Tutte');
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
  await page.screenshot({ path: 'test-results/media-news.png' });

  await openTab(page, 'Social');
  await expect(page.getByTestId('media-page')).toContainText('follower');
  await expect(page.getByTestId('media-page-who')).toContainText('social media manager');
  await expect(page.getByTestId('media-compose')).toHaveCount(0);
  await expectNoRawKeys(page);
  await expectNoOverflow(page);

  await openTab(page, 'Comunicati');
  await expect(page.getByTestId('media-statements-who')).toContainText('responsabile comunicazione');
  await expect(page.getByTestId('statement-compose')).toHaveCount(0);
  await expectNoRawKeys(page);
  await expectNoOverflow(page);

  // The tab is still there after a visit to another screen.
  await goTo(page, 'Classifiche');
  await goTo(page, 'Media');
  await expect(page.getByTestId('media-statements-who')).toBeVisible();
});

test('by keyboard only: the leader chooses a topic, reads the texts and publishes one', async ({ page }) => {
  await openMedia(page, withMedia({ leads: true }));
  await openTab(page, 'Social');
  /** With the arrows only, towards the target: the topics are a grid, and its order depends on what is open. */
  const moveTo = async (target: Locator) => {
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
  };
  const community = page.getByTestId('post-topic-community');
  await moveTo(community);
  await page.keyboard.press('Enter');
  await expect(community).toHaveAttribute('aria-checked', 'true');
  const options = page.getByTestId('post-options');
  await expect(options.getByRole('button')).toHaveCount(3);
  await expect(options.getByRole('button').first()).toContainText(/Rischio (basso|medio|alto)/);
  await page.screenshot({ path: 'test-results/media-social.png' });

  const card = page.getByTestId('post-tone-sober');
  await moveTo(card);
  const [text] = await linesOf(page, 'post-tone-sober');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  // Never by one press: Escape goes back to the card, with nothing published.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(card).toBeFocused();
  await expect(page.getByTestId('media-posts')).toHaveCount(0);

  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const post = page.getByTestId('media-posts').getByRole('listitem').first();
  await expect(post).toContainText(text!);
  await expect(post).toContainText('Sobrio');
  // The texts are gone until the next post: the focus stays among the topics, with the reason.
  await expect(options).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(page.getByTestId('media-compose').locator(':focus')).toHaveCount(1);
  await expect(page.getByTestId('media-compose')).toContainText(/Prossima data utile: \d/);
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
});

test('the leader answers a fine with a statement, and it can be read in full', async ({ page }) => {
  await openMedia(page, withMedia({ leads: true }));
  await openTab(page, 'Comunicati');
  const sanction = page.getByTestId('statement-subject-sanction');
  await sanction.click();
  await expect(sanction).toHaveAttribute('aria-checked', 'true');
  const options = page.getByTestId('statement-options');
  await expect(options.getByRole('button')).toHaveCount(3);
  await expect(page.getByTestId('statement-stance-hard')).toContainText('Rapporto con la società');
  await expectNoRawKeys(page);
  await expectNoOverflow(page);
  await page.screenshot({ path: 'test-results/media-statements.png' });

  const lines = await linesOf(page, 'statement-stance-firm');
  await page.getByTestId('statement-stance-firm').click();
  await expect(page.getByRole('dialog')).toContainText('non si può ritirare');
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  const issued = page.getByTestId('media-statements').getByRole('listitem').first();
  for (const line of lines) await expect(issued).toContainText(line);
  await expect(issued).toContainText('Linea ferma');
  await expect(options).toHaveCount(0);
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(page.getByTestId('statement-compose').locator(':focus')).toHaveCount(1);
});

test('a crisis stands above every tab and leads to its statement', async ({ page }) => {
  await openMedia(page, withMedia({ leads: true, crisis: true }));
  const banner = page.getByTestId('media-crisis');
  for (const tab of ['Notizie', 'Social', 'Comunicati', 'Notizie']) {
    await openTab(page, tab);
    await expect(banner).toContainText('Crisi di comunicazione');
  }
  await page.screenshot({ path: 'test-results/media-crisis.png' });
  await banner.getByRole('button', { name: 'Rispondi con un comunicato' }).click();
  const subject = page.getByTestId('statement-subject-crisis');
  await expect(subject).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(FOCUS_SETTLED);
  await expect(subject).toBeFocused();
  await expect(page.getByTestId('statement-options').getByRole('button')).toHaveCount(3);
});
