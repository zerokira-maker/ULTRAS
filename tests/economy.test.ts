import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { assignTask } from '@/sim/career/tasks';
import { CASH_KINDS, moveCash, type LedgerMonth } from '@/sim/economy/ledger';
import { applyEffects } from '@/sim/events/effects';
import { payLegalCost } from '@/sim/law/justice';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import type { Protagonist } from '@/sim/members/types';
import { groupContribution } from '@/sim/trips/plan';
import { realData, testContext } from './helpers';

const monthSum = (entry: LedgerMonth | undefined): number =>
  CASH_KINDS.reduce((total, kind) => total + (entry?.lines[kind] ?? 0), 0);

function ownGroup(world: Parameters<typeof protagonistGroupId>[0]): Group {
  return world.groups[protagonistGroupId(world)!]!;
}

/** A fresh world with the protagonist's group (created by the first day of a new game). */
function newGame(seed: number) {
  const engine = GameEngine.newGame(seed, realData());
  const world = engine.world as World;
  return { engine, world, group: ownGroup(world) };
}

describe('group cash ledger', () => {
  it('an expense takes at most what is there and the ledger records what moved', () => {
    const ctx = testContext();
    const group = ownGroup(newGame(1).world);
    group.treasury = 100;
    group.ledger = [];
    expect(moveCash(ctx.world, ctx.data, group, 'events', -250)).toBe(-100);
    expect(group.treasury).toBe(0);
    expect(moveCash(ctx.world, ctx.data, group, 'events', -10)).toBe(0);
    expect(moveCash(ctx.world, ctx.data, group, 'dues', 40)).toBe(40);
    expect(group.ledger.at(-1)?.lines).toEqual({ events: -100, dues: 40 });
  });
});

describe('no phantom debts', () => {
  it('event effects stop at zero for both cashes', () => {
    const { world } = newGame(2);
    const ctx = testContext();
    ctx.world = world;
    const p = world.members[world.protagonistId] as Protagonist;
    const group = ownGroup(world);
    group.treasury = 30;
    p.personalMoney = 20;
    applyEffects(
      ctx,
      [
        { type: 'treasury', delta: -500 },
        { type: 'money', delta: -500 },
      ],
      { actors: {}, params: {} },
    );
    expect(group.treasury).toBe(0);
    expect(p.personalMoney).toBe(0);
  });
});

describe('spending caps', () => {
  it('a trip takes the group share, never more than its share of the cash', () => {
    const data = realData();
    const { groupShare, maxTreasuryShare } = data.balance.trips.plan;
    expect(groupContribution(data, 100_000, 800)).toBe(800 * groupShare);
    expect(groupContribution(data, 200, 800)).toBe(200 * maxTreasuryShare);
    expect(groupContribution(data, 0, 800)).toBe(0);
  });

  it('a member legal cost takes at most law.maxTreasuryShare of the cash', () => {
    const data = realData();
    const { world, group } = newGame(3);
    const member = world.members[group.memberIds.find((id) => id !== world.protagonistId)!]!;
    group.treasury = 1000;
    group.legalFund = 0;
    const paid = payLegalCost(world, data, member, 800);
    expect(paid).toBe(1000 * data.balance.law.maxTreasuryShare);
    expect(group.treasury).toBe(1000 - paid);
  });
});

describe('the protagonist is told which cash changed', () => {
  it('a task outcome carries the group money it moved', () => {
    let seen = false;
    for (let seed = 1; seed <= 4; seed++) {
      const { engine, world } = newGame(seed);
      const ctx = testContext();
      ctx.world = world;
      const task = assignTask(ctx, 'raffle-tickets', { force: true })!;
      expect(engine.dispatch({ type: 'chooseTaskApproach', taskId: task.id, approachId: 'friends' })).toEqual({ ok: true });
      while (world.date <= task.dueOn) engine.advanceOneDay();
      const message = world.inbox.find((m) => m.titleKey.startsWith('task.raffle-tickets.') && m.money);
      expect(message?.money?.group).toBeGreaterThan(0);
      expect(message?.money?.personal).toBe(0);
      seen = true;
    }
    expect(seen).toBe(true);
  });
});

describe('three seasons of group cash', () => {
  const data = realData();

  it.each([4242, 7, 99])('seed %i: the books add up, cash survives, the group travels', (seed) => {
    const engine = GameEngine.newGame(seed, data);
    const world = engine.world as World;
    const group = ownGroup(world);
    let month = world.date.slice(0, 7);
    let opening = group.treasury;
    let months = 0;
    let brokeMonths = 0;
    while (world.date < '2029-07-01') {
      engine.advanceOneDay();
      for (const m of world.inbox) m.read = true;
      expect(group.treasury).toBeGreaterThanOrEqual(0);
      const now = world.date.slice(0, 7);
      if (now === month) continue;
      // Every euro that moved is in the ledger (rounded to 10 cents per movement).
      // The first day of the new month may already have moved money, under `now`.
      const closed = group.ledger?.find((e) => e.month === month);
      const next = group.ledger?.find((e) => e.month === now);
      expect(group.treasury - monthSum(next) - opening).toBeCloseTo(monthSum(closed), 0);
      opening = group.treasury - monthSum(next);
      month = now;
      months += 1;
      if (group.treasury < 1) brokeMonths += 1;
    }
    expect(months).toBe(36);
    expect(brokeMonths).toBeLessThanOrEqual(2);
    const trips = world.trips.history;
    expect(trips.filter((t) => t.status === 'done').length / trips.length).toBeGreaterThan(0.7);
  }, 120_000);

  it('the monthly report balances with the cash movements', () => {
    const { engine, world, group } = newGame(11);
    while (world.date < '2026-12-02') {
      engine.advanceOneDay();
      for (const m of world.inbox) m.read = false;
    }
    const reports = world.inbox.filter((m) => m.bodyKey === 'inbox.monthlyReport.detail');
    const last = reports.at(-1)!;
    const entry = group.ledger!.find((e) => e.month === '2026-11');
    expect(Number(last.params.income) - Number(last.params.expenses)).toBeCloseTo(monthSum(entry), -0.5);
  });
});
