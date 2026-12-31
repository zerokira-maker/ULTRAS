import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import type { ProbeResult, ProbeScene } from './audioProbe';
import { playAsChantLeader, actionsIn } from './helpers';

// A button that cannot be pressed is found out at once, not when the time of the test is over.
test.use({ actionTimeout: 10_000 });

const root = fileURLToPath(new URL('..', import.meta.url));
const FULL = { general: 100, effects: 100, ambience: 100 };
const FIRST = { general: 60, effects: 70, ambience: 45 };
const SLICE = 0.02;

const mean = (x: number[], from: number, to: number) => {
  const part = x.slice(Math.round(from / SLICE), Math.round(to / SLICE));
  return part.reduce((a, b) => a + b, 0) / part.length;
};

test.describe('the sound, computed without playing it', () => {
  let code = '';
  test.beforeAll(async () => {
    const out = await build({
      root,
      configFile: false,
      logLevel: 'error',
      resolve: { alias: { '@': `${root}src` } },
      build: { write: false, minify: false, lib: { entry: `${root}e2e/audioProbe.ts`, formats: ['iife'], name: 'audioProbe' } },
    });
    const [first] = Array.isArray(out) ? out : [out];
    code = 'output' in first! ? first.output[0].code : '';
  });
  test.beforeEach(async ({ page }) => {
    await page.addScriptTag({ content: code });
  });
  const render = (page: Page, scene: ProbeScene): Promise<ProbeResult> =>
    page.evaluate((s) => (window as unknown as { probe: { render(x: ProbeScene): Promise<ProbeResult> } }).probe.render(s), scene);

  test('no distortion, even with everything together at full volume', async ({ page }) => {
    const all = { crowd: 1.25, roar: 1, whistles: 1, bpm: 120 };
    const blow = { what: 'referee', why: 'fullTime', blows: [0.24, 0.24, 0.9] } as const;
    const gasp = (from: 'ours' | 'theirs') => ({ what: 'gasp', from, strength: 1 }) as const;
    const scene = (volumes: typeof FULL): ProbeScene => ({
      seconds: 6,
      volumes,
      levels: [{ at: 0, ours: all, theirs: all }],
      sounds: [
        { at: 1, sound: blow },
        { at: 1.5, sound: gasp('ours') },
        { at: 1.5, sound: gasp('theirs') },
        { at: 4, sound: blow },
      ],
    });
    const loudest = await render(page, scene(FULL));
    console.log(`everything at 100: peak ${loudest.peak.toFixed(3)}`);
    expect(loudest.peak).toBeLessThan(0.99);

    // A real moment, a goal at the first volumes: the limiter has nothing to do, half the volume is half the sound.
    const goal = (general: number): ProbeScene => ({
      seconds: 5,
      volumes: { ...FIRST, general },
      levels: [{ at: 0, ours: { crowd: 0.8, roar: 0.3 }, theirs: { crowd: 0.4 } }, { at: 1.5, ours: { crowd: 0.8, roar: 1 }, theirs: { crowd: 0.1 } }],
    });
    const [normal, half] = [await render(page, goal(60)), await render(page, goal(30))];
    const [before, after] = [mean(normal.left, 0.8, 1.4), mean(normal.left, 2.5, 4.5)];
    console.log(`goal at the first volumes: peak ${normal.peak.toFixed(3)}, loudness ${before.toFixed(4)} -> ${after.toFixed(4)}`);
    expect(after).toBeGreaterThan(before * 1.8);
    expect(mean(half.left, 2.5, 4.5) / after).toBeCloseTo(0.5, 1);
    console.log('ms to compute each sound', JSON.stringify(await page.evaluate(() => (window as unknown as { probe: { cost: object } }).probe.cost)));
  });

  test('the crowd goes down while the referee whistles, and comes back', async ({ page }) => {
    const crowd = { crowd: 1 };
    const { left } = await render(page, {
      seconds: 5,
      volumes: { ...FULL, effects: 0 },
      levels: [{ at: 0, ours: crowd, theirs: crowd }],
      sounds: [{ at: 2, sound: { what: 'referee', why: 'penalty', blows: [0.6] } }],
    });
    const [before, during, after] = [mean(left, 1.2, 1.9), mean(left, 2.15, 2.55), mean(left, 3.8, 4.8)];
    console.log(`crowd ${before.toFixed(4)} -> ${during.toFixed(4)} -> ${after.toFixed(4)}`);
    expect(during).toBeLessThan(before * 0.6);
    expect(after).toBeGreaterThan(before * 0.75);
  });

  test('one, two or three blows can be told apart; an empty sector makes no sound; ours is on the left', async ({ page }) => {
    for (const blows of [[0.55], [0.24, 0.6], [0.24, 0.24, 0.9]]) {
      const { left } = await render(page, { seconds: 3, volumes: FULL, sounds: [{ at: 0.5, sound: { what: 'referee', why: 'start', blows } }] });
      // The gaps are longer than a slice; the rattle of the pea is not.
      const on = left.map((v) => v > Math.max(...left) * 0.1);
      expect(on.filter((x, i) => x && !on[i - 1])).toHaveLength(blows.length);
    }
    expect((await render(page, { seconds: 1, volumes: FULL })).peak).toBe(0);
    const { left, right } = await render(page, { seconds: 3, volumes: FULL, levels: [{ at: 0, ours: { crowd: 1 } }] });
    expect(mean(left, 1, 3)).toBeGreaterThan(mean(right, 1, 3) * 1.3);
  });
});

/** Writes down the audio contexts the game makes, and the sounds it starts. */
const spy = () => {
  const log = { contexts: [] as AudioContext[], starts: 0 };
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor(options?: AudioContextOptions) {
      super(options);
      log.contexts.push(this);
    }
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
    log.starts++;
    return start.apply(this, args);
  };
  Object.assign(window, { heard: log });
};
interface Heard {
  heard: { contexts: AudioContext[]; starts: number };
}
const audio = (page: Page) =>
  page.evaluate(() => {
    const { contexts, starts } = (window as unknown as Heard).heard;
    return { contexts: contexts.length, state: contexts[0]?.state ?? 'none', starts };
  });
const soundButton = (page: Page) => page.getByRole('switch', { name: /^Audio (acceso|spento)$/ });
const state = async (page: Page) => (await audio(page)).state;
const starts = async (page: Page) => (await audio(page)).starts;

test('in the game: only after a gesture, silent when the match waits, with M, in the menus and once it is over', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(spy);
  await playAsChantLeader(page);
  await expect.poll(() => state(page), { timeout: 15_000 }).toBe('running');
  // Six loops for the crowds, then the whistle of the start.
  await expect.poll(() => starts(page), { timeout: 15_000 }).toBeGreaterThan(6);
  expect((await audio(page)).contexts).toBe(1);

  const sound = soundButton(page);
  await expect(sound).toHaveText('Audio acceso');
  await page.keyboard.press('m');
  await expect(sound).toHaveText('Audio spento');
  await expect.poll(() => state(page)).toBe('suspended');
  const muted = await starts(page);
  await page.waitForTimeout(2500);
  expect(await starts(page)).toBe(muted);
  await sound.click();
  await expect(sound).toHaveText('Audio acceso');
  await expect.poll(() => state(page)).toBe('running');

  // A hidden tab: the match goes on, nobody hears it.
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  await expect.poll(() => state(page)).toBe('suspended');
  await hide(false);
  await expect.poll(() => state(page)).toBe('running');

  await page.getByRole('button', { name: 'Pausa' }).click();
  await expect.poll(() => state(page)).toBe('suspended');
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect.poll(() => state(page)).toBe('running');

  // An open menu holds the match and the sound; in a text the letter M is a letter.
  const panel = page.getByTestId('curva-panel');
  await panel.getByRole('button', { name: /^Striscione estemporaneo/ }).click();
  await panel.getByRole('textbox').click();
  await page.keyboard.type('mamma');
  await expect(sound).toHaveText('Audio acceso');
  await panel.getByRole('button', { name: 'Chiudi' }).click();
  await panel.getByRole('button', { name: /^Altri cori/ }).click();
  await expect.poll(() => state(page)).toBe('suspended');
  // A chant closes the menu and brings its drums.
  const before = await starts(page);
  await panel.getByRole('button', { name: /noto al/ }).and(page.locator(':enabled')).first().click();
  await expect.poll(() => state(page)).toBe('running');
  await expect.poll(() => starts(page), { timeout: 15_000 }).toBeGreaterThan(before + 6);

  // Away from the match nothing is left; the check of the settings names what it plays.
  await page.getByRole('navigation').getByRole('button', { name: /^Impostazioni/ }).click();
  await expect.poll(() => state(page)).toBe('suspended');
  const general = page.getByRole('group', { name: 'Volume generale' });
  await general.getByRole('button', { name: 'Abbassa: Volume generale' }).click();
  await expect(general).toContainText('55');
  await page.getByRole('button', { name: 'Prova', exact: true }).click();
  await expect(page.getByTestId('sound-check')).toContainText('L’arbitro', { timeout: 10_000 });
  expect(await state(page)).toBe('running');
  await page.getByRole('button', { name: 'Ferma', exact: true }).click();
  await expect.poll(() => state(page)).toBe('suspended');

  // The chronicle alone has the same sounds, though there is no pitch.
  await page.getByRole('radiogroup', { name: 'Come si segue' }).getByRole('radio', { name: 'Solo cronaca' }).click();
  await page.getByRole('button', { name: 'Torna alla partita' }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  const read = await starts(page);
  await page.getByRole('radio', { name: '4×' }).click();
  await expect.poll(() => starts(page), { timeout: 30_000 }).toBeGreaterThan(read);

  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  await expect.poll(() => state(page)).toBe('suspended');
  expect(errors).toEqual([]);
});

test('a match played to its end: it waits at half-time, three whistles, then the crowd goes home', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(spy);
  await playAsChantLeader(page);
  const board = page.getByTestId('scoreboard');
  const lines = page.getByTestId('chronicle').getByRole('listitem');
  // The fastest way through a whole match that is still being played.
  await page.getByRole('radio', { name: '4×' }).click();

  // Half-time: nothing moves, nothing is heard, the curva waits too; the button is ready for keyboard and controller.
  const second = page.getByRole('button', { name: 'Inizia secondo tempo' });
  await expect(second).toBeFocused({ timeout: 100_000 });
  await expect(board).toContainText('Intervallo');
  await expect(page.getByRole('button', { name: 'Pausa' })).toHaveCount(0);
  await expect(actionsIn(page.getByTestId('curva-panel')).and(page.getByRole('button', { disabled: false }))).toHaveCount(0);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe('suspended');
  const told = await lines.count();
  await page.waitForTimeout(1500);
  expect(await lines.count()).toBe(told);
  // Who looks at something else finds the match there.
  await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Torna alla partita' }).click();
  await expect(second).toBeFocused();
  await page.waitForTimeout(1500);
  expect(await lines.count()).toBe(told);
  await page.keyboard.press('Enter');
  await expect(board).toContainText('Secondo tempo');
  await expect(page.getByRole('button', { name: 'Pausa' })).toBeVisible();
  await page.getByRole('radio', { name: '4×' }).click();

  await expect(board).toContainText('Finale', { timeout: 100_000 });
  // The last sounds are still there, and end by themselves.
  expect(await state(page)).toBe('running');
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe('suspended');
});

test('without Web Audio the match is played in silence', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    delete (window as Partial<Window & typeof globalThis>).AudioContext;
  });
  await playAsChantLeader(page);
  const lines = page.getByTestId('chronicle').getByRole('listitem');
  await expect(lines.nth(2)).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('m');
  await expect(soundButton(page)).toHaveText('Audio spento');
  await page.getByRole('button', { name: 'Simula il resto' }).click();
  await expect(page.getByTestId('scoreboard')).toContainText('Finale', { timeout: 30_000 });
  expect(errors).toEqual([]);
});
