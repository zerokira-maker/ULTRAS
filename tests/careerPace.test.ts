import { describe, expect, it } from 'vitest';
import { runEventPass } from '@/sim/events/engine';
import { isEligible } from '@/sim/career/appointments';
import { membersSystem } from '@/sim/members/system';
import { getProtagonist } from '@/sim/members/people';
import type { GameData } from '@/data';
import { dataWith, dataWithContent, realData, testContext, type TestContext } from './helpers';
import { buildGroup, giveRole } from './m3helpers';

/** M10, block A: respect that grows with the years, and a draw that prefers what has been seen less. */

/** Only the respect moves: nobody has a life event or leaves. */
const quietLife = (over: Partial<GameData['balance']['members']['seniority']> = {}): GameData =>
  dataWith((d) => {
    const { life, attachment, seniority } = d.balance.members;
    for (const e of Object.values(life.events)) e.chancePerMonth = 0;
    attachment.leaveChancePerMonth = 0;
    Object.assign(seniority, { perYear: 3, maxYears: 4, monthlyRate: 0.1 }, over);
  });
const months = (ctx: TestContext, n: number) => {
  for (let i = 0; i < n; i++) membersSystem.onMonthEnd?.(ctx);
};

describe('respect of the NPCs grows with the years', () => {
  it('climbs towards the respect of the level plus the years in the group, and stops there', () => {
    const ctx = testContext(quietLife());
    const { perYear, maxYears } = ctx.data.balance.members.seniority;
    const { members } = buildGroup(ctx, 3);
    const [young, old, chief] = members as [(typeof members)[0], (typeof members)[0], (typeof members)[0]];
    giveRole(ctx, chief.id, 'choreo-officer');
    young.yearsInGroup = 1;
    old.yearsInGroup = maxYears + 6;
    chief.yearsInGroup = 2;
    for (const m of [young, old, chief]) m.status.respect = 5;
    months(ctx, 1);
    expect(young.status.respect).toBeGreaterThan(5);
    expect(young.status.respect).toBeLessThan(ctx.data.balance.members.respectByLevel[1]!);
    months(ctx, 90);
    const base = ctx.data.balance.members.respectByLevel;
    expect(young.status.respect).toBe(base[1]! + perYear);
    expect(old.status.respect).toBe(base[1]! + perYear * maxYears);
    expect(chief.status.respect).toBe(base[2]! + perYear * 2);
  });

  it('brings a card holder of many years to an office of the second level, however slow the climb', () => {
    const minRespect = realData().content.roles.roles.find((r) => r.id === 'choreo-officer')!.requires.minRespect;
    const ctx = testContext(quietLife({ maxYears: 5, perYear: (minRespect - realData().balance.members.respectByLevel[1]!) / 5, monthlyRate: 0.01 }));
    const { members } = buildGroup(ctx, 1);
    const old = members[0]!;
    giveRole(ctx, old.id, 'active-member');
    old.yearsInGroup = 8;
    old.status.respect = 12;
    expect(isEligible(ctx.world, ctx.data, old.id, 'choreo-officer')).toBe(false);
    months(ctx, 130);
    expect(old.status.respect).toBe(minRespect);
    expect(isEligible(ctx.world, ctx.data, old.id, 'choreo-officer')).toBe(true);
  });

  it('never goes past 100', () => {
    const ctx = testContext(quietLife({ perYear: 40, monthlyRate: 1 }));
    const { members } = buildGroup(ctx, 1);
    members[0]!.yearsInGroup = 10;
    months(ctx, 2);
    expect(members[0]!.status.respect).toBe(100);
  });

  it('never takes respect away, and leaves the protagonist to what he does', () => {
    const ctx = testContext(quietLife());
    const { group, members } = buildGroup(ctx, 2);
    const known = members[0]!;
    known.status.respect = 90;
    const p = getProtagonist(ctx.world);
    p.groupId = group.id;
    group.memberIds.push(p.id);
    p.yearsInGroup = 6;
    p.status.respect = 4;
    months(ctx, 12);
    expect(known.status.respect).toBe(90);
    expect(p.status.respect).toBe(4);
  });

  it('is off when the balance says so', () => {
    const ctx = testContext(quietLife({ monthlyRate: 0 }));
    const { members } = buildGroup(ctx, 1);
    members[0]!.status.respect = 5;
    months(ctx, 12);
    expect(members[0]!.status.respect).toBe(5);
  });
});

describe('the draw prefers the events seen less', () => {
  const twoEvents = (perTime: number, maxTimes: number, recentFactor = 1): GameData => {
    const data = dataWithContent([
      { id: 'known', repeatable: true, cooldownDays: 0, choices: [] },
      { id: 'fresh', repeatable: true, cooldownDays: 0, choices: [] },
    ]);
    data.balance.events.pace.morningChance = 1;
    data.balance.events.novelty = { perTime, maxTimes, recentDays: 300, recentFactor, staleDays: 0, staleChance: 1 };
    return data;
  };
  /** How often `known`, already seen 9 times, comes out against `fresh` in 400 mornings. */
  const share = (perTime: number, maxTimes = 20, recentFactor = 1, lastFired = '2020-01-01'): number => {
    const ctx = testContext(twoEvents(perTime, maxTimes, recentFactor));
    let known = 0;
    for (let i = 0; i < 400; i++) {
      ctx.world.events.randomToday.day = '';
      ctx.world.events.history = { known: { count: 9, lastFired } };
      runEventPass(ctx, 'morning');
      if (ctx.world.events.history.known!.count > 9) known += 1;
    }
    return known / 400;
  };

  it('an event seen nine times comes out far less than a new one', () => {
    expect(share(1)).toBeLessThan(0.2);
    expect(share(1)).toBeGreaterThan(0.02);
    expect(share(0)).toBeGreaterThan(0.4);
  });

  it('beyond the limit it does not get any rarer', () => {
    expect(share(1, 1)).toBeGreaterThan(0.25);
    expect(share(1, 1)).toBeLessThan(0.42);
  });

  it('one of the last months waits for its turn, one of long ago does not', () => {
    const lately = testContext(twoEvents(0, 0)).world.date;
    expect(share(0, 0, 0.2, lately)).toBeLessThan(0.3);
    expect(share(0, 0, 0.2, lately)).toBeGreaterThan(0.05);
    expect(share(0, 0, 0.2, '2020-01-01')).toBeGreaterThan(0.4);
  });
});

describe('the decisions seen too often have a longer pause', () => {
  it.each(['equip-shopping-list', 'gr-assembly-agenda', 'away-ticket-queue', 'gr-banner-night'])('%s', (id) => {
    const def = realData().events.find((e) => e.id === id)!;
    // At most three in a season of eleven months, however lucky the draw.
    expect(def.cooldownDays).toBeGreaterThanOrEqual(120);
  });
});
