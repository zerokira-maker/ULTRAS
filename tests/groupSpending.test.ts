/**
 * The groups the protagonist does not run spend their cash (M8, block 1): away trips, their part of a
 * shared choreography, a choreography of their own; ours follows its leader through the match plan.
 */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { loadGameData, type GameData } from '@/data/loader';
import { rawGameData } from '@/data';
import { ROLE } from '@/data/schemas/content';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { materialCost, prepDays } from '@/sim/club/agreements';
import { clubSystem } from '@/sim/club/system';
import { commonFor } from '@/sim/curva/common';
import { followedGroups, isNpcGroup, sizeOf } from '@/sim/curva/queries';
import { curvaState } from '@/sim/curva/state';
import { curvaSystem } from '@/sim/curva/system';
import { CASH_KINDS, type CashKind } from '@/sim/economy/ledger';
import { clubDef } from '@/sim/football/defs';
import type { Match } from '@/sim/football/types';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist } from '@/sim/members/people';
import { choreographyOdds } from '@/sim/support/choreography';
import { sealPrematch, settleMatchday } from '@/sim/support/matchday';
import { planOf } from '@/sim/support/planBase';
import { defaultParticipants, defaultTransport, ensureTripPlan, groupContribution, quote } from '@/sim/trips/plan';
import { tripsSystem } from '@/sim/trips/system';
import { affairs, as, clubData, ourMatches, send, setup, US } from './clubHelpers';
import { answerPending, realData, type TestContext } from './helpers';

const RICH = 20_000;
const NEWS = ['news', 'curvaChoreography'].join('.');
const INBOX = ['inbox', 'matchday'].join('.');

/** Nothing happens by itself but the choreographies, prepared whenever they can be. */
const eager = (mutate: (d: GameData) => void = () => undefined): GameData =>
  clubData((d) => {
    d.balance.economy.spending.choreography.chance = 1;
    mutate(d);
  });
const always = eager();

const month = (date: string): string => date.slice(0, 7);
const reserveOf = (data: GameData, g: Group): number => {
  const { base, perPerson } = data.balance.economy.spending.reserve;
  return rentAside(data, g) + base + perPerson * sizeOf(g);
};
const rentAside = (data: GameData, g: Group): number =>
  data.balance.economy.spending.reserve.rentMonths * data.balance.economy.group.rent[g.hq?.level ?? 'none'];
const moved = (ctx: { world: World }, g: Group, kind: CashKind): number =>
  g.ledger?.find((e) => e.month === month(ctx.world.date))?.lines[kind] ?? 0;
const defs = (data: GameData) => data.content.choreographies.choreographies;
const defOf = (data: GameData, id: string | null) => defs(data).find((c) => c.id === id)!;
const npcs = (ctx: TestContext): Group[] => followedGroups(ctx.world).filter((g) => isNpcGroup(ctx.world, g));

/** Every group with this cash, big enough for any choreography. */
function fill(ctx: TestContext, cash: number): void {
  for (const g of followedGroups(ctx.world)) {
    g.treasury = cash;
    g.ledger = [];
    g.baseMembers = Math.max(g.baseMembers, 100);
  }
}

/** Kick-off and final whistle. */
function play(ctx: TestContext, match: Match): void {
  ctx.setDate(match.date);
  sealPrematch(ctx.world, ctx.data, match);
  match.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null } as Match['result'];
}
const evening = (ctx: TestContext): void => curvaSystem.onDayEnd!(ctx);

/** A trip decided by us for this away match, on its morning. */
function morning(ctx: TestContext, match: Match): void {
  ctx.setDate(addDays(match.date, -1));
  ensureTripPlan(ctx, match.id);
  ctx.setDate(match.date);
}

describe('the balance', () => {
  it('knows every choreography it leaves out', () => {
    const bad = structuredClone(rawGameData) as unknown as {
      balance: { economy: { spending: { choreography: { exclude: string[] } } } };
    };
    bad.balance.economy.spending.choreography.exclude = ['no-such-show'];
    expect(() => loadGameData(bad as unknown as typeof rawGameData)).toThrow(/no-such-show/);
  });
});

describe('away trips of the other groups', () => {
  const share = (ctx: TestContext, g: Group, host: string): number => {
    const { world, data } = ctx;
    const people = defaultParticipants(world, data, g, host);
    const transport = defaultTransport(world, data, host, people)!;
    return groupContribution(data, RICH, quote(world, data, transport, host, people).cost);
  };

  it('each one pays its share of its own', () => {
    const ctx = setup(always);
    const { group } = as(ctx, 'card-holder');
    const match = ourMatches(ctx.world, false)[0]!;
    morning(ctx, match);
    fill(ctx, RICH);
    tripsSystem.onDayStart!(ctx);
    expect(npcs(ctx).length).toBeGreaterThan(0);
    expect(npcs(ctx)).not.toContain(group);
    for (const g of npcs(ctx)) {
      expect(share(ctx, g, match.home)).toBeGreaterThan(0);
      expect(moved(ctx, g, 'trips')).toBeCloseTo(-share(ctx, g, match.home), 1);
      expect(g.treasury).toBeCloseTo(RICH + moved(ctx, g, 'trips'), 1);
    }
  });

  it('a ban is for everybody, a trip we call off is not', () => {
    for (const status of ['banned', 'cancelled'] as const) {
      const ctx = setup(always);
      as(ctx, 'card-holder');
      const match = ourMatches(ctx.world, false)[0]!;
      morning(ctx, match);
      fill(ctx, RICH);
      const travel = planOf(ctx.world, match.id).travel!;
      travel.status = status;
      travel.prescriptions.decided = true;
      tripsSystem.onDayStart!(ctx);
      for (const g of npcs(ctx)) expect(moved(ctx, g, 'trips') < 0, status).toBe(status === 'cancelled');
    }
  });

  it('the rent of the next months is not spent on a trip', () => {
    const ctx = setup(always);
    as(ctx, 'card-holder');
    const match = ourMatches(ctx.world, false)[0]!;
    morning(ctx, match);
    fill(ctx, 0);
    const tenants = npcs(ctx);
    for (const g of tenants) g.hq = { level: 'small' };
    const aside = rentAside(ctx.data, tenants[0]!);
    expect(aside).toBeGreaterThan(0);
    const spare = 40;
    tenants[0]!.treasury = aside;
    tenants[1]!.treasury = aside + spare;
    tripsSystem.onDayStart!(ctx);
    expect(tenants[0]!.treasury).toBe(aside);
    // The usual share, but only of what is left over the rent.
    expect(tenants[1]!.treasury).toBeCloseTo(aside + spare * (1 - ctx.data.balance.trips.plan.maxTreasuryShare), 1);
  });

  it('they travel when the protagonist is in no group, and never on another day', () => {
    const ctx = setup(always);
    const p = getProtagonist(ctx.world);
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    const match = ourMatches(ctx.world, false)[0]!;
    fill(ctx, RICH);
    ctx.setDate(addDays(match.date, -1));
    tripsSystem.onDayStart!(ctx);
    for (const g of followedGroups(ctx.world)) expect(moved(ctx, g, 'trips')).toBe(0);
    ctx.setDate(match.date);
    tripsSystem.onDayStart!(ctx);
    for (const g of followedGroups(ctx.world)) expect(moved(ctx, g, 'trips')).toBeLessThan(0);
  });
});

describe('a choreography decided by the whole curva', () => {
  function shared(data: GameData, choreographyId: string) {
    const ctx = setup(data);
    const { group } = as(ctx, ROLE.groupLeader);
    const match = ourMatches(ctx.world, true)[0]!;
    fill(ctx, RICH);
    ctx.setDate(addDays(match.date, -1));
    const plan = planOf(ctx.world, match.id);
    plan.choreographyId = choreographyId;
    plan.choreographySetOn = addDays(match.date, -60);
    curvaState(ctx.world).common = {
      matchId: match.id,
      kind: 'choreography',
      groupId: group.id,
      proposerId: ctx.world.protagonistId,
      stage: 'approved',
      dueOn: ctx.world.date,
      joined: followedGroups(ctx.world).map((g) => g.id),
      settled: false,
    };
    expect(commonFor(ctx.world, match.id, 'choreography')).not.toBeNull();
    const def = defOf(data, choreographyId);
    const own = choreographyOdds(ctx.world, data, match, plan, def, 100).cost;
    const rest = materialCost(ctx.world, data, def.cost) - own;
    const partners = npcs(ctx);
    const people = partners.reduce((sum, g) => sum + sizeOf(g), 0);
    return { ctx, match, plan, group, own, partners, part: (g: Group) => (rest * sizeOf(g)) / people };
  }
  const messages = (ctx: TestContext) => ctx.world.inbox.filter((m) => m.titleKey === `${INBOX}.sharedCost.title`);
  // No permission needed: it is never denied.
  const FREE = 'mini-flags';

  it('the partners pay what we do not, by size', () => {
    const { ctx, match, plan, group, own, partners, part } = shared(always, FREE);
    play(ctx, match);
    expect(group.treasury).toBe(RICH - own);
    let total = 0;
    for (const g of partners) {
      expect(part(g)).toBeGreaterThan(0);
      expect(moved(ctx, g, 'choreography')).toBeCloseTo(-part(g), 0);
      total -= moved(ctx, g, 'choreography');
    }
    expect(plan.prematch!.choreography!.partnersPaid).toBeCloseTo(total, 1);
    settleMatchday(ctx, match.id);
    expect(messages(ctx)).toHaveLength(1);
    expect(messages(ctx)[0]).toMatchObject({
      important: false,
      bodyKey: `${INBOX}.sharedCost.body`,
      params: { choreography: `$t(choreography.${FREE}.name)`, own, partners: Math.round(total) },
    });
  });

  it('never below zero, and nobody pays for who cannot', () => {
    const { ctx, match, plan, partners, part } = shared(always, FREE);
    const [poor, ...others] = partners as [Group, ...Group[]];
    poor.treasury = 3;
    play(ctx, match);
    expect(part(poor)).toBeGreaterThan(3);
    expect(poor.treasury).toBe(0);
    for (const g of others) expect(moved(ctx, g, 'choreography')).toBeCloseTo(-part(g), 0);
    expect(plan.prematch!.choreography!.partnersPaid).toBeCloseTo(3 + others.reduce((sum, g) => sum + part(g), 0), 0);
  });

  it('nothing when it was denied', () => {
    const never = eager((d) => {
      const a = d.balance.matchday.choreography.authorization;
      a.clubBase = 0;
      a.clubPerRelation = 0;
      a.min = 0;
    });
    const { ctx, match, plan, partners } = shared(never, 'card-mosaic');
    play(ctx, match);
    expect(plan.prematch!.choreography!.cause).toBe('denied');
    settleMatchday(ctx, match.id);
    for (const g of partners) expect(g.treasury).toBe(RICH);
    expect(plan.prematch!.choreography!.partnersPaid).toBeUndefined();
    expect(messages(ctx)).toEqual([]);
  });

  it('ours alone costs nothing to the others', () => {
    const { ctx, match, plan, partners } = shared(always, FREE);
    ctx.world.curva!.common = null;
    play(ctx, match);
    settleMatchday(ctx, match.id);
    for (const g of partners) expect(g.treasury).toBe(RICH);
    expect(plan.prematch!.choreography!.partnersPaid).toBeUndefined();
    expect(messages(ctx)).toEqual([]);
  });
});

describe('choreographies of the other groups', () => {
  function home(data = always, cash = RICH) {
    const ctx = setup(data);
    as(ctx, 'card-holder');
    fill(ctx, cash);
    return { ctx, matches: ourMatches(ctx.world, true) };
  }
  const news = (ctx: TestContext) => ctx.world.news.filter((n) => n.titleKey.startsWith(`${NEWS}.title`));

  it('one each, allowed and affordable; the dearest is in the news', () => {
    const { ctx, matches } = home();
    const match = matches[0]!;
    const before = npcs(ctx).map((g) => structuredClone(g.stats));
    play(ctx, match);
    evening(ctx);
    const { exclude, newsFrom } = always.balance.economy.spending.choreography;
    const allowed = defs(always).filter((c) => !c.illegal && !exclude.includes(c.id)).map((c) => c.cost);
    const paid = npcs(ctx).map((g) => -moved(ctx, g, 'choreography'));
    for (const cost of paid) expect(allowed).toContain(cost);
    expect(npcs(ctx).map((g) => g.stats)).toEqual(before);
    const dearest = Math.max(...paid);
    expect(dearest).toBeGreaterThanOrEqual(newsFrom);
    expect(news(ctx)).toHaveLength(1);
    const { params, scope } = news(ctx)[0]!;
    expect(scope).toBe('local');
    expect(params).toMatchObject({
      group: npcs(ctx)[paid.indexOf(dearest)]!.name,
      club: clubDef(always, US).name,
      opponent: clubDef(always, match.away).name,
    });
    const id = /^\$t\(choreography\.(.+)\.name\)$/.exec(String(params.choreography))![1]!;
    expect(defOf(always, id).cost).toBe(dearest);
  });

  it('never illegal, excluded or too cheap for its means, over many matches', () => {
    const { ctx, matches } = home();
    const { exclude, minShare } = always.balance.economy.spending.choreography;
    const all = defs(always).filter((c) => !c.illegal && !exclude.includes(c.id)).map((c) => c.cost);
    // Money for everything but the dearest.
    const budget = Math.max(...all) - 1;
    const allowed = all.filter((cost) => cost <= budget);
    const seen = new Set<number>();
    for (const match of matches) {
      fill(ctx, RICH);
      for (const g of npcs(ctx)) g.treasury = reserveOf(always, g) + budget;
      play(ctx, match);
      evening(ctx);
      for (const g of npcs(ctx)) seen.add(-moved(ctx, g, 'choreography'));
    }
    expect(seen.size).toBeGreaterThan(1);
    for (const cost of seen) {
      expect(allowed).toContain(cost);
      expect(cost).toBeGreaterThanOrEqual(minShare * Math.max(...allowed));
    }
  });

  it('at most one a month, a shared one counts', () => {
    const { ctx, matches } = home();
    const [first, second] = matches as [Match, Match];
    const next = matches.find((m) => month(m.date) > month(second.date))!;
    second.date = addDays(`${month(first.date)}-28`, 0);
    play(ctx, first);
    evening(ctx);
    const paid = npcs(ctx).map((g) => moved(ctx, g, 'choreography'));
    for (const sum of paid) expect(sum).toBeLessThan(0);
    play(ctx, second);
    evening(ctx);
    expect(npcs(ctx).map((g) => moved(ctx, g, 'choreography'))).toEqual(paid);
    play(ctx, next);
    const [sharer, ...others] = npcs(ctx) as [Group, ...Group[]];
    sharer.ledger!.push({ month: month(next.date), lines: { choreography: -10 } });
    evening(ctx);
    expect(moved(ctx, sharer, 'choreography')).toBe(-10);
    for (const g of others) expect(moved(ctx, g, 'choreography')).toBeLessThan(0);
  });

  it('never below the reserve, never more people than they are', () => {
    const { ctx, matches } = home();
    const { exclude } = always.balance.economy.spending.choreography;
    const allowed = defs(always).filter((c) => !c.illegal && !exclude.includes(c.id));
    const cheapest = Math.min(...allowed.map((c) => c.cost));
    const [poor, justEnough, tiny] = npcs(ctx) as [Group, Group, Group | undefined];
    poor.treasury = reserveOf(always, poor) + cheapest - 1;
    justEnough.treasury = reserveOf(always, justEnough) + cheapest;
    if (tiny) tiny.baseMembers = -tiny.memberIds.length + Math.min(...allowed.map((c) => c.people)) - 1;
    play(ctx, matches[0]!);
    evening(ctx);
    expect(moved(ctx, poor, 'choreography')).toBe(0);
    expect(moved(ctx, justEnough, 'choreography')).toBe(-cheapest);
    if (tiny) expect(moved(ctx, tiny, 'choreography')).toBe(0);
  });

  it('nothing away, with the sector closed, on a day without a match, or without the will', () => {
    const quiet = (ctx: TestContext) => {
      evening(ctx);
      for (const g of npcs(ctx)) expect(moved(ctx, g, 'choreography')).toBe(0);
      expect(news(ctx)).toEqual([]);
    };
    const away = home();
    play(away.ctx, ourMatches(away.ctx.world, false)[0]!);
    quiet(away.ctx);
    const closed = home();
    const match = closed.matches[0]!;
    play(closed.ctx, match);
    planOf(closed.ctx.world, match.id).prematch!.closed = 'home';
    quiet(closed.ctx);
    const idle = home();
    play(idle.ctx, idle.matches[0]!);
    idle.ctx.setDate(addDays(idle.matches[0]!.date, 1));
    quiet(idle.ctx);
    const lazy = home(eager((d) => void (d.balance.economy.spending.choreography.chance = 0)));
    play(lazy.ctx, lazy.matches[0]!);
    quiet(lazy.ctx);
  });

  it('ours is not one of them', () => {
    const { ctx, matches } = home();
    const mine = ctx.world.groups[getProtagonist(ctx.world).groupId!]!;
    play(ctx, matches[0]!);
    evening(ctx);
    expect(moved(ctx, mine, 'choreography')).toBe(0);
  });
});

describe('the leader of our group prepares a choreography', () => {
  const HORIZON = always.balance.matchday.plan.horizonDays;
  /** The first morning a home match is close enough to be planned, the protagonist with this role. */
  function ours(roleId = 'card-holder', data = always) {
    const ctx = setup(data);
    const { p, group } = as(ctx, roleId);
    fill(ctx, RICH);
    const match = ourMatches(ctx.world, true)[0]!;
    ctx.setDate(addDays(match.date, -HORIZON));
    return { ctx, p, group, match, plan: () => planOf(ctx.world, match.id) };
  }
  const start = (ctx: TestContext): void => clubSystem.onDayStart!(ctx);
  const messages = (ctx: TestContext) =>
    ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${INBOX}.leaderChoreography.`));
  const choose = (ctx: TestContext, match: Match, choreographyId: string | null) =>
    send(ctx, 'updateMatchdayPlan', { matchId: match.id, patch: { choreographyId } });

  it('writes it in the plan and tells who decided', () => {
    const { ctx, group, match, plan } = ours();
    start(ctx);
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    const def = defOf(always, plan().choreographyId);
    expect(plan()).toMatchObject({ choreographySetOn: ctx.world.date, choreographyBy: leader.id });
    expect(def.illegal).toBe(false);
    expect(always.balance.economy.spending.choreography.exclude).not.toContain(def.id);
    const cost = Math.round(materialCost(ctx.world, always, def.cost));
    expect(cost).toBeLessThanOrEqual(group.treasury - reserveOf(always, group));
    expect(group.treasury).toBe(RICH);
    expect(messages(ctx)).toHaveLength(1);
    const [m] = messages(ctx);
    expect(m!.bodyKey).toMatch(/\.body(\.v\d+)?$/);
    expect(m).toMatchObject({
      kind: 'info',
      important: false,
      params: {
        leader: fullName(leader),
        opponent: clubDef(always, match.away).name,
        choreography: `$t(choreography.${def.id}.name)`,
        cost,
      },
      people: [{ id: leader.id, name: fullName(leader) }],
    });
    expect(ctx.interrupts).toEqual([]);
    // Nothing more on the days after; the cash goes at kick-off, like any choreography.
    for (let i = 0; i < 3; i++) {
      ctx.setDate(addDays(ctx.world.date, 1));
      start(ctx);
    }
    expect(messages(ctx)).toHaveLength(1);
    play(ctx, match);
    expect(plan().prematch!.choreography!.id).toBe(def.id);
    expect(group.treasury).toBe(RICH - plan().prematch!.choreography!.paid);
  });

  it('who can still change it is told so, and his choice stays', () => {
    for (const choice of [null, 'scarf-wall']) {
      const { ctx, match, plan } = ours(ROLE.treasurer);
      start(ctx);
      expect(plan().choreographyId).not.toBeNull();
      expect(messages(ctx)[0]!.bodyKey).toMatch(/\.bodyOpen(\.v\d+)?$/);
      expect(choose(ctx, match, choice)).toEqual({ ok: true });
      ctx.setDate(addDays(ctx.world.date, 1));
      start(ctx);
      expect(plan().choreographyId).toBe(choice);
      expect(messages(ctx)).toHaveLength(1);
    }
  });

  it('never over what the protagonist had chosen, or taken away, before him', () => {
    for (const choice of [null, 'scarf-wall']) {
      const { ctx, match, plan } = ours(ROLE.treasurer);
      expect(choose(ctx, match, 'scarf-wall')).toEqual({ ok: true });
      if (choice === null) expect(choose(ctx, match, null)).toEqual({ ok: true });
      start(ctx);
      expect(plan().choreographyId).toBe(choice);
      expect(messages(ctx)).toEqual([]);
    }
  });

  it('at most one a month', () => {
    const { ctx, match, plan } = ours();
    const matches = ourMatches(ctx.world, true);
    matches[1]!.date = `${month(match.date)}-28`;
    expect(matches[1]!.date > match.date).toBe(true);
    for (const last = matches[1]!.date; ctx.world.date < last; ctx.setDate(addDays(ctx.world.date, 1))) start(ctx);
    expect(plan().choreographyId).not.toBeNull();
    expect(planOf(ctx.world, matches[1]!.id).choreographyId).toBeNull();
    // The month after, again.
    const next = matches.find((m) => month(m.date) > month(match.date))!;
    ctx.setDate(addDays(next.date, -HORIZON) > ctx.world.date ? addDays(next.date, -HORIZON) : ctx.world.date);
    start(ctx);
    expect(planOf(ctx.world, next.id).choreographyId).not.toBeNull();
  });

  it('never when it is up to the protagonist', () => {
    for (const role of [ROLE.groupLeader, ROLE.choreoHead]) {
      const { ctx, plan } = ours(role);
      start(ctx);
      expect(plan().choreographyId, role).toBeNull();
      expect(messages(ctx)).toEqual([]);
    }
  });

  it('never without a group, with a protest, a closed sector, a sealed plan, no cash or no will', () => {
    const cases: Record<string, (c: ReturnType<typeof ours>) => void> = {
      noGroup: ({ p }) => {
        p.groupId = null;
        p.career.affiliatedGroupId = null;
      },
      protest: ({ plan }) => void (plan().protest = 'silence'),
      closed: ({ ctx, match }) => {
        start(ctx); // The state of the club exists; the plan starts again below.
        ctx.world.matchdayPlans = {};
        ctx.world.inbox = [];
        affairs(ctx).closure = {
          sanctionId: 'x',
          matchId: match.id,
          left: 1,
          choice: 'home',
          attends: null,
        };
      },
      sealed: ({ ctx, match }) => void sealPrematch(ctx.world, ctx.data, match),
      poor: ({ ctx, group }) => void (group.treasury = reserveOf(ctx.data, group)),
      lazy: () => undefined,
    };
    for (const [name, prepare] of Object.entries(cases)) {
      const data = name === 'lazy' ? eager((d) => void (d.balance.economy.spending.choreography.chance = 0)) : always;
      const c = ours('card-holder', data);
      prepare(c);
      start(c.ctx);
      expect(c.plan().choreographyId, name).toBeNull();
      expect(messages(c.ctx), name).toEqual([]);
    }
  });

  it('only what can be ready in time', () => {
    const quickest = Math.min(...defs(always).filter((c) => !c.illegal).map((c) => c.prepDays));
    for (const left of [HORIZON, 8, quickest, quickest - 1]) {
      const { ctx, match, plan } = ours();
      ctx.setDate(addDays(match.date, -left));
      start(ctx);
      const id = plan().choreographyId;
      if (left < quickest) expect(id).toBeNull();
      else expect(prepDays(ctx.world, always, defOf(always, id).prepDays)).toBeLessThanOrEqual(diffDays(ctx.world.date, match.date));
    }
  });
});

describe('a season with everybody spending', () => {
  const data = realData();
  const sum = (lines: Partial<Record<CashKind, number>>): number => CASH_KINDS.reduce((t, k) => t + (lines[k] ?? 0), 0);

  /** Plays until `date`, `each` called every day. */
  function run(engine: GameEngine, date: string, each: (world: World) => void = () => undefined): World {
    while (engine.world.date < date) {
      answerPending(engine);
      engine.advanceOneDay();
      each(engine.world as World);
    }
    return engine.world as World;
  }

  it('the books of every group add up; the others travel and show something', () => {
    const engine = GameEngine.newGame(4242, data);
    // A new game starts with too little in every fund for a choreography.
    for (const g of followedGroups(engine.world as World)) g.treasury = reserveOf(data, g) + 1000;
    const start = new Map(followedGroups(engine.world as World).map((g) => [g.id, g.treasury - sum(g.ledger?.[0]?.lines ?? {})]));
    const world = run(engine, '2027-06-30', (w) => {
      for (const g of followedGroups(w)) expect(g.treasury).toBeGreaterThanOrEqual(0);
    });
    const alive = followedGroups(world).filter((g) => start.has(g.id));
    expect(alive.length).toBeGreaterThan(1);
    for (const g of alive) {
      expect(g.ledger!.length).toBeLessThanOrEqual(data.balance.economy.ledgerMonths);
      const total = g.ledger!.reduce((t, e) => t + sum(e.lines), 0);
      expect(g.treasury - start.get(g.id)!, g.name).toBeCloseTo(total, 0);
    }
    const others = alive.filter((g) => isNpcGroup(world, g));
    const spent = (g: Group, kind: CashKind): number => g.ledger!.reduce((t, e) => t + (e.lines[kind] ?? 0), 0);
    for (const g of others) expect(spent(g, 'trips'), g.name).toBeLessThan(0);
    expect(others.some((g) => spent(g, 'choreography') < 0)).toBe(true);
  }, 60_000);

  it('same seed, same state', () => {
    const hash = () => {
      const engine = GameEngine.newGame(77, data);
      run(engine, '2027-01-15');
      return engine.stateHash();
    };
    expect(hash()).toBe(hash());
  }, 60_000);

  it('a save without the new fields loads and goes on', () => {
    const engine = GameEngine.newGame(5, data);
    run(engine, '2026-11-15');
    const old = engine.exportWorld();
    for (const plan of Object.values(old.matchdayPlans)) {
      delete plan.choreographyBy;
      if (plan.prematch?.choreography) delete plan.prematch.choreography.partnersPaid;
    }
    const json = JSON.stringify(createSaveFile(old));
    const loaded = GameEngine.fromWorld(parseSaveFile(JSON.parse(json)).world, data);
    expect(run(loaded, '2027-01-15').date).toBe('2027-01-15');
  }, 60_000);
});
