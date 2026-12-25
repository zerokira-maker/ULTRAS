/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
/** Older careers go on single and can still meet somebody (M7, block 8): save v9 -> v10 through the real import. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { v9ToV10 } from '@/save/migrations/v9-to-v10';
import { createSaveFile, type SaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { eventDef, prepareEvent } from '@/sim/events/engine';
import { getProtagonist } from '@/sim/members/people';
import { answerPending, realData, testContext } from './helpers';
import { daysBeforeMeeting, partnerIn, together } from './partnerHelpers';

const data = realData();

/** The world as the game wrote it before v10. */
function toV9(world: World): any {
  const w = structuredClone(world) as any;
  const life = w.members[w.protagonistId].personalLife;
  delete life.person;
  delete life.since;
  return w;
}
const load = async (version: number, world: any): Promise<World> =>
  (await importSaveFile(await exportSaveFile({ format: 'ultras-save', version, world } as SaveFile))).world;

function advance(engine: GameEngine, days: number): void {
  for (let i = 0; i < days; i++) {
    while (answerPending(engine)) void 0;
    engine.advanceOneDay();
  }
}

describe('save v9 -> v10', () => {
  it('a career goes on single, nothing else moves, and somebody can come along', async () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThanOrEqual(10);
    const engine = GameEngine.newGame(9, data, {}, {});
    advance(engine, daysBeforeMeeting(data));
    const old = toV9(engine.exportWorld());
    const world = await load(9, old);
    expect(partnerIn(world)).toEqual({ ...partnerIn(old), partner: 'none', person: null, since: null });
    // Through JSON, as a save is written: -0 becomes 0.
    expect(toV9(world)).toEqual(JSON.parse(JSON.stringify(old)));

    const ctx = testContext(data, 9);
    ctx.world = structuredClone(world);
    getProtagonist(ctx.world).age = 20;
    delete ctx.world.events.history['partner-meet'];
    expect(prepareEvent(ctx, eventDef(data, 'partner-meet')!)).not.toBeNull();

    const after = GameEngine.fromWorld(world, data);
    advance(after, 40);
    expect(after.world.date).toBe(addDays(old.date, 40));
  }, 60_000);

  it('is pure, and leaves alone a world that already has a couple', () => {
    const { world } = testContext(data, 2);
    together({ world }, 'married');
    const copy = structuredClone(world) as any;
    expect(v9ToV10.migrate(copy)).toEqual(world);
    const old = toV9(testContext(data, 2).world);
    const before = structuredClone(old);
    const once = v9ToV10.migrate(old);
    expect(old).toEqual(before);
    expect(v9ToV10.migrate(once)).toEqual(once);
  });

  it('a couple survives saving and loading', async () => {
    const ctx = testContext(data, 2);
    together(ctx, 'partner');
    const { world } = await importSaveFile(await exportSaveFile(createSaveFile(ctx.world)));
    expect(partnerIn(world)).toEqual(partnerIn(ctx.world));
  });
});
