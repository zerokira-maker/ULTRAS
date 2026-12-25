/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
/** Older careers go on with media and social (M7, block 6): save v7 -> v8 through the real import. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { v7ToV8 } from '@/save/migrations/v7-to-v8';
import type { SaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { followedGroups } from '@/sim/curva/queries';
import { todaysMatch } from '@/sim/events/context';
import { expectedFollowers } from '@/sim/media/state';
import { getMedia, getNewsFeed } from '@/sim/media/views';
import { checkTexts } from './mediaHelpers';
import { answerPending, realData } from './helpers';

const real = realData();
const { outlets, pins } = real.world.outlets;

/** The world as the game wrote it before v8. `optional`: also without the fields of the first M7 blocks. */
function toV7(world: World, optional = false): any {
  const w = structuredClone(world) as any;
  delete w.media;
  for (const n of w.news) {
    delete n.outletId;
    delete n.tone;
  }
  delete w.flags['media.voice'];
  delete w.flags['media.page'];
  if (optional) for (const k of ['clubAffairs', 'curva', 'diplomacy', 'formerMembers']) delete w[k];
  return w;
}

const load = async (world: any): Promise<World> =>
  (await importSaveFile(await exportSaveFile({ format: 'ultras-save', version: 7, world } as SaveFile))).world;

function advance(engine: GameEngine, days: number): void {
  for (let i = 0; i < days; i++) {
    while (answerPending(engine)) void 0;
    engine.advanceOneDay();
  }
}

function check(world: World): void {
  const ids = outlets.map((o) => o.id);
  for (const n of world.news) {
    expect(ids).toContain(n.outletId);
    expect(n.tone).toBeNull();
    if (pins[n.bodyKey]) expect(n.outletId).toBe(pins[n.bodyKey]);
  }
  expect(world.media).toMatchObject({ posts: [], statements: [], crisis: null, crisisEndedOn: null });
  const groups = followedGroups(world);
  expect(Object.keys(world.media.social).sort()).toEqual(groups.map((g) => g.id).sort());
  for (const g of groups) expect(world.media.social[g.id]!.followers).toBe(Math.round(expectedFollowers(real, g)));
}

function goesOn(world: World, days = 30): GameEngine {
  const engine = GameEngine.fromWorld(world, real);
  expect(getMedia(engine.world as World, real).group).not.toBeNull();
  expect(getNewsFeed(engine.world as World, real).every((n) => n.outlet !== '')).toBe(true);
  advance(engine, days);
  checkTexts(engine);
  getMedia(engine.world as World, real);
  return engine;
}

describe('save v7 -> v8', () => {
  const engine = GameEngine.newGame(9, real);
  advance(engine, 95);
  const played = engine.exportWorld();

  it('a career of three months gets outlets and pages, and goes on', async () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThanOrEqual(8);
    const old = toV7(played);
    expect(old.news.length).toBeGreaterThan(5);
    const world = await load(old);
    check(world);
    expect(world.rngState).toEqual(old.rngState);
    expect(world.nextId).toBe(old.nextId);
    const after = goesOn(world);
    expect(after.world.media.posts.length).toBeGreaterThan(0);
    const media = after.world.media.social;
    expect(Object.values(media).every((p) => p.history.length === 1)).toBe(true);
  }, 60_000);

  it('also without the fields added by the first blocks of M7', async () => {
    const world = await load(toV7(played, true));
    check(world);
    goesOn(world);
  }, 60_000);

  it('is deterministic, leaves its input alone and changes nothing the second time', () => {
    const old = toV7(played);
    const copy = structuredClone(old);
    const once = v7ToV8.migrate(old);
    expect(old).toEqual(copy);
    expect(v7ToV8.migrate(old)).toEqual(once);
    expect(v7ToV8.migrate(once)).toEqual(once);
    // A world already with tones keeps them.
    expect(v7ToV8.migrate(played as any)).toEqual(played);
  });

  it('saved during a match: the match ends and the career goes on', async () => {
    const live = GameEngine.fromWorld(played, real);
    for (let i = 0; i < 40; i++) {
      while (answerPending(live)) void 0;
      if (todaysMatch(live.world as World, real)?.played === false) break;
      live.advanceOneDay();
    }
    expect(live.dispatch({ type: 'startLiveMatch', matchId: todaysMatch(live.world as World, real)!.matchId })).toEqual({ ok: true });
    live.dispatch({ type: 'advanceLiveMatch', minutes: 20 });
    expect(live.world.liveMatch).not.toBeNull();
    const world = await load(toV7(live.exportWorld()));
    check(world);
    expect(world.liveMatch).toEqual(live.world.liveMatch);
    const engine2 = GameEngine.fromWorld(world, real);
    expect(engine2.dispatch({ type: 'finishLiveMatch' })).toEqual({ ok: true });
    expect(engine2.world.liveMatch).toBeNull();
    advance(engine2, 30);
    checkTexts(engine2);
  }, 60_000);
});

const DIR = join(process.cwd(), 'prove.local');
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => /^blocco5-.*\.ultras\.json\.gz$/.test(f)) : [];

describe.skipIf(files.length === 0)('the saves of block 5', () => {
  it.each(files)('%s', async (file) => {
    const { world, version } = await importSaveFile(new Uint8Array(readFileSync(join(DIR, file))));
    expect(version).toBe(CURRENT_SAVE_VERSION);
    check(world);
    goesOn(world);
  }, 60_000);
});
