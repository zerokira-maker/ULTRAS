import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { Protagonist } from '@/sim/members/types';
import { applyClash } from '@/sim/clashes/consequences';
import { buildClashContext } from '@/sim/clashes/open';
import { sidePowers } from '@/sim/clashes/power';
import type { ClashResolution } from '@/data/schemas/clashesBalance';
import { protagonistGroupId } from '@/sim/group/queries';
import { membersSystem } from '@/sim/members/system';
import { answerPending, realData, testContext } from './helpers';

const MATCHES = 24;

/** Average morale of the protagonist's groupmates over the first MATCHES matches: the lowest, and the one at the end. */
function averageMorale(seed: number): { lowest: number; last: number } {
  const engine = GameEngine.newGame(seed, realData());
  const me = engine.world.protagonistId;
  const played = new Set<string>();
  let lowest = 100;
  let last = 100;
  for (let guard = 0; played.size < MATCHES && guard < 1500; guard++) {
    answerPending(engine);
    const res = engine.continue();
    for (const [id, plan] of Object.entries(engine.world.matchdayPlans)) if (plan.settled) played.add(id);
    for (const m of res.snapshot.inbox) if (!m.read) engine.dispatch({ type: 'markMessageRead', messageId: m.id });
    const p = engine.world.members[me] as Protagonist;
    const group = engine.world.groups[(p.groupId ?? p.career.affiliatedGroupId)!]!;
    const morale = group.memberIds.filter((id) => id !== me).map((id) => engine.world.members[id]!.status.morale);
    last = morale.reduce((a, b) => a + b, 0) / morale.length;
    lowest = Math.min(lowest, last);
  }
  expect(played.size).toBe(MATCHES);
  return { lowest, last };
}

describe('member morale over half a season (P7)', () => {
  // A lost banner or a rout may cost a season its worst week (about one in twenty goes below 40): what
  // must not happen is that it is the usual case, or that the group never gets over it.
  it('does not collapse, and whoever falls gets up again', () => {
    const seasons = [1, 2, 3].map(averageMorale);
    expect(seasons.filter((s) => s.lowest >= 40).length).toBeGreaterThanOrEqual(2);
    for (const s of seasons) expect(s.last).toBeGreaterThanOrEqual(50);
  });
}, 120_000);

/** Applies one clash to a fresh world where only the first groupmate took part. */
function clash(resolution: ClashResolution, odds: number) {
  const data = realData();
  const ctx = testContext(data, 8);
  const groupId = protagonistGroupId(ctx.world)!;
  const group = ctx.world.groups[groupId]!;
  const opponentClubId = data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;
  const context = buildClashContext(ctx, { place: 'station', opponentClubId, protagonistPresent: false, pezzaPresent: false }, groupId);
  const [there, away] = group.memberIds.filter((id) => id !== ctx.world.protagonistId).map((id) => ctx.world.members[id]!);
  there!.status.morale = 60;
  away!.status.morale = 60;
  group.stats.respect = 50;
  group.stats.reputation = 50;
  group.stats.cohesion = 50;
  const powers = { ...sidePowers(ctx.world, data, context, 'confront'), participants: [there!] };
  applyClash(ctx, { id: 'clash-test', context, groupChoice: 'confront', resolution, powers, odds, stance: null }, ctx.rng);
  return { there: there!.status.morale - 60, away: away!.status.morale - 60, stats: group.stats, data };
}

describe('clash morale and hopeless fights (P7)', () => {
  it('a bad clash weighs less on those who were not there', () => {
    const r = clash('flight', 0.5);
    const { outcomes, bystanderMoraleShare } = r.data.balance.clashes;
    expect(r.there).toBeCloseTo(outcomes.flight.morale);
    expect(r.away).toBeCloseTo(outcomes.flight.morale * bystanderMoraleShare);
  });

  it('a win cheers up the whole group alike', () => {
    const r = clash('win', 0.5);
    expect(r.there).toBeCloseTo(r.data.balance.clashes.outcomes.win.morale);
    expect(r.away).toBeCloseTo(r.there);
  });

  it('losing a hopeless fight costs less respect, reputation and cohesion', () => {
    const fair = clash('flight', 0.5);
    const hopeless = clash('flight', 0.02);
    const fx = fair.data.balance.clashes.outcomes.flight;
    const factor = fair.data.balance.clashes.hopeless.lossFactor;
    for (const key of ['respect', 'reputation', 'cohesion'] as const) {
      expect(fair.stats[key]).toBeCloseTo(50 + fx[key]);
      expect(hopeless.stats[key]).toBeCloseTo(50 + fx[key] * factor);
    }
  });

  it('winning a hopeless fight gives the full reward', () => {
    expect(clash('win', 0.02).stats.respect).toBeCloseTo(clash('win', 0.5).stats.respect);
  });
});

describe('weekly morale recovery (P7)', () => {
  it('pulls low morale back towards the baseline and leaves the rest alone', () => {
    const data = realData();
    const ctx = testContext(data, 8);
    const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const [low, high] = group.memberIds.filter((id) => id !== ctx.world.protagonistId).map((id) => ctx.world.members[id]!);
    const me = ctx.world.members[ctx.world.protagonistId]!;
    low!.status.morale = 0;
    high!.status.morale = 80;
    me.status.morale = 10;
    membersSystem.onWeekEnd!(ctx);
    const { baseline, weeklyRecovery } = data.balance.members.morale;
    expect(low!.status.morale).toBeCloseTo(baseline * weeklyRecovery);
    expect(high!.status.morale).toBe(80);
    expect(me.status.morale).toBe(10);
  });
});
