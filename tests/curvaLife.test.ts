/**
 * The groups of a curva live on their own (M7, block 4): phases, contest for the centre, births and
 * endings, the numbers of the other fanbases. Expected values from the balance.
 */
import { describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { contestHegemony } from '@/sim/curva/contest';
import { liveAggregate } from '@/sim/curva/aggregate';
import { updateHegemony } from '@/sim/curva/hegemony';
import { bornGroup, liveCycle, mergeGroups } from '@/sim/curva/lifecycle';
import { livePhases, phaseFacts, phaseWeights, pickPhase, strongestFact } from '@/sim/curva/phases';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { changeLasting, getCurvaRelation, setCurvaRelation, updateCurvaRelations } from '@/sim/curva/relations';
import { curvaState } from '@/sim/curva/state';
import { curvaSystem } from '@/sim/curva/system';
import { recordPoints, trendOf } from '@/sim/curva/trend';
import { FALL_CAUSES, RISE_CAUSES, type PhaseKind } from '@/sim/curva/types';
import { monthlyReportSystem } from '@/sim/economy/monthlyReport';
import { addItems, stockOf } from '@/sim/group/inventory';
import { groupSystem } from '@/sim/group/system';
import { driftStanding } from '@/sim/group/standing';
import { detailedCap, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { mirrorAxis } from '@/sim/ideology/math';
import { getProtagonist } from '@/sim/members/people';
import { continueUntil, dataWith, realData, testContext, type TestContext } from './helpers';

const real = realData();
const cfg = real.balance.curva;
const US = 'bolognia';
const MONTH_END = '2026-10-31';
const MSG = ['curvaMsg'].join('');

const MERGE_ASK = eventDefSchema.parse({
  id: 'curva-merge-ask',
  phase: 'chain',
  repeatable: true,
  cooldownDays: 0,
  important: true,
  choices: [
    { id: 'accept', effects: [{ type: 'curvaMerge', accept: true }] },
    { id: 'refuse', effects: [{ type: 'curvaMerge', accept: false }] },
  ],
  defaultChoice: 'refuse',
}) as EventDef;

/** The real curva of the club, bus subscribed, no draw decides unless the test wants it. */
function setup(mutate: (d: GameData) => void = () => undefined, seed = 7): TestContext {
  const data = dataWith((d) => {
    d.events = [structuredClone(MERGE_ASK)];
    d.balance.curva.lifecycle.births.chanceByGroups = [0];
    d.balance.curva.lifecycle.endings.chance = 1;
    d.balance.curva.lifecycle.minGroups = 1;
    mutate(d);
  });
  const ctx = testContext(data, seed, { followedClubId: US });
  groupSystem.init!(ctx);
  curvaSystem.init!(ctx);
  ctx.setDate(MONTH_END);
  return ctx;
}

const ours = (ctx: { world: World }): Group => ctx.world.groups[protagonistGroupId(ctx.world)!]!;
const npcs = (ctx: { world: World }): Group[] => followedGroups(ctx.world).filter((g) => g !== ours(ctx));
const relate = (ctx: TestContext, a: Group, b: Group, value: number): void =>
  setCurvaRelation(ctx.world, ctx.data, US, a.id, b.id, value);
const titles = (ctx: { world: World }): string[] => ctx.world.inbox.map((m) => m.titleKey.replace(/\.title.*$/, ''));

function phase(ctx: TestContext, g: Group, kind: PhaseKind): void {
  const cause = kind === 'rise' ? 'captain' : kind === 'fall' ? 'aging' : null;
  curvaState(ctx.world).phases[g.id] = { kind, cause, since: ctx.world.date, until: addDays(ctx.world.date, 200) };
}

/** A group ready to end: falling and too small. */
function dying(ctx: TestContext, g: Group): void {
  phase(ctx, g, 'fall');
  g.stats.respect = 0;
}

function lead(ctx: TestContext): Group {
  grantProtagonistRole(ctx, ROLE.cardHolder);
  const group = ctx.world.groups[getProtagonist(ctx.world).groupId!]!;
  for (const id of [...(group.roles[ROLE.groupLeader] ?? [])]) removeRole(ctx.world, ctx.data, id, ROLE.groupLeader);
  grantProtagonistRole(ctx, ROLE.groupLeader);
  return group;
}

describe('phases', () => {
  it('a group far below its place tends to rise, one above it to fall; the facts tip the balance', () => {
    const at = (respect: number, more = {}) => phaseWeights(real, { respect, share: 0.25, count: 4, ...more });
    const anchor = cfg.phases.anchor.base + cfg.phases.anchor.perShare * 0.25;
    expect(at(anchor - 20).rise).toBeGreaterThan(at(anchor - 20).fall);
    expect(at(anchor + 20).fall).toBeGreaterThan(at(anchor + 20).rise);
    expect(at(anchor).rise).toBeCloseTo(at(anchor).fall);
    expect(at(anchor, { rise: 1 }).rise).toBeCloseTo(at(anchor).rise * (1 + cfg.phases.facts));
    // A big group in a curva of many has more to lose.
    const big = phaseWeights(real, { respect: 40, share: 0.6, count: 4 });
    expect(big.rise / Math.exp((cfg.phases.anchor.base + cfg.phases.anchor.perShare * 0.6 - 40) / cfg.phases.pull)).toBeLessThan(1);
  });

  it('picks by weight', () => {
    const w = { rise: 1, steady: 2, fall: 1 };
    expect([0, 0.24, 0.26, 0.74, 0.76, 0.999].map((u) => pickPhase(w, u))).toEqual([
      'rise', 'rise', 'steady', 'steady', 'fall', 'fall',
    ]);
  });

  it('facts are 0-1 and name the strongest reason', () => {
    const ctx = setup();
    const g = npcs(ctx)[0]!;
    for (const id of g.memberIds) ctx.world.members[id]!.age = 20;
    g.stats.cohesion = 0;
    const facts = phaseFacts(ctx.world, ctx.data, g);
    for (const v of Object.values(facts)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(facts.youth).toBe(1);
    expect(strongestFact(facts, RISE_CAUSES)).toBe('youth');
    expect(strongestFact(facts, FALL_CAUSES)).toBe('quarrels');
  });

  it('every month a phase moves respect, reputation and size of the NPC groups only', () => {
    const ctx = setup();
    const [a, b] = npcs(ctx) as [Group, Group];
    phase(ctx, a, 'rise');
    phase(ctx, b, 'fall');
    const mine = structuredClone(ours(ctx).stats);
    const before = [structuredClone(a), structuredClone(b)] as const;
    livePhases(ctx);
    expect(a.stats.respect).toBeCloseTo(before[0].stats.respect + cfg.phases.respect.rise);
    expect(b.stats.reputation).toBeCloseTo(before[1].stats.reputation + cfg.phases.reputation.fall);
    expect(sizeOf(a)).toBe(sizeOf(before[0]) + Math.round(sizeOf(before[0]) * cfg.phases.size.rise));
    expect(ours(ctx).stats).toEqual(mine);
    expect(curvaState(ctx.world).phases[ours(ctx).id]).toBeUndefined();
  });

  it('a new phase is news, never a message; the first one is silent', () => {
    // Only falls exist.
    const ctx = setup((d) => (d.balance.curva.phases.weights = { rise: 0, steady: 0, fall: 1 }));
    const g = npcs(ctx)[0]!;
    livePhases(ctx);
    expect(ctx.world.news.filter((n) => n.titleKey.startsWith(`${MSG}.`))).toHaveLength(0);
    curvaState(ctx.world).phases[g.id] = { kind: 'rise', cause: 'youth', since: '2026-05-31', until: MONTH_END };
    const inbox = ctx.world.inbox.length;
    livePhases(ctx);
    const p = curvaState(ctx.world).phases[g.id]!;
    expect(p.kind).toBe('fall');
    expect(FALL_CAUSES).toContain(p.cause);
    expect(p.until > MONTH_END).toBe(true);
    const news = ctx.world.news.filter((n) => n.titleKey.startsWith(`${MSG}.fall.${p.cause}`));
    expect(news.map((n) => n.params?.group)).toEqual([g.name]);
    expect(ctx.world.inbox).toHaveLength(inbox);
  });

  it('the respect of NPC groups has no other drift; the protagonist keeps his', () => {
    const ctx = setup();
    const g = npcs(ctx)[0]!;
    g.stats.respect = 100;
    ours(ctx).stats.respect = 100;
    driftStanding(ctx.world, ctx.data, g);
    driftStanding(ctx.world, ctx.data, ours(ctx));
    expect(g.stats.respect).toBe(100);
    expect(ours(ctx).stats.respect).toBeLessThan(100);
  });
});

describe('contest for the centre', () => {
  function close(gap: number, relation: number): { hegemon: number; challenger: number } {
    const ctx = setup();
    const [a, b] = npcs(ctx) as [Group, Group];
    for (const g of followedGroups(ctx.world)) g.stats.respect = 10;
    a.stats.respect = 60;
    b.stats.respect = 60 - gap;
    ctx.world.fanbases[US]!.hegemonGroupId = a.id;
    relate(ctx, a, b, relation);
    contestHegemony(ctx.world, ctx.data);
    return { hegemon: a.stats.respect - 60, challenger: b.stats.respect - (60 - gap) };
  }

  it('a close challenger wears the hegemon down, a far one or an ally does not', () => {
    expect(close(0, 0)).toEqual({
      hegemon: expect.closeTo(-cfg.contest.hegemonLoss) as number,
      challenger: expect.closeTo(cfg.contest.challengerGain) as number,
    });
    expect(close(cfg.contest.range, 0)).toEqual({ hegemon: 0, challenger: 0 });
    expect(close(0, 100)).toEqual({ hegemon: 0, challenger: 0 });
  });

  it('a new hegemon lifts its people, the old one loses heart, and the curva remembers', () => {
    const ctx = setup();
    const [a] = npcs(ctx) as [Group];
    const old = ours(ctx);
    ctx.world.fanbases[US]!.hegemonGroupId = old.id;
    a.stats.respect = 100;
    old.stats.respect = 50;
    const morale = (g: Group): number => ctx.world.members[g.memberIds[0]!]!.status.morale;
    const [up, down] = [morale(a), morale(old)];
    updateHegemony(ctx, US);
    expect(morale(a)).toBeCloseTo(Math.min(100, up + cfg.hegemony.gainedMorale));
    expect(morale(old)).toBeCloseTo(down + cfg.hegemony.lostMorale);
    expect(ctx.world.curva!.story.at(-1)).toMatchObject({ kind: 'hegemony', group: a.name, other: old.name });
  });
});

describe('relations', () => {
  it('a bond lifts the relation and fades; pairs of ended groups are dropped', () => {
    const ctx = setup();
    const [a, b] = npcs(ctx) as [Group, Group];
    relate(ctx, a, b, 0);
    const plain = structuredClone(ctx.world.fanbases[US]!.groupRelations);
    updateCurvaRelations(ctx.world, ctx.data, US);
    const without = getCurvaRelation(ctx.world, US, a.id, b.id)!.value;
    ctx.world.fanbases[US]!.groupRelations = plain;
    changeLasting(ctx.world, ctx.data, a.id, b.id, { bond: 1000 });
    expect(getCurvaRelation(ctx.world, US, a.id, b.id)!.bond).toBe(cfg.bond.max);
    updateCurvaRelations(ctx.world, ctx.data, US);
    const rel = getCurvaRelation(ctx.world, US, a.id, b.id)!;
    expect(rel.value).toBeGreaterThan(without);
    expect(rel.bond).toBe(cfg.bond.max - cfg.bond.decay);
    a.dissolvedOn = MONTH_END;
    updateCurvaRelations(ctx.world, ctx.data, US);
    expect(getCurvaRelation(ctx.world, US, a.id, b.id)).toBeNull();
  });
});

describe('births and endings', () => {
  it('a new group is small, young, led, and only comes in the months and chances of the balance', () => {
    const ctx = setup((d) => (d.balance.curva.lifecycle.births.chanceByGroups = [1]));
    const before = followedGroups(ctx.world).length;
    ctx.setDate('2026-11-30');
    liveCycle(ctx);
    expect(followedGroups(ctx.world)).toHaveLength(before);
    ctx.setDate(MONTH_END);
    liveCycle(ctx);
    const born = followedGroups(ctx.world).at(-1)!;
    expect(followedGroups(ctx.world)).toHaveLength(before + 1);
    const { births } = cfg.lifecycle;
    expect(born.memberIds.length).toBeGreaterThanOrEqual(births.members.min);
    expect(born.memberIds.length).toBeLessThanOrEqual(births.members.max);
    expect(born.baseMembers).toBeLessThanOrEqual(births.baseMembers.max);
    expect(born.stats.respect).toBeLessThanOrEqual(births.respect.max);
    expect(born.roles[ROLE.groupLeader]).toHaveLength(1);
    for (const id of born.memberIds) {
      const m = ctx.world.members[id]!;
      expect(m.age).toBeGreaterThanOrEqual(births.age.min);
      expect(m.age).toBeLessThanOrEqual(births.age.max);
      expect(m.joinedOn).toBe(MONTH_END);
    }
    expect(titles(ctx)).toContain('groupMsg.founded');
    expect(ctx.world.curva!.story.at(-1)).toMatchObject({ kind: 'born', group: born.name });
  });

  it('never above the most groups a curva holds', () => {
    const ctx = setup((d) => (d.balance.curva.lifecycle.births.chanceByGroups = [1]));
    for (let i = 0; i < 10; i++) liveCycle(ctx);
    expect(followedGroups(ctx.world)).toHaveLength(cfg.lifecycle.maxGroups);
    expect(new Set(followedGroups(ctx.world).map((g) => g.name)).size).toBe(cfg.lifecycle.maxGroups);
  });

  it('a dying group joins the one it gets on best with', () => {
    const ctx = setup();
    const [a, b] = npcs(ctx) as [Group, Group];
    dying(ctx, a);
    for (const g of followedGroups(ctx.world)) if (g !== a) relate(ctx, a, g, g === b ? 80 : 20);
    const total = sizeOf(a) + sizeOf(b);
    const respect = b.stats.respect;
    const people = [...a.memberIds];
    liveCycle(ctx);
    expect(a.dissolvedOn).toBe(MONTH_END);
    expect(a.memberIds).toHaveLength(0);
    expect(sizeOf(b)).toBe(total);
    expect(b.memberIds.length).toBeLessThanOrEqual(detailedCap(ctx.world, ctx.data, b));
    expect(b.stats.respect).toBeCloseTo(respect + cfg.lifecycle.merge.respect);
    for (const id of people) {
      const m = ctx.world.members[id];
      if (m?.groupId) expect(m.roles).toEqual([ROLE.cardHolder]);
    }
    expect(titles(ctx)).toContain(`${MSG}.merged`);
    expect(titles(ctx)).not.toContain('groupMsg.dissolved');
    expect(ctx.world.curva!.story.at(-1)).toMatchObject({ kind: 'merged', group: a.name, other: b.name });
  });

  it('a group nobody gets on with is dissolved', () => {
    const ctx = setup();
    const a = npcs(ctx)[0]!;
    dying(ctx, a);
    for (const g of followedGroups(ctx.world)) relate(ctx, a, g, cfg.lifecycle.merge.minRelation - 1);
    liveCycle(ctx);
    expect(a.dissolvedOn).toBe(MONTH_END);
    expect(titles(ctx)).toContain('groupMsg.dissolved');
    expect(ctx.world.curva!.story.at(-1)).toMatchObject({ kind: 'dissolved', group: a.name });
  });

  it('never the protagonist’s group, never below the fewest groups, never a group that holds', () => {
    const ctx = setup((d) => (d.balance.curva.lifecycle.minGroups = 2));
    for (const g of followedGroups(ctx.world)) dying(ctx, g);
    for (let i = 0; i < 12; i++) liveCycle(ctx);
    expect(followedGroups(ctx.world)).toHaveLength(2);
    expect(followedGroups(ctx.world)).toContain(ours(ctx));
    const calm = setup();
    for (const g of npcs(calm)) phase(calm, g, 'steady');
    const n = followedGroups(calm.world).length;
    liveCycle(calm);
    expect(followedGroups(calm.world)).toHaveLength(n);
  });

  describe('a group that asks to join ours', () => {
    function asking(leads: boolean): { ctx: TestContext; mine: Group; a: Group } {
      const ctx = setup();
      const mine = leads ? lead(ctx) : ours(ctx);
      const a = npcs(ctx)[0]!;
      dying(ctx, a);
      for (const g of followedGroups(ctx.world)) if (g !== a) relate(ctx, a, g, g === mine ? 80 : -50);
      liveCycle(ctx);
      return { ctx, mine, a };
    }
    const answer = (ctx: TestContext, choiceId: string) =>
      executeCommand(ctx, { type: 'resolveDecision', messageId: ctx.world.events.pending[0]!.messageId, choiceId });

    it('joins at once when he does not lead, with a message', () => {
      const { ctx, a } = asking(false);
      expect(a.dissolvedOn).toBe(MONTH_END);
      expect(titles(ctx)).toContain(`${MSG}.mergedUs`);
    });

    it('waits for the leader; accepted, it joins', () => {
      const { ctx, mine, a } = asking(true);
      expect(a.dissolvedOn).toBeNull();
      expect(ctx.world.curva!.mergeOffer).toEqual({
        groupId: a.id,
        dueOn: addDays(MONTH_END, cfg.lifecycle.merge.offerDays),
      });
      expect(ctx.world.events.pending[0]!.scope.groups).toEqual({ other: a.id });
      const size = sizeOf(mine) + sizeOf(a);
      expect(answer(ctx, 'accept')).toEqual({ ok: true });
      expect(sizeOf(mine)).toBe(size);
      expect(a.dissolvedOn).toBe(MONTH_END);
      expect(ctx.world.curva!.mergeOffer).toBeNull();
      expect(titles(ctx)).toContain(`${MSG}.mergedUs`);
    });

    it('refused, it looks elsewhere at the next month end and is dissolved if nobody wants it', () => {
      const { ctx, a } = asking(true);
      answer(ctx, 'refuse');
      expect(a.dissolvedOn).toBeNull();
      ctx.setDate('2026-11-30');
      liveCycle(ctx);
      expect(a.dissolvedOn).toBe('2026-11-30');
      expect(ctx.world.curva!.mergeOffer).toBeNull();
      expect(titles(ctx)).toContain('groupMsg.dissolved');
    });
  });

  describe('what the group that ends had goes to the one that takes it in', () => {
    const owned = (g: Group): Record<string, number> =>
      Object.fromEntries(Object.keys(real.balance.items.types).map((type) => [type, stockOf(g, type)]));
    /** Cash, legal fund and material of both, not the same for the two. */
    function stocked(ctx: TestContext, from: Group, into: Group): void {
      Object.assign(from, { treasury: 1234.5, legalFund: 80 });
      Object.assign(into, { treasury: 500, legalFund: 15 });
      addItems(ctx.data, from, 'smoke', 4, 'home');
    }
    const cashOf = (g: Group) => g.ledger.at(-1)?.lines.merger;
    const fundOf = (g: Group) => g.ledger.at(-1)?.legal.merger;

    it('cash, legal fund and every piece of material, nothing made up and nothing lost', () => {
      const ctx = setup();
      const [a, b] = npcs(ctx) as [Group, Group];
      stocked(ctx, a, b);
      const [before, more] = [owned(b), owned(a)];
      mergeGroups(ctx, a, b);
      expect(b).toMatchObject({ treasury: 1734.5, legalFund: 95 });
      expect(a).toMatchObject({ treasury: 0, legalFund: 0, inventory: [] });
      expect([cashOf(a), cashOf(b)]).toEqual([-1234.5, 1234.5]);
      expect([fundOf(a), fundOf(b)]).toEqual([-80, 80]);
      for (const [type, n] of Object.entries(owned(b))) expect(n, type).toBe(before[type]! + more[type]!);
      expect(b.stats.respect).toBeLessThanOrEqual(100);
    });

    it('the material is kept where the group that takes it in keeps its own', () => {
      for (const hq of [true, false]) {
        const ctx = setup();
        const [a, b] = npcs(ctx) as [Group, Group];
        if (!hq) Object.assign(b, { hq: null, inventory: [] });
        else b.hq ??= structuredClone(followedGroups(ctx.world).find((g) => g.hq)!.hq);
        b.inventory = [];
        stocked(ctx, a, b);
        mergeGroups(ctx, a, b);
        expect(b.inventory.length).toBeGreaterThan(0);
        expect(new Set(b.inventory.map((i) => i.storage))).toEqual(new Set([hq ? 'hq' : 'home']));
      }
    });

    it.each([false, true])('ours: the message says how much cash came in, once (he leads: %s)', (leads) => {
      const ctx = setup();
      const mine = leads ? lead(ctx) : ours(ctx);
      const a = npcs(ctx)[0]!;
      dying(ctx, a);
      stocked(ctx, a, mine);
      for (const g of followedGroups(ctx.world)) if (g !== a) relate(ctx, a, g, g === mine ? 80 : -50);
      liveCycle(ctx);
      if (leads) {
        const { messageId } = ctx.world.events.pending[0]!;
        expect(executeCommand(ctx, { type: 'resolveDecision', messageId, choiceId: 'accept' })).toEqual({ ok: true });
      }
      expect(mine.treasury).toBe(1734.5);
      const told = ctx.world.inbox.filter((m) => m.money);
      expect(told.map((m) => [m.titleKey, m.money])).toEqual([[`${MSG}.mergedUs.title`, { group: 1234.5, personal: 0 }]]);
      // The month's report has a line for it, and only then.
      const report = () => {
        monthlyReportSystem.onMonthEnd!(ctx);
        return ctx.world.inbox.at(-1)!;
      };
      expect(report()).toMatchObject({ bodyKey: 'inbox.monthlyReport.detailMerger', params: { merger: 1235 } });
      ctx.setDate('2026-11-30');
      expect(report().bodyKey).toBe('inbox.monthlyReport.detail');
    });

    it('a merger between two others moves no money of ours', () => {
      const ctx = setup();
      const [a, b] = npcs(ctx) as [Group, Group];
      dying(ctx, a);
      stocked(ctx, a, b);
      const treasury = ours(ctx).treasury;
      for (const g of followedGroups(ctx.world)) if (g !== a) relate(ctx, a, g, g === b ? 80 : 20);
      liveCycle(ctx);
      expect(b.treasury).toBe(1734.5);
      expect(ours(ctx).treasury).toBe(treasury);
      expect(ctx.world.inbox.filter((m) => m.money)).toEqual([]);
    });
  });

  it('people beyond the detailed cap become base members', () => {
    const ctx = setup((d) => (d.balance.group.size.maxDetailedMembers.otherGroups = 5));
    const [a, b] = npcs(ctx) as [Group, Group];
    const total = sizeOf(a) + sizeOf(b);
    const records = b.memberIds.length;
    mergeGroups(ctx, a, b);
    expect(b.memberIds).toHaveLength(Math.max(records, 5));
    expect(sizeOf(b)).toBe(total);
  });
});

describe('trend', () => {
  it('compares the last month end with the one before the window, nothing to compare = 0 months', () => {
    const ctx = setup();
    const g = npcs(ctx)[0]!;
    expect(trendOf(ctx.world, ctx.data, g.id).months).toBe(0);
    for (let i = 0; i < 20; i++) {
      g.stats.respect = i;
      recordPoints(ctx.world, ctx.data);
      if (i === 0) expect(trendOf(ctx.world, ctx.data, g.id)).toEqual({ respect: 0, size: 0, months: 0 });
    }
    expect(ctx.world.curva!.points[g.id]).toHaveLength(cfg.keep.points);
    expect(trendOf(ctx.world, ctx.data, g.id)).toEqual({ respect: cfg.keep.trendMonths, size: 0, months: cfg.keep.trendMonths });
  });
});

describe('the other fanbases', () => {
  it('stay stationary over 40 seasons', () => {
    const ctx = testContext(real, 3, { followedClubId: US });
    const clubs = Object.keys(ctx.world.fanbases).filter((c) => c !== US);
    const measure = () => {
      const groups = clubs.flatMap((c) => ctx.world.fanbases[c]!.aggregateGroups);
      const size = groups.reduce((s, g) => s + g.size, 0);
      const mean = (f: (g: (typeof groups)[number]) => number) => groups.reduce((s, g) => s + g.size * f(g), 0) / size;
      return { size, respect: mean((g) => g.stats.respect), reputation: mean((g) => g.stats.reputation), max: Math.max(...groups.map((g) => g.size)) };
    };
    const start = measure();
    for (let y = 2027; y < 2067; y++)
      for (const m of cfg.aggregate.months) {
        ctx.setDate(`${y}-${String(m).padStart(2, '0')}-28`);
        for (const c of clubs) liveAggregate(ctx.world, ctx.data, c);
      }
    const end = measure();
    for (const key of ['size', 'respect', 'reputation'] as const) {
      expect(end[key] / start[key], key).toBeGreaterThan(0.88);
      expect(end[key] / start[key], key).toBeLessThan(1.12);
    }
    expect(end.max).toBeLessThan(start.max * 2);
    for (const c of clubs) {
      const n = ctx.world.fanbases[c]!.aggregateGroups.length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(cfg.aggregate.maxGroups);
    }
  });
});

describe('ideology', () => {
  it('a curva mirrored on the axis lives the same life', () => {
    const run = (mirror: boolean) => {
      const ctx = setup((d) => (d.balance.curva.lifecycle.births.chanceByGroups = [1]));
      if (mirror)
        for (const g of followedGroups(ctx.world)) {
          g.ideology.axis = mirrorAxis(g.ideology.axis);
          g.ideologyPosition = -g.ideologyPosition || 0;
        }
      const born = bornGroup(ctx);
      return { ctx, born };
    };
    const [a, b] = [run(false), run(true)];
    expect(b.born.name).toBe(a.born.name);
    expect(b.born.ideology).toEqual({ ...a.born.ideology, axis: mirrorAxis(a.born.ideology.axis) });
    expect(b.born.memberIds.map((id) => mirrorAxis(b.ctx.world.members[id]!.ideology.axis))).toEqual(
      a.born.memberIds.map((id) => a.ctx.world.members[id]!.ideology.axis),
    );
  });
});

describe('started games', () => {
  it('an older save without world.curva goes on, same seed same curva', () => {
    const play = (strip: boolean) => {
      const engine = GameEngine.newGame(11, real, {}, { followedClubId: US });
      continueUntil(engine, '2026-08-20');
      let e = engine;
      if (strip) {
        const file = createSaveFile(engine.world as World);
        delete (file.world as { curva?: unknown }).curva;
        e = GameEngine.fromWorld(file.world, real);
      }
      continueUntil(e, '2026-11-02');
      return e.world as World;
    };
    const old = play(true);
    expect(old.curva!.points[followedGroups(old)[0]!.id]!.length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(old.curva!.phases).length).toBeGreaterThan(0);
    const [a, b] = [play(false), play(false)];
    expect(a.curva).toEqual(b.curva);
    expect(a.fanbases).toEqual(b.fanbases);
  });

  it('the state survives export and import', async () => {
    const ctx = setup();
    livePhases(ctx);
    recordPoints(ctx.world, ctx.data);
    const back = await importSaveFile(await exportSaveFile(createSaveFile(ctx.world)));
    expect(back.world.curva).toEqual(ctx.world.curva);
  });
});
