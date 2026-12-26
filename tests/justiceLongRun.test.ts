/** Trials and informers over a year (M7, block 7). */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { arrestMember } from '@/sim/law/justice';
import { answerPending, realData } from './helpers';
import { checkTexts, justiceData, plainMembers, setup } from './justiceHelpers';
import { as } from './mediaHelpers';

const real = realData();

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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
