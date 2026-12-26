/** The club affairs in a whole game (M7, block 5): older saves, determinism, events and params. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { createWorld } from '@/core/world';
import type { Condition } from '@/data/schemas/events';
import { ROLE } from '@/data/schemas/content';
import { clubSystem } from '@/sim/club/system';
import { followedGroups } from '@/sim/curva/queries';
import { applyEffect } from '@/sim/events/effects';
import { evaluateCondition } from '@/sim/events/conditions';
import { buildParams } from '@/sim/events/context';
import { answerPending, realData } from './helpers';
import { affairs, as, clubData, playRounds, relation, send, setRelation, setup } from './clubHelpers';

const real = realData();
const plain = clubData();

function season(engine: GameEngine, days: number): void {
  for (let i = 0; i < days; i++) {
    while (answerPending(engine)) void 0;
    engine.advanceOneDay();
  }
}

describe('whole game', () => {
  it('a save without the club affairs goes on, and they appear the day after', () => {
    const world = createWorld(11, real);
    expect(world.clubAffairs).toBeUndefined();
    const engine = GameEngine.fromWorld(world, real);
    season(engine, 1);
    expect(engine.world.clubAffairs!.slo.lastName).not.toBe('');
  });

  it('same seed and same choices, same state', () => {
    const run = () => {
      const engine = GameEngine.newGame(21, real);
      season(engine, 200);
      return engine.stateHash();
    };
    expect(run()).toBe(run());
  }, 120_000);
});

describe('the other groups of the curva and the club', () => {
  const year = (from: number) => {
    const ctx = setup(plain);
    const { group } = as(ctx, ROLE.groupLeader);
    const { relationWithGroups } = ctx.world.clubs[ctx.world.followedClubId]!;
    const others = followedGroups(ctx.world).filter((g) => g.id !== group.id);
    for (const g of [group, ...others]) relationWithGroups[g.id] = from;
    const steps: number[] = [];
    for (let i = 0; i < 12; i++) {
      const before = others.map((g) => relationWithGroups[g.id]!);
      ctx.setDate(addDays(ctx.world.date, 30));
      clubSystem.onMonthEnd!(ctx);
      steps.push(...others.map((g, j) => Math.abs(relationWithGroups[g.id]! - before[j]!)));
    }
    return { others: others.map((g) => relationWithGroups[g.id]!), own: relationWithGroups[group.id], steps };
  };

  it('each has its own relation within a year, step by step; ours only moves with what we do', () => {
    const { others, own, steps } = year(0);
    expect(others.length).toBeGreaterThan(1);
    expect(new Set(others).size).toBe(others.length);
    expect(Math.max(...others) - Math.min(...others)).toBeGreaterThan(3);
    expect(own).toBe(0);
    const { mean, spread, pull, noise } = plain.balance.club.others;
    expect(Math.max(...steps)).toBeLessThanOrEqual(pull * (Math.abs(mean) + spread) + noise + 1);
    expect(year(0)).toEqual(year(0));
  });

  it('stays within the scale, wherever it starts from', () => {
    for (const from of [-100, 100])
      for (const v of year(from).others) {
        expect(Math.abs(v)).toBeLessThan(100);
        expect(Math.sign(from) * (from - v)).toBeGreaterThan(0);
      }
  });
});

describe('events', () => {
  const scope = { actors: {}, params: {} };

  it('conditions read relation, campaign, agreements, sanctions and the closed sector', () => {
    const ctx = setup(plain);
    const holds = (c: Condition) => evaluateCondition(ctx, c, scope);
    const { p, group } = as(ctx, ROLE.groupLeader);
    setRelation(ctx, group, -40);
    expect(holds({ type: 'clubRelation', max: -30 })).toBe(true);
    expect(holds({ type: 'clubRelation', min: 0 })).toBe(false);
    expect(holds({ type: 'clubAffairs', campaign: 'none', agreement: false })).toBe(true);
    expect(holds({ type: 'clubAffairs', finedWithin: 10 })).toBe(false);
    expect(holds({ type: 'sectorClosed', value: false })).toBe(true);
    ctx.world.clubs[ctx.world.followedClubId]!.sanctions.push({ id: 's', date: ctx.world.date, kind: 'fine', amount: 1, matches: 0 });
    applyEffect(ctx, { type: 'clubAgreement', op: 'grant', kind: 'banners' }, scope);
    playRounds(ctx, 12);
    send(ctx, 'startCampaign', { target: 'coach' });
    expect(holds({ type: 'clubAffairs', campaign: 'coach', agreement: true })).toBe(true);
    expect(holds({ type: 'clubAffairs', campaign: 'any', finedWithin: 200 })).toBe(true);
    expect(holds({ type: 'clubAffairs', campaign: 'president' })).toBe(false);
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    expect(holds({ type: 'clubRelation' })).toBe(false);
  });

  it('a closure is not a fine to share; a coach just appointed has lost nothing yet', () => {
    const ctx = setup(plain);
    const { p } = as(ctx, ROLE.groupLeader);
    const holds = (c: Condition) => evaluateCondition(ctx, c, scope);
    const club = ctx.world.clubs[ctx.world.followedClubId]!;
    club.sanctions.push({ id: 's', date: ctx.world.date, kind: 'sectorClosure', amount: 0, matches: 1 });
    expect(holds({ type: 'clubAffairs', finedWithin: 10 })).toBe(false);
    expect(holds({ type: 'clubAffairs', coachPlayed: true })).toBe(false);
    const last = { matchId: 'm', date: ctx.world.date, home: true, opponentId: 'x', outcome: 'loss', attended: true } as const;
    p.career.lastMatch = last;
    club.coach.appointedOn = '2026-01-10';
    expect(holds({ type: 'clubAffairs', coachPlayed: true })).toBe(true);
    // Sacked on the evening of the defeat, the new one was not there.
    club.coach.appointedOn = ctx.world.date;
    expect(holds({ type: 'clubAffairs', coachPlayed: true })).toBe(false);
    const asks = (id: string) => realData().events.find((e) => e.id === id)!.conditions.filter((c) => c.type === 'clubAffairs');
    expect([asks('club-fine-bill'), asks('club-coach-gate')]).toMatchObject([[{ finedWithin: 14 }], [{ coachPlayed: true }]]);
  });

  it('effects move relation, pressure and agreements', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, ROLE.groupLeader);
    applyEffect(ctx, { type: 'clubPressure', delta: 5 }, scope);
    expect(affairs(ctx).campaign).toBeNull();
    const before = relation(ctx, group);
    applyEffect(ctx, { type: 'clubRelation', delta: -7 }, scope);
    expect(relation(ctx, group)).toBeCloseTo(before - 7, 5);
    playRounds(ctx, 12);
    send(ctx, 'startCampaign', { target: 'coach' });
    applyEffect(ctx, { type: 'clubPressure', delta: 5 }, scope);
    expect(affairs(ctx).campaign!.pressure).toBe(5);
    applyEffect(ctx, { type: 'clubAgreement', op: 'grant', kind: 'banners' }, scope);
    applyEffect(ctx, { type: 'clubAgreement', op: 'grant', kind: 'storage' }, scope);
    applyEffect(ctx, { type: 'clubAgreement', op: 'withdraw' }, scope);
    expect(affairs(ctx).agreements.map((a) => a.kind)).toEqual(['banners']);
  });

  it('texts can name SLO, president and coach', () => {
    const ctx = setup(plain);
    const club = ctx.world.clubs[ctx.world.followedClubId]!;
    const { slo } = affairs(ctx);
    expect(buildParams(ctx, {})).toMatchObject({
      slo: `${slo.firstName} ${slo.lastName}`,
      president: `${club.president.firstName} ${club.president.lastName}`,
      coach: `${club.coach.firstName} ${club.coach.lastName}`,
    });
    delete ctx.world.clubAffairs;
    expect(buildParams(ctx, {}).slo).toBeUndefined();
  });
});
