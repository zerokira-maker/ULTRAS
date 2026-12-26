/** Saving and reloading never changes a career: same state, same days afterwards (real export and import). */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { todaysMatch } from '@/sim/events/context';
import { arrestMember } from '@/sim/law/justice';
import { getProtagonist } from '@/sim/members/people';
import { answerPending, realData, testContext } from './helpers';
import { together } from './partnerHelpers';

const data = realData();

const plain = (world: unknown): unknown => JSON.parse(JSON.stringify(world));

async function reload(engine: GameEngine): Promise<GameEngine> {
  const { world } = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
  expect(world).toEqual(plain(engine.world));
  return GameEngine.fromWorld(world, data);
}

function advance(engine: GameEngine, days: number): void {
  for (let i = 0; i < days; i++) {
    while (answerPending(engine)) void 0;
    engine.advanceOneDay();
  }
}

async function sameAfterwards(engine: GameEngine, days: number): Promise<World> {
  const again = await reload(engine);
  for (const e of [engine, again]) advance(e, days);
  expect(again.stateHash()).toBe(engine.stateHash());
  return again.world as World;
}

describe('save and reload', () => {
  it('across a change of season: the books go on where they were', async () => {
    const engine = GameEngine.newGame(9, data);
    advance(engine, 340);
    const world = await sameAfterwards(engine, 60);
    const group = world.groups[getProtagonist(world).career.affiliatedGroupId ?? '']!;
    expect(group.ledgerSeasons.map((s) => s.season)).toEqual([2026, 2027]);
  }, 60_000);

  it('with a partner, a trial and a match already paid', async () => {
    const ctx = testContext(data, 2);
    const p = together(ctx, 'partner');
    p.career.paidAhead = { 'some-match': 25 };
    arrestMember(ctx, p.id, () => 0.999);
    const world = await sameAfterwards(GameEngine.fromWorld(ctx.world, data), 40);
    expect(world.law.trials.some((t) => t.memberId === p.id)).toBe(true);
    expect(getProtagonist(world).personalLife.person?.firstName).toBe('Giulia');
  }, 60_000);

  it('in the middle of a match', async () => {
    const engine = GameEngine.newGame(9, data);
    advance(engine, 50);
    const today = () => todaysMatch(engine.world as World, data);
    for (let i = 0; i < 40 && today()?.played !== false; i++) advance(engine, 1);
    while (answerPending(engine)) void 0;
    expect(engine.dispatch({ type: 'startLiveMatch', matchId: today()!.matchId })).toEqual({ ok: true });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 20 });
    const again = await reload(engine);
    expect(again.world.liveMatch).not.toBeNull();
    for (const e of [engine, again]) {
      expect(e.dispatch({ type: 'finishLiveMatch' })).toEqual({ ok: true });
      advance(e, 20);
    }
    expect(again.stateHash()).toBe(engine.stateHash());
  }, 60_000);
});
