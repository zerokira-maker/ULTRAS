import { createServer, type Server } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { extname, join, relative } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { playAFewStops } from './helpers';

/** Serves the built game, then a second version of it: same files, another build time, another main file. */
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const NEW_TIME = '2031-05-20T10:00:00.000Z';
const NEW_TEXT = /20 maggio 2031/;

let first: Map<string, Buffer>;
let second: Map<string, Buffer>;
let files: Map<string, Buffer>;
let server: Server;
let url: string;
/** The site does not answer: for the worker, `setOffline` changes nothing. */
let down = false;

function read(dir: string, root = dir): [string, Buffer][] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return read(path, root);
    return [[`/${relative(root, path).replaceAll('\\', '/')}`, readFileSync(path)] as [string, Buffer]];
  });
}

function nextVersion(from: Map<string, Buffer>): Map<string, Buffer> {
  const main = /assets\/(index-[\w-]+)\.js/.exec(String(from.get('/index.html')))![1]!;
  const next = new Map<string, Buffer>();
  for (const [path, body] of from) {
    if (path === `/assets/${main}.js`) {
      const text = String(body);
      const changed = text.replace(/20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/, NEW_TIME);
      expect(changed).not.toBe(text);
      next.set('/assets/index-second.js', Buffer.from(changed));
    } else if (path === '/index.html') next.set(path, Buffer.from(String(body).replaceAll(main, 'index-second')));
    else if (path === '/sw.js') {
      const text = String(body).replaceAll(main, 'index-second');
      const changed = text.replace(/(url:"index\.html",revision:")\w+|(revision:")\w+(",url:"index\.html")/, '$1$2second$3');
      expect(changed).not.toBe(text);
      next.set(path, Buffer.from(changed));
    } else next.set(path, body);
  }
  return next;
}

test.beforeAll(async () => {
  first = new Map(read('dist'));
  second = nextVersion(first);
  server = createServer((req, res) => {
    if (down) return void req.socket.destroy();
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const key = path === '/' ? '/index.html' : path;
    const body = files.get(key);
    res.writeHead(body ? 200 : 404, { 'content-type': TYPES[extname(key)] ?? 'text/plain', 'cache-control': 'no-cache' });
    res.end(body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const built = (page: Page) => page.getByTestId('build-time');

/** First visit, until the worker holds the whole game. */
async function visit(page: Page) {
  files = first;
  await page.goto(url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50));
  });
}

test('start menu: the new version loads by itself', async ({ page }) => {
  await visit(page);
  await expect(built(page)).toContainText('Ultimo aggiornamento');
  await expect(built(page)).not.toHaveText(NEW_TEXT);
  files = second;
  await page.goto(url);
  await expect(built(page)).toHaveText(NEW_TEXT, { timeout: 20_000 });
  await expect(page.getByTestId('update-cover')).toHaveCount(0);
  // Once is enough: no second reload.
  let loads = 0;
  page.on('load', () => (loads += 1));
  await page.waitForTimeout(3000);
  expect(loads).toBe(0);
});

test('offline the game opens with the version it has', async ({ page, context }) => {
  await visit(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Nuova partita' })).toBeVisible();
  await expect(page.getByTestId('update-cover')).toHaveCount(0);
});

test('during a game: nothing until the button, then the same game on the new version', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await browser.newPage({ baseURL: url });
  await visit(page);
  await playAFewStops(page);
  const date = await page.getByTestId('game-date').innerText();
  files = second;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()).then(() => undefined));
  const bar = page.getByTestId('update-bar');
  await expect(bar).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('game-date')).toHaveText(date);
  await page.screenshot({ path: 'test-results/update-bar.png' });
  const reloaded = page.waitForEvent('load');
  await bar.getByRole('button', { name: 'Salva e aggiorna' }).click();
  await reloaded;
  await expect(page.getByTestId('game-date')).toHaveText(date, { timeout: 20_000 });
  await expect(bar).toHaveCount(0);
  expect(await page.evaluate(() => [...document.scripts].map((s) => s.src).join())).toContain('index-second');
  // An ordinary reload goes to the menu as before.
  await page.reload();
  await expect(built(page)).toHaveText(NEW_TEXT);
  await page.screenshot({ path: 'test-results/update-menu.png' });
  await page.close();
});

test('from the Saves screen: the version, the check and the update', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await browser.newPage({ baseURL: url });
  await visit(page);
  await playAFewStops(page);
  const date = await page.getByTestId('game-date').innerText();
  await page.getByRole('navigation').getByRole('button', { name: /^Salvataggi/ }).click();
  const row = page.getByTestId('version-row');
  await expect(row).toContainText('Ultimo aggiornamento');
  const look = row.getByRole('button', { name: 'Cerca aggiornamenti' });
  await look.click();
  await expect(row).toContainText("Hai l'ultima versione.");
  await page.screenshot({ path: 'test-results/version-row.png' });
  down = true;
  await look.click();
  await expect(row).toContainText('Controllo non riuscito');
  down = false;
  files = second;
  await look.click();
  const now = row.getByRole('button', { name: 'Salva e aggiorna' });
  await expect(now).toBeVisible({ timeout: 20_000 });
  // One place is enough: no bar on this screen.
  await expect(page.getByTestId('update-bar')).toHaveCount(0);
  const reloaded = page.waitForEvent('load');
  await now.click();
  await reloaded;
  await expect(page.getByTestId('game-date')).toHaveText(date, { timeout: 20_000 });
  await page.getByRole('navigation').getByRole('button', { name: /^Salvataggi/ }).click();
  await expect(row).toHaveText(NEW_TEXT);
  await page.close();
});
