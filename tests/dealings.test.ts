/** Money from outside the curva (sim/economy/dealings*.ts): offers in order, what they bring and cost, favours, inquiries, the way out. */
import { describe, expect, it } from 'vitest';
import itJson from '@/i18n/it.json';
import enJson from '@/i18n/en.json';
import { executeCommand } from '@/core/commands';
import { addDays } from '@/core/date';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { dealingsBalanceSchema, DEALING_KINDS, FAVOUR_KINDS, TIE_WORDS, type DealingKind } from '@/data/schemas/dealingsBalance';
import { conditionSchema, effectSchema, eventDefSchema, type Condition, type Effect, type EventDef } from '@/data/schemas/events';
import { paramsOfKeys } from '@/data/textCatalog';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { removeRole } from '@/sim/career/roles';
import { brokerOf, dealingsParams, exitCost, knowsOfDeals, monthlyIncome, nextOffer, offerFor, tieWord } from '@/sim/economy/dealings';
import { acceptDeal, inquiry, leaveDeals, pushDeals, refuseDeal } from '@/sim/economy/dealingsMoves';
import { dealingsSystem, npcOutChance, npcSaysYes } from '@/sim/economy/dealingsSystem';
import { cashForecast } from '@/sim/economy/forecast';
import { groupSize } from '@/sim/economy/groupFinance';
import { monthlyReportSystem } from '@/sim/economy/monthlyReport';
import { getEconomy } from '@/sim/economy/views';
import { evaluateCondition } from '@/sim/events/conditions';
import { missingParams } from '@/sim/events/context';
import { applyEffect } from '@/sim/events/effects';
import { followedGroups } from '@/sim/curva/queries';
import { honourOf } from '@/sim/group/honour';
import { activeGroups, groupLeaderId } from '@/sim/group/queries';
import { foundGroup } from '@/sim/group/split';
import type { Group } from '@/sim/group/types';
import { as, clubData, relation, setup } from './clubHelpers';
import { castOf, realData, type TestContext } from './helpers';
import { answer, pendingOf } from './movementHelpers';

const real = realData();
const noScope = { actors: {}, params: {} };

const chain = (id: string, conditions: Condition[], choices: Record<string, Effect[]>, defaultChoice: string): EventDef =>
  eventDefSchema.parse({
    id,
    ...castOf(id),
    phase: 'chain',
    repeatable: true,
    cooldownDays: 0,
    important: true,
    leaderOnly: true,
    expiresInDays: 7,
    conditions,
    choices: Object.entries(choices).map(([choice, effects]) => ({ id: choice, effects })),
    defaultChoice,
  }) as EventDef;

/** The questions asked from code, as the contents define them. */
const QUESTIONS: EventDef[] = [
  ...DEALING_KINDS.map((kind) =>
    chain(`df-offer-${kind}`, [{ type: 'dealings', offer: kind }], { accept: [{ type: 'dealings', op: 'accept', kind }], refuse: [{ type: 'dealings', op: 'refuse' }] }, 'refuse'),
  ),
  ...FAVOUR_KINDS.map((kind) => chain(`df-favour-${kind}`, [{ type: 'dealings', on: true }], { do: [{ type: 'dealings', op: 'favour' }], no: [{ type: 'dealings', op: 'refuseFavour' }] }, 'no')),
  chain('df-exit-door', [{ type: 'dealings', on: true }], { leave: [{ type: 'dealings', op: 'leave' }], stay: [] }, 'stay'),
];

/** Nothing happens unless a test wants it. */
const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  clubData((d) => {
    d.events = structuredClone(QUESTIONS);
    const c = d.balance.dealings;
    Object.assign(c.favour, { base: 0, dependence: 0 });
    c.door.chance = 0;
    Object.assign(c.inquiry, { base: 0, kind: 0, dependence: 0, heat: 0 });
    Object.assign(c.npc, { out: 0, inform: 0 });
    mutate(d);
  });
const plain = quiet();
const cfg = plain.balance.dealings;
const offers = quiet((d) => Object.assign(d.balance.dealings.offer, { first: 1, next: 1 }));
const favours = quiet((d) => (d.balance.dealings.favour.base = 1));

/** 31 October, in a group big and respected enough. */
function scene(data = plain, role: string = ROLE.groupLeader, seed = 7): { ctx: TestContext; group: Group } {
  const ctx = setup(data, seed);
  ctx.setDate(`${ctx.world.season}-10-31`);
  const { group } = as(ctx, role);
  Object.assign(group.stats, { respect: 50, reputation: 50, publicImage: 50, cohesion: 50, heat: 10 });
  group.baseMembers += Math.max(0, 180 - groupSize(group));
  group.treasury = 2000;
  return { ctx, group };
}

const end = (ctx: TestContext): void => dealingsSystem.onMonthEnd!(ctx);
const later = (ctx: TestContext, n: number): void => ctx.setDate(addDays(ctx.world.date, n));
const holds = (ctx: TestContext, c: Condition): boolean => evaluateCondition(ctx, c, noScope);
const asked = (ctx: TestContext): string[] => ctx.world.events.pending.map((d) => d.eventId).filter((id) => id.startsWith('df-'));
const take = (ctx: TestContext, group: Group, ...kinds: DealingKind[]): void => kinds.forEach((k) => acceptDeal(ctx, group, k));
const { text } = real;

/** Messages of dealingsMsg received, oldest first: every param their texts use must be there. */
function told(ctx: TestContext): string[] {
  const list = ctx.world.inbox.filter((m) => m.titleKey.startsWith('dealingsMsg.'));
  for (const m of list) expect(missingParams(paramsOfKeys(text, [m.titleKey, m.bodyKey]), m.params ?? {}), m.bodyKey).toEqual([]);
  return list.map((m) => m.titleKey.slice('dealingsMsg.'.length).replace(/\.title$/, ''));
}

describe('offers', () => {
  it('come in order, each after the last one has settled in', () => {
    const { ctx, group } = scene();
    for (const kind of DEALING_KINDS) {
      expect(nextOffer(ctx.world, plain, group)).toBe(kind);
      expect(DEALING_KINDS.filter((k) => holds(ctx, { type: 'dealings', offer: k }))).toEqual([kind]);
      take(ctx, group, kind);
      const next = DEALING_KINDS[DEALING_KINDS.indexOf(kind) + 1];
      expect(nextOffer(ctx.world, plain, group)).toBeNull();
      if (!next) break;
      const { days, dependence } = cfg.kinds[next].after;
      group.dealings!.dependence = 100;
      later(ctx, days - 1);
      expect(nextOffer(ctx.world, plain, group)).toBeNull();
      later(ctx, 1);
      group.dealings!.dependence = dependence - 1;
      expect(nextOffer(ctx.world, plain, group)).toBeNull();
      group.dealings!.dependence = dependence;
    }
    later(ctx, 999);
    expect(nextOffer(ctx.world, plain, group)).toBeNull();
  });

  it('not to a small group, nor to one nobody respects', () => {
    const { ctx, group } = scene();
    group.stats.respect = cfg.minRespect - 1;
    expect(nextOffer(ctx.world, plain, group)).toBeNull();
    group.stats.respect = cfg.minRespect;
    expect(nextOffer(ctx.world, plain, group)).toBe('merch');
    group.baseMembers = 0;
    group.memberIds = group.memberIds.slice(0, cfg.minPeople - 1);
    expect(nextOffer(ctx.world, plain, group)).toBeNull();
  });

  it('the leader is asked; what he reads is what he gets', () => {
    const { ctx, group } = scene(offers);
    end(ctx);
    const { scope } = pendingOf(ctx, 'df-offer-merch')!;
    const broker = brokerOf(ctx.world, offers, group);
    expect(scope.params).toMatchObject({ broker, offerMonthly: offerFor(offers, group, 'merch') });
    expect(group.dealings).toBeUndefined();
    group.baseMembers += 500;
    later(ctx, 3);
    answer(ctx, 'df-offer-merch', 'accept');
    expect(group.dealings).toMatchObject({ broker, told: true, dependence: cfg.kinds.merch.accept, deals: [{ kind: 'merch', since: ctx.world.date, monthly: scope.params.offerMonthly }] });
    expect(group.honour!.reasons.map((r) => r.kind)).toEqual(['dealingsTaken']);
    expect(told(ctx)).toEqual([]);
  });

  it('a no stops them for long, not for ever', () => {
    const { ctx, group } = scene(offers);
    end(ctx);
    answer(ctx, 'df-offer-merch', 'refuse');
    expect(honourOf(offers, group)).toBeGreaterThan(50);
    later(ctx, cfg.refused.days);
    end(ctx);
    expect(asked(ctx)).toEqual([]);
    later(ctx, 1);
    end(ctx);
    expect(asked(ctx)).toEqual(['df-offer-merch']);
  });

  it('without the event the offer falls and nothing is written down', () => {
    const { ctx, group } = scene(quiet((d) => {
      d.events = [];
      Object.assign(d.balance.dealings.offer, { first: 1, next: 1 });
      d.balance.dealings.npc.base = 0;
    }));
    end(ctx);
    expect(group.dealings).toBeUndefined();
    expect(asked(ctx)).toEqual([]);
  });
});

describe('what they bring and what they cost', () => {
  it('the money is of the same order as the dues, and has a ceiling', () => {
    const { ctx, group } = scene();
    take(ctx, group, ...DEALING_KINDS);
    const { duesPerMember, collection } = plain.balance.economy.group;
    const dues = duesPerMember * collection * groupSize(group);
    expect(monthlyIncome(group)).toBeGreaterThan(0.1 * dues);
    expect(monthlyIncome(group)).toBeLessThan(0.6 * dues);
    delete group.dealings;
    group.baseMembers = 5000;
    take(ctx, group, ...DEALING_KINDS);
    expect(monthlyIncome(group)).toBe(DEALING_KINDS.reduce((sum, k) => sum + cfg.kinds[k].max, 0));
  });

  it('the books, the report of the month and the forecast have them', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    const monthly = monthlyIncome(group);
    const expected = cashForecast(ctx.world, plain, group)[0]!.lines;
    end(ctx);
    expect(group.ledger.at(-1)!.lines.dealingsIn).toBe(monthly);
    expect(expected.dealingsIn).toBe(monthly);
    monthlyReportSystem.onMonthEnd!(ctx);
    expect(ctx.world.inbox.at(-1)).toMatchObject({ bodyKey: 'inbox.monthlyReport.detailDealings', params: { dealings: `+${monthly}` } });
  });

  it('dependence grows with time and kinds, honour and cohesion go down a little, the deeds stay the same', () => {
    const months = (kinds: DealingKind[]) => {
      const { ctx, group } = scene();
      take(ctx, group, ...kinds);
      const start = group.dealings!.dependence;
      const reasons = group.honour!.reasons.length;
      const honour = honourOf(plain, group);
      end(ctx);
      expect(group.honour!.reasons).toHaveLength(reasons);
      expect(group.stats.cohesion).toBeLessThanOrEqual(50);
      return { grown: group.dealings!.dependence - start, lost: honour - honourOf(plain, group) };
    };
    const one = months(['merch']);
    const two = months(['merch', 'tickets']);
    expect(one.grown).toBeCloseTo(cfg.kinds.merch.grow);
    expect(two.grown).toBeCloseTo(cfg.kinds.merch.grow + cfg.kinds.tickets.grow);
    expect(one.lost).toBeGreaterThan(0);
    expect(two.lost).toBeGreaterThan(one.lost);
  });

  it('a heavier kind costs more honour', () => {
    const lost = DEALING_KINDS.map((kind) => {
      const { ctx, group } = scene();
      take(ctx, group, kind);
      return 50 - honourOf(plain, group);
    });
    expect([...lost].sort((a, b) => a - b)).toEqual(lost);
    expect(new Set(lost).size).toBe(lost.length);
  });

  it('dependence is said in words, never below 0 nor above 100', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    pushDeals(group, 500);
    expect(group.dealings!.dependence).toBe(100);
    pushDeals(group, -500);
    expect(group.dealings!.dependence).toBe(0);
    expect([0, 30, 60, 100].map((d) => tieWord(plain, d))).toEqual([...TIE_WORDS]);
  });
});

describe('favours', () => {
  function favour(choice: 'do' | 'no') {
    const { ctx, group } = scene(favours);
    take(ctx, group, 'merch');
    group.dealings!.dependence = 40;
    const honour = honourOf(favours, group);
    end(ctx);
    const grown = group.dealings!.dependence;
    const kind = group.dealings!.asked!;
    expect(asked(ctx)).toEqual([`df-favour-${kind}`]);
    answer(ctx, `df-favour-${kind}`, choice);
    return { ctx, group, grown, honour };
  }

  it('done: closer to them, less honour, the money goes on', () => {
    const { ctx, group, grown, honour } = favour('do');
    expect(group.dealings).toMatchObject({ asked: null, pressure: 0, frozenUntil: null });
    expect(group.dealings!.dependence).toBeGreaterThan(grown);
    expect(honourOf(favours, group)).toBeLessThan(honour);
    end(ctx);
    // Not again so soon.
    expect(asked(ctx)).toEqual([]);
  });

  it('refused: a little freer, no money for a while, and it does not always stay without an answer', () => {
    const { ctx, group, grown } = favour('no');
    expect(group.dealings!.dependence).toBeLessThan(grown);
    expect(group.dealings!.pressure).toBeGreaterThan(0);
    group.dealings!.pressure = 1;
    later(ctx, 30);
    end(ctx);
    expect(group.ledger.find((e) => e.month === `${ctx.world.season}-11`)?.lines.dealingsIn).toBeUndefined();
    expect(told(ctx)).toHaveLength(1);
    expect(told(ctx)[0]).toMatch(/^trouble\./);
    expect(group.dealings!.pressure).toBe(0);
  });

  it('left without an answer because he leads no more: a plain no, once', () => {
    const { ctx, group } = scene(favours);
    take(ctx, group, 'merch');
    end(ctx);
    dealingsSystem.onDayStart!(ctx);
    expect(group.dealings!.asked).not.toBeNull();
    ctx.world.events.pending = [];
    dealingsSystem.onDayStart!(ctx);
    expect(group.dealings!.asked).toBeNull();
    const { pressure } = group.dealings!;
    dealingsSystem.onDayStart!(ctx);
    expect(group.dealings!.pressure).toBe(pressure);
  });
});

describe('the way out', () => {
  it('costs more with dependence and time', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    const first = exitCost(ctx.world, plain, group);
    pushDeals(group, 30);
    const tied = exitCost(ctx.world, plain, group);
    later(ctx, 365);
    const late = exitCost(ctx.world, plain, group);
    expect(first).toBeGreaterThan(0);
    expect(tied).toBeGreaterThan(first);
    expect(late).toBeGreaterThan(tied);
    later(ctx, 20 * 365);
    expect(exitCost(ctx.world, plain, group)).toBe(Math.round((cfg.exit.base + cfg.exit.dependence * group.dealings!.dependence + cfg.exit.month * cfg.exit.monthsMax) / 10) * 10);
  });

  it('with the cash for it: paid, some honour back, nobody comes for a long time', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch', 'tickets');
    const cost = exitCost(ctx.world, plain, group);
    const honour = honourOf(plain, group);
    expect(executeCommand(ctx, { type: 'leaveDealings' })).toEqual({ ok: true });
    expect(group.treasury).toBe(2000 - cost);
    expect(group.stats.respect).toBe(50);
    expect(group.dealings).toMatchObject({ deals: [], dependence: 0, pressure: 0, leftOn: ctx.world.date });
    expect(honourOf(plain, group)).toBeGreaterThan(honour);
    expect(nextOffer(ctx.world, plain, group)).toBeNull();
    expect(told(ctx)).toEqual(['left']);
    expect([holds(ctx, { type: 'dealings', on: false, leftWithin: 150 }), holds(ctx, { type: 'dealings', on: true })]).toEqual([true, false]);
    later(ctx, 151);
    expect(holds(ctx, { type: 'dealings', on: false, leftWithin: 150 })).toBe(false);
    later(ctx, cfg.exit.quietDays);
    expect(nextOffer(ctx.world, plain, group)).toBe('merch');
    expect(executeCommand(ctx, { type: 'leaveDealings' })).toEqual({ ok: false, errorKey: 'error.dealings.none' });
  });

  it('with an empty cash box too: the rest is respect, and somebody comes', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    group.treasury = 0;
    expect(executeCommand(ctx, { type: 'leaveDealings' })).toEqual({ ok: true });
    expect(group.dealings!.deals).toEqual([]);
    expect(group.stats.respect).toBeLessThan(50);
    expect(group.stats.heat).toBeGreaterThan(10);
    end(ctx);
    expect(told(ctx)).toEqual(['leftShort', expect.stringMatching(/^trouble\./)]);
  });

  it('what they were asking is withdrawn', () => {
    const { ctx, group } = scene(favours);
    take(ctx, group, 'merch');
    end(ctx);
    expect(asked(ctx)).toHaveLength(1);
    executeCommand(ctx, { type: 'leaveDealings' });
    expect(asked(ctx)).toEqual([]);
  });

  it('a favour asked to a leader who is gone does not stop the next ones', () => {
    const { ctx, group } = scene(favours);
    take(ctx, group, 'merch');
    end(ctx);
    expect(group.dealings!.asked).not.toBeNull();
    removeRole(ctx.world, favours, ctx.world.protagonistId, ROLE.groupLeader);
    expect(groupLeaderId(group)).not.toBe(ctx.world.protagonistId);
    end(ctx);
    expect(group.dealings!.asked).toBeNull();
  });

  it('the event asks for the cost he reads', () => {
    const { ctx, group } = scene(quiet((d) => (d.balance.dealings.door.chance = 1)));
    take(ctx, group, 'merch');
    end(ctx);
    expect(asked(ctx)).toEqual([]);
    group.dealings!.dependence = cfg.door.min;
    end(ctx);
    const { exitCost: cost } = pendingOf(ctx, 'df-exit-door')!.scope.params;
    const before = group.treasury;
    later(ctx, 5);
    answer(ctx, 'df-exit-door', 'leave');
    expect(before - group.treasury).toBe(cost);
    expect(told(ctx)).toEqual([]);
  });
});

describe('inquiries', () => {
  it('bring heat, a worse name and somebody stopped, and stop the money', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    const club = relation(ctx, group);
    const cases: string[] = [];
    ctx.bus.on('law:case', (e) => void cases.push(e.memberId));
    inquiry(ctx, group);
    expect(group.stats.heat).toBeGreaterThan(10);
    expect(group.stats.publicImage).toBeLessThan(50);
    expect(relation(ctx, group)).toBeLessThan(club);
    expect(cases).toHaveLength(1);
    expect(cases).not.toContain(ctx.world.protagonistId);
    expect(told(ctx)).toEqual(['inquiry']);
    expect(ctx.world.news.some((n) => n.titleKey.startsWith('news.dealings.inquiry'))).toBe(true);
    const cash = group.treasury;
    end(ctx);
    expect(group.treasury).toBe(cash);
  });

  it('are not two in a row', () => {
    const { ctx, group } = scene(quiet((d) => (d.balance.dealings.inquiry.base = 1)));
    take(ctx, group, 'merch');
    for (let i = 0; i < 5; i++) {
      end(ctx);
      later(ctx, 30);
    }
    expect(told(ctx)).toEqual(['inquiry']);
  });
});

describe('leaders who are not the protagonist', () => {
  it('the more honest and honourable, the less they say yes; the poorer, the more', () => {
    const { ctx, group } = scene(plain, ROLE.boardMember);
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    const yes = (honesty: number, cash: number, honour: number): number => {
      leader.hidden.honesty = honesty;
      group.treasury = cash;
      group.honour = { value: honour, reasons: [], month: '', moved: 0 };
      let n = 0;
      for (let i = 0; i < 300; i++) {
        later(ctx, 1);
        if (npcSaysYes(ctx, group, leader, 1)) n += 1;
      }
      return n;
    };
    expect(yes(2, 5000, 50)).toBeGreaterThan(yes(18, 5000, 50));
    expect(yes(10, 0, 50)).toBeGreaterThan(yes(10, 5000, 50));
    expect(yes(10, 5000, 10)).toBeGreaterThan(yes(10, 5000, 90));
  });

  it.each([
    [ROLE.boardMember, ['taken', 'over']],
    [ROLE.cardHolder, []],
  ])('%s: a message only for who sees the accounts', (role, messages) => {
    const { ctx, group } = scene(quiet((d) => {
      Object.assign(d.balance.dealings.offer, { first: 1, next: 0 });
      Object.assign(d.balance.dealings.npc, { base: 1, out: 1, honesty: 0, honour: 0, poor: 0, short: 1 });
    }), role);
    end(ctx);
    expect(group.dealings!.deals.map((x) => x.kind)).toEqual(['merch']);
    expect(asked(ctx)).toEqual([]);
    const { broker } = group.dealings!;
    for (let i = 0; i < 6 && group.dealings!.deals.length > 0; i++) {
      later(ctx, 30);
      end(ctx);
    }
    expect(group.dealings!.deals).toEqual([]);
    // The one who has been sent away, not the next one.
    for (const m of ctx.world.inbox.filter((x) => String(x.bodyKey).startsWith('dealingsMsg.over'))) expect(m.params?.broker).toBe(broker);
    expect(told(ctx)).toEqual(messages);
  });

  it('who works on him makes it more likely, for a while; with himself as leader it does nothing', () => {
    const d = quiet((x) => (x.balance.dealings.npc.inform = 0.2));
    const { ctx, group } = scene(d, ROLE.boardMember);
    take(ctx, group, 'merch');
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    const inform: Effect = { type: 'dealings', op: 'inform' };
    expect(npcOutChance(ctx, group, leader)).toBe(0);
    applyEffect(ctx, inform, noScope);
    const once = npcOutChance(ctx, group, leader);
    applyEffect(ctx, inform, noScope);
    expect(once).toBeGreaterThan(0);
    expect(npcOutChance(ctx, group, leader)).toBeGreaterThan(once);
    const mine = scene(d);
    take(mine.ctx, mine.group, 'merch');
    applyEffect(mine.ctx, inform, noScope);
    expect(mine.group.dealings!.doubts).toBe(0);
  });

  it('a new leader finds what there was, and is told once', () => {
    const { ctx, group } = scene(plain, ROLE.boardMember);
    take(ctx, group, 'merch');
    dealingsSystem.onDayStart!(ctx);
    expect(told(ctx)).toEqual([]);
    as(ctx, ROLE.groupLeader);
    dealingsSystem.onDayStart!(ctx);
    dealingsSystem.onDayStart!(ctx);
    expect(told(ctx)).toEqual(['inherited']);
  });

  it('the other groups of the curva too, without a word to us', () => {
    const d = quiet((x) => {
      Object.assign(x.balance.dealings.offer, { first: 1, next: 0 });
      x.balance.dealings.npc.base = 1;
      Object.assign(x.balance.dealings, { minPeople: 0, minRespect: 0 });
    });
    const { ctx, group } = scene(d);
    const other = followedGroups(ctx.world).find((g) => g.id !== group.id)!;
    other.honour = { value: 50, reasons: [], month: '', moved: 0 };
    ctx.world.members[groupLeaderId(other)!]!.hidden.honesty = 1;
    end(ctx);
    expect(other.dealings!.deals).toHaveLength(1);
    expect(told(ctx)).toEqual([]);
  });
});

describe('who sees it, and what is seen', () => {
  it.each([
    [ROLE.groupLeader, true, null],
    [ROLE.viceLeader, true, 'error.dealings.leaderOnly'],
    [ROLE.treasurer, true, 'error.dealings.leaderOnly'],
    [ROLE.boardMember, true, 'error.dealings.leaderOnly'],
    [ROLE.cardHolder, false, null],
  ])('%s: %s', (role, sees, blocked) => {
    const { ctx, group } = scene(plain, role);
    expect(getEconomy(ctx.world, plain).dealings).toBeNull();
    take(ctx, group, 'merch');
    expect(knowsOfDeals(ctx.world, plain, group)).toBe(sees);
    const view = getEconomy(ctx.world, plain).dealings;
    if (!sees) return expect(view).toBeNull();
    expect(view).toMatchObject({ broker: group.dealings!.broker, monthly: monthlyIncome(group), tie: 'loose', missing: 0, leaveBlockedKey: blocked });
    expect(JSON.stringify(view)).not.toContain('dependence');
    if (blocked) expect(executeCommand(ctx, { type: 'leaveDealings' })).toEqual({ ok: false, errorKey: blocked });
  });

  it('the name is the same while it lasts, one of the generated ones', () => {
    const { ctx, group } = scene();
    const name = dealingsParams(ctx.world, plain, group).broker;
    expect(plain.names.it.flatMap((p) => p.family)).toContain(name);
    take(ctx, group, 'merch');
    later(ctx, 400);
    expect(brokerOf(ctx.world, plain, group)).toBe(name);
  });
});

describe('older saves, splits and contents', () => {
  it('a group nobody came to has nothing written down, and nothing moves by itself', () => {
    const { ctx } = scene();
    const before = structuredClone(ctx.world);
    const rng = ctx.rng.getState();
    dealingsSystem.onDayStart!(ctx);
    end(ctx);
    expect(ctx.world).toEqual(before);
    expect(ctx.rng.getState()).toEqual(rng);
    expect(activeGroups(ctx.world).every((g) => g.dealings === undefined)).toBe(true);
  });

  it('it is in the save', () => {
    const { ctx, group } = scene();
    take(ctx, group, 'merch');
    const parsed = parseSaveFile(JSON.parse(JSON.stringify(createSaveFile(ctx.world)))) as unknown as { world: typeof ctx.world };
    expect(parsed.world.groups[group.id]!.dealings).toEqual(group.dealings);
  });

  it('who walks out takes no deals along, and half of the honour the group had', () => {
    const { ctx, group } = scene(plain, ROLE.boardMember);
    take(ctx, group, 'lenders');
    const founder = group.memberIds.find((id) => id !== ctx.world.protagonistId && id !== groupLeaderId(group))!;
    for (const r of [...ctx.world.members[founder]!.roles]) removeRole(ctx.world, plain, founder, r);
    const born = foundGroup(ctx, founder, [], { parent: group, splitFrom: group.id });
    expect(born.dealings).toBeUndefined();
    expect(honourOf(plain, born)).toBeCloseTo(50 + (honourOf(plain, group) - 50) * plain.balance.honour.inherit, 1);
  });

  it('same seed, same months', () => {
    const data = clubData((d) => {
      d.events = structuredClone(QUESTIONS);
      Object.assign(d.balance.dealings.offer, { first: 0.5, next: 0.5 });
      Object.assign(d.balance.dealings, { minPeople: 0, minRespect: 0 });
    });
    const run = () => {
      const { ctx } = scene(data, ROLE.cardHolder);
      for (let i = 0; i < 36; i++) {
        end(ctx);
        later(ctx, 30);
      }
      return activeGroups(ctx.world).map((g) => g.dealings ?? null);
    };
    const first = run();
    expect(run()).toEqual(first);
    expect(first.some((s) => s !== null)).toBe(true);
  });

  it('conditions and effects that mean nothing are refused, the numbers of the game are good', () => {
    expect(dealingsBalanceSchema.safeParse(real.balance.dealings).success).toBe(true);
    for (const e of [{ op: 'accept' }, { op: 'refuse', kind: 'merch' }, { op: 'push' }, { op: 'leave', delta: 3 }]) expect(effectSchema.safeParse({ type: 'dealings', ...e }).success, JSON.stringify(e)).toBe(false);
    expect(conditionSchema.safeParse({ type: 'dealings', kinds: [] }).success).toBe(false);
    expect(conditionSchema.safeParse({ type: 'dealings', on: true, min: 20, kinds: ['tickets'] }).success).toBe(true);
  });

  it('a no and an exit from nothing change nothing that should not', () => {
    const { ctx, group } = scene();
    expect(leaveDeals(ctx, group)).toBeNull();
    refuseDeal(ctx, group);
    expect(group.dealings).toMatchObject({ deals: [], dependence: 0 });
    expect(group.treasury).toBe(2000);
  });

  it('every label is there in both languages', () => {
    for (const t of [itJson, enJson]) {
      expect(Object.keys(t.dealingsUi.kind)).toEqual([...DEALING_KINDS]);
      expect(Object.keys(t.dealingsUi.tie)).toEqual([...TIE_WORDS]);
      for (const k of ['dealingsIn', 'dealingsOut'] as const) expect(t.groupUi.finance[k] && t.guide.word.finance[k]).toBeTruthy();
    }
  });
});
