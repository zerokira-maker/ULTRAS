/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
/** What he has paid for a match to come (M7, block 8): save v10 -> v11 through the real import. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { v10ToV11 } from '@/save/migrations/v10-to-v11';
import { createSaveFile, type SaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { getProtagonist } from '@/sim/members/people';
import { answerPending, realData, testContext } from './helpers';

const data = realData();

/** The world as the game wrote it before v11. */
function toV10(world: World): any {
  const w = structuredClone(world) as any;
  delete w.members[w.protagonistId].career.paidAhead;
  return w;
}

describe('save v10 -> v11', () => {
  it('nothing is paid ahead, nothing else moves, and the career goes on', async () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThanOrEqual(11);
    const engine = GameEngine.newGame(9, data, {}, {});
    const advance = (e: GameEngine, days: number): void => {
      for (let i = 0; i < days; i++) {
        while (answerPending(e)) void 0;
        e.advanceOneDay();
      }
    };
    advance(engine, 60);
    const old = toV10(engine.exportWorld());
    const { world } = await importSaveFile(await exportSaveFile({ format: 'ultras-save', version: 10, world: old } as SaveFile));
    expect(getProtagonist(world).career.paidAhead).toEqual({});
    // Through JSON, as a save is written: -0 becomes 0.
    expect(toV10(world)).toEqual(JSON.parse(JSON.stringify(old)));
    const after = GameEngine.fromWorld(world, data);
    advance(after, 40);
    expect(after.world.date).toBe(addDays(old.date, 40));
  }, 60_000);

  it('is pure, and keeps what is already paid', async () => {
    const { world } = testContext(data, 2);
    const old = toV10(world);
    const before = structuredClone(old);
    v10ToV11.migrate(old);
    expect(old).toEqual(before);
    getProtagonist(world).career.paidAhead = { 'some-match': 25 };
    expect(v10ToV11.migrate(world as any)).toEqual(world);
    const back = await importSaveFile(await exportSaveFile(createSaveFile(world)));
    expect(getProtagonist(back.world).career.paidAhead).toEqual({ 'some-match': 25 });
  });
});
