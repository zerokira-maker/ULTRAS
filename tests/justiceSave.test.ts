/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
/** Older careers go on with trials and security (M7, block 7): save v8 -> v9 through the real import; long runs. */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { v8ToV9 } from '@/save/migrations/v8-to-v9';
import type { SaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { arrestMember } from '@/sim/law/justice';
import { emptySecurity } from '@/sim/law/types';
import { getJusticeView } from '@/sim/law/views';
import { US } from './clubHelpers';
import { answerPending, realData } from './helpers';
import { checkTexts, isWorkingDay, justiceData, plainMembers, setup } from './justiceHelpers';
import { as } from './mediaHelpers';

const real = realData();

/** The world as the game wrote it before v9, with `arrests` cases of the protagonist never closed. */
function toV8(world: World, arrests = 0): any {
  const w = structuredClone(world) as any;
  delete w.law.trials;
  delete w.law.security;
  delete w.law.lastHomeSearch;
  const p = w.members[w.protagonistId];
  p.legalRecord = [
    { id: 'case-stop', kind: 'stop', openedOn: w.date, status: 'closed' },
    ...Array.from({ length: arrests }, (_, i) => ({ id: `case-${i}`, kind: 'arrest', openedOn: w.date, status: 'open' })),
  ];
  return w;
}

const load = async (world: any): Promise<World> =>
  (await importSaveFile(await exportSaveFile({ format: 'ultras-save', version: 8, world } as SaveFile))).world;

function advance(engine: GameEngine, days: number): void {
  for (let i = 0; i < days; i++) {
    while (answerPending(engine)) void 0;
    engine.advanceOneDay();
  }
}

describe('save v8 -> v9', () => {
  const engine = GameEngine.newGame(9, real, {}, { followedClubId: US });
  advance(engine, 60);
  const played = engine.exportWorld();

  it('a career gets the new state, nothing else moves, and it goes on', async () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThanOrEqual(9);
    const old = toV8(played);
    const world = await load(old);
    expect(world.law).toMatchObject({ trials: [], security: emptySecurity(), lastHomeSearch: null });
    expect(world.law.questore).toEqual(old.law.questore);
    expect(world.rngState).toEqual(old.rngState);
    expect(world.nextId).toBe(old.nextId);
    const after = GameEngine.fromWorld(world, real);
    getJusticeView(after.world as World, real);
    advance(after, 40);
    expect(after.world.law.security.groupId).not.toBeNull();
    checkTexts(after);
  }, 60_000);

  it('every arrest still open gets a trial on its own working day, and they all end', async () => {
    const world = await load(toV8(played, 3));
    const { trials } = world.law;
    expect(trials).toHaveLength(3);
    expect(new Set(trials.map((t) => t.nextOn)).size).toBe(3);
    for (const t of trials) {
      expect(t).toMatchObject({ memberId: world.protagonistId, charge: 'arrest', stage: 'investigation', lawyer: 'appointed' });
      expect(t.nextOn > world.date && isWorkingDay(t.nextOn)).toBe(true);
    }
    expect(trials.map((t) => t.recordId)).toEqual(['case-0', 'case-1', 'case-2']);
    const after = GameEngine.fromWorld(world, real);
    expect(getJusticeView(after.world as World, real).trials).toHaveLength(3);
    advance(after, 290);
    const own = (after.world.members[world.protagonistId] as any).legalRecord.filter((c: any) => /^case-\d$/.test(c.id));
    expect(own.map((c: any) => c.status)).toEqual(['closed', 'closed', 'closed']);
    expect(own.every((c: any) => c.outcome)).toBe(true);
    checkTexts(after);
  }, 120_000);

  it('is pure, and leaves alone a world that already has trials', () => {
    const old = toV8(played, 1);
    const copy = structuredClone(old);
    const once = v8ToV9.migrate(old) as any;
    expect(old).toEqual(copy);
    expect(v8ToV9.migrate(old)).toEqual(once);
    expect(v8ToV9.migrate(once)).toEqual(once);
  });
});

describe('long runs', () => {
  /** A group always in trouble: arrests every month, somebody ready to talk. */
  const hot = justiceData({}, (d) => {
    d.balance.justice.informer.monthlyChance = 0.8;
    d.balance.justice.informer.restDays = 30;
    d.balance.justice.homeSearch = structuredClone(real.balance.justice.homeSearch);
    d.balance.justice.trials.min = real.balance.justice.trials.min;
    d.balance.justice.trials.max = real.balance.justice.trials.max;
  });

  function play(days: number): GameEngine {
    const ctx = setup(hot, 21);
    const { group } = as(ctx, 'group-leader');
    const engine = GameEngine.fromWorld(ctx.world, hot);
    const { ctx: live } = engine as any;
    for (let i = 0; i < days; i++) {
      while (answerPending(engine)) void 0;
      const g = live.world.groups[group.id];
      if (i % 30 === 5) {
        g.stats.heat = 90;
        const m = plainMembers(live, g)[i % 7];
        if (m) arrestMember(live, m.id, () => 0.999);
      }
      if (i % 90 === 40) arrestMember(live, live.world.protagonistId, () => 0.999);
      engine.advanceOneDay();
    }
    return engine;
  }

  it('same seed, same career; trials, informers and verdicts keep turning over', () => {
    const [a, b] = [play(300), play(300)];
    expect(a.exportWorld()).toEqual(b.exportWorld());
    const { law } = a.world;
    const closed = law.trials.filter((t) => t.stage === 'closed');
    expect(closed.length).toBeGreaterThan(3);
    expect(closed.length).toBeLessThanOrEqual(real.balance.justice.trials.kept);
    expect(law.trials.every((t) => t.stage === 'closed' || t.nextOn >= a.world.date)).toBe(true);
    expect(law.security.suspicion).toBeGreaterThanOrEqual(0);
    checkTexts(a);
  }, 120_000);
});
