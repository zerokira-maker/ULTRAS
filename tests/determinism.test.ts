import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { SYSTEM_ORDER } from '@/core/systemOrder';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { answerPending, realData, rngNoiseSystem } from './helpers';

const DAYS = 420;
const systems = [...SYSTEM_ORDER, rngNoiseSystem];

/** Scripted session: Continue until DAYS have passed, reading every message. */
function play(seed: number, days = DAYS, from?: GameEngine): GameEngine {
  const engine = from ?? GameEngine.newGame(seed, realData(), { systems });
  let elapsed = 0;
  while (elapsed < days) {
    answerPending(engine);
    const res = engine.continue();
    elapsed += res.daysAdvanced;
    for (const m of res.snapshot.inbox) {
      if (!m.read) engine.dispatch({ type: 'markMessageRead', messageId: m.id });
    }
  }
  return engine;
}

describe('determinism', () => {
  it(`same seed + same commands => same state hash after ${DAYS}+ days`, () => {
    const a = play(12345);
    const b = play(12345);
    expect(a.world.date).toBe(b.world.date);
    expect(a.stateHash()).toBe(b.stateHash());
  });

  it('different seeds diverge', () => {
    expect(play(1, 60).stateHash()).not.toBe(play(2, 60).stateHash());
  });

  it('save + load mid-run does not change the outcome', () => {
    const straight = play(999, DAYS);

    const firstHalf = play(999, 200);
    const json = JSON.stringify(createSaveFile(firstHalf.exportWorld()));
    const restored = GameEngine.fromWorld(parseSaveFile(JSON.parse(json)).world, realData(), { systems });
    // Same script (one Continue + read all) until the straight run's final date.
    const target = straight.world.date;
    let engine = restored;
    while (engine.world.date < target) engine = play(0, 1, engine);
    expect(engine.world.date).toBe(straight.world.date);
    expect(engine.stateHash()).toBe(straight.stateHash());
  });

  it('advances a day well under the 200 ms budget', () => {
    const engine = GameEngine.newGame(3, realData());
    const t0 = performance.now();
    for (let i = 0; i < 365; i++) engine.advanceOneDay();
    expect((performance.now() - t0) / 365).toBeLessThan(200);
  });
});
