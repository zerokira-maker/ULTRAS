/** The protagonist's physical condition and the clashes: an injury takes some away, a low one makes the next fight worse for him. */
import { describe, expect, it } from 'vitest';
import { diffDays } from '@/core/date';
import { Rng } from '@/core/rng';
import type { GameData } from '@/data/loader';
import type { ClashStance } from '@/sim/clashes/types';
import { applyClash, type ApplyClashResult } from '@/sim/clashes/consequences';
import { buildClashContext, openClash } from '@/sim/clashes/open';
import { sidePowers } from '@/sim/clashes/power';
import { applyEffects } from '@/sim/events/effects';
import { getDecision } from '@/sim/events/views';
import { protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { dataWith, testContext, type TestContext } from './helpers';

/** A lost fight with only the risks the test is about. */
const defeat = (risks: { injury?: number; arrest?: number; stop?: number }): GameData =>
  dataWith((d) => {
    Object.assign(d.balance.clashes.outcomes.defeat, { injury: 0, arrest: 0, stop: 0 }, risks);
  });

const opponentOf = (ctx: TestContext): string => ctx.data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;

function fight(ctx: TestContext, rng: Rng, stance: ClashStance = 'front', withPeople = false): ApplyClashResult {
  const context = {
    ...buildClashContext(ctx, { place: 'station', opponentClubId: opponentOf(ctx) }, protagonistGroupId(ctx.world)!),
    protagonistPresent: true,
  };
  const powers = withPeople ? sidePowers(ctx.world, ctx.data, context, 'confront') : null;
  return applyClash(ctx, { id: 'c', context, groupChoice: 'confront', resolution: 'defeat', powers, odds: 0.5, stance }, rng);
}

/** How many of 1,500 lost fights in the front line end as `bad` says, always starting from that condition. */
function badEnds(data: GameData, condition: number, bad: (r: ApplyClashResult) => boolean): number {
  const ctx = testContext(data, 3);
  const p = getProtagonist(ctx.world);
  const rng = Rng.fromSeed(7);
  let n = 0;
  for (let i = 0; i < 1500; i++) {
    Object.assign(p.status, { condition, injuryUntil: null, daspo: null });
    if (bad(fight(ctx, rng))) n += 1;
  }
  return n;
}

describe('an injury takes some of the condition away', () => {
  it('in a clash: a point for every day out, never less than fifteen', () => {
    const data = defeat({ injury: 1 });
    const ctx = testContext(data, 3);
    const p = getProtagonist(ctx.world);
    const rng = Rng.fromSeed(5);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      Object.assign(p.status, { condition: 100, injuryUntil: null, daspo: null });
      fight(ctx, rng);
      const days = diffDays(ctx.world.date, p.status.injuryUntil!);
      expect(p.status.condition).toBe(100 - Math.max(15, days));
      seen.add(days > 15 ? 'long' : 'short');
    }
    expect(seen.size).toBe(2);
  });

  it('in an event as well, and never below zero', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    applyEffects(ctx, [{ type: 'injury', days: 14 }], { actors: {}, params: {} });
    expect(p.status.condition).toBe(85);
    p.status.condition = 6;
    applyEffects(ctx, [{ type: 'injury', days: 30 }], { actors: {}, params: {} });
    expect(p.status.condition).toBe(0);
  });

  it('only his: the others who get hurt keep theirs', () => {
    const ctx = testContext(defeat({ injury: 1 }), 3);
    const { record } = fight(ctx, Rng.fromSeed(5), 'rear', true);
    expect(record.injuredIds.length).toBeGreaterThan(0);
    for (const id of record.injuredIds) expect(ctx.world.members[id]!.status.condition).toBe(100);
  });
});

describe('a low condition makes a fight worse for him', () => {
  it('he gets hurt more often: a hundredth more for every missing point', () => {
    const data = defeat({ injury: 0.1 });
    const hurt = (condition: number): number => badEnds(data, condition, (r) => r.record.protagonist!.injuredUntil !== null);
    const fit = hurt(100);
    const tired = hurt(50);
    expect(fit / 1500).toBeCloseTo(0.18, 1);
    expect(tired / fit).toBeGreaterThan(1.3);
    expect(tired / fit).toBeLessThan(1.7);
  });

  it('he is stopped and arrested more often', () => {
    const stopped = (condition: number): number => badEnds(defeat({ stop: 0.1 }), condition, (r) => r.record.protagonist!.stopped);
    const arrested = (condition: number): number => badEnds(defeat({ arrest: 0.1 }), condition, (r) => r.record.protagonist!.arrested);
    expect(stopped(50) / stopped(100)).toBeGreaterThan(1.25);
    expect(arrested(50) / arrested(100)).toBeGreaterThan(1.25);
  });

  it('the hint on each stance says so before he chooses', () => {
    const hints = (condition: number): (string | null)[] => {
      const ctx = testContext(dataWith((d) => { for (const p of Object.values(d.balance.clashes.places)) p.police = 0; }), 8);
      getProtagonist(ctx.world).status.condition = condition;
      openClash(ctx, { place: 'station', opponentClubId: opponentOf(ctx), ownNumbers: 400, opponentNumbers: 10 });
      const pending = ctx.world.clashes.pending[0]!;
      expect(pending.stage).toBe('stance');
      return getDecision(ctx.world, ctx.data, pending.messageId)!.choices.map((c) => c.riskHint ?? null);
    };
    // front, rear, protect, flee
    expect(hints(100)).toEqual(['high', 'low', 'medium', 'low']);
    expect(hints(70)).toEqual(['high', 'medium', 'high', 'low']);
  });
});
