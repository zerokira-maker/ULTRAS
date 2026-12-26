/** The place of a group (M8, block 5): taken, changed, lost, what it gives, who decides, the events about it. */
import { describe, expect, it } from 'vitest';
import type { World } from '@/core/world';
import { runMonthEnd } from './hqHelpers';
import { GameEngine } from '@/core/engine';
import { ROLE } from '@/data/schemas/content';
import { HQ_LEVELS, type HqLevel } from '@/data/schemas/hqBalance';
import { paramsOfKeys } from '@/data/textCatalog';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { prepDays } from '@/sim/club/agreements';
import { npcChoreographies } from '@/sim/curva/spending';
import { mergeGroups } from '@/sim/curva/lifecycle';
import { followedGroups } from '@/sim/curva/queries';
import { cashForecast } from '@/sim/economy/forecast';
import { missingParams } from '@/sim/events/context';
import { eventDef, eventNeeds, fireEvent, prepareEvent, resolveDecision } from '@/sim/events/engine';
import { cohesionTerms } from '@/sim/group/cohesion';
import { biggerPlace, capacityOf, cheaperPlace, HQ_ERRORS, hqErrorKey, moveCost, proposalOdds, rentOf, steadyBalance, workshopDays } from '@/sim/group/hq';
import { checkRent, reviewHq } from '@/sim/group/hqMoves';
import { hqSystem } from '@/sim/group/hqSystem';
import { getHqView } from '@/sim/group/hqViews';
import { addItems, roomInHq, stockOf, unitsInHq } from '@/sim/group/inventory';
import { groupLeaderId } from '@/sim/group/queries';
import { newHq, type Group } from '@/sim/group/types';
import type { Match } from '@/sim/football/types';
import { planOf } from '@/sim/support/planBase';
import it_ from '@/i18n/it.json';
import { as, clubData, ourMatches, send, setup } from './clubHelpers';
import { dataWith, realData, type TestContext } from './helpers';

const data = realData();
const quiet = clubData();
const error = (key: string) => ({ ok: false, errorKey: `error.hq.${key}` });
const units = (g: Group) => g.inventory.reduce((n, i) => n + i.quantity, 0);
const athome = (g: Group) => g.inventory.filter((i) => i.storage === 'home').reduce((n, i) => n + i.quantity, 0);

/** Our group with this place, this cash and an empty store. */
function led(role: string, place: HqLevel | null, treasury = 20_000, d = quiet): { ctx: TestContext; group: Group } {
  const ctx = setup(d);
  const { group } = as(ctx, role);
  Object.assign(group, { hq: place && newHq(place), treasury, inventory: [] });
  return { ctx, group };
}
const MSG = 'hqMsg.';
const NEWS = ['news', 'hq', ''].join('.');
/** Names of the hq messages, oldest first; every param their texts use must be there. */
function told({ world }: { world: World }, prefix = MSG): string[] {
  const list = (prefix === MSG ? world.inbox : world.news).filter((m) => m.titleKey.startsWith(prefix));
  for (const m of list) expect(missingParams(paramsOfKeys(data.text, [m.titleKey, m.bodyKey]), m.params), m.bodyKey).toEqual([]);
  return list.map((m) => m.titleKey.slice(prefix.length).split('.')[0]!);
}
/** This many people pay the dues, no more. */
const shrink = (group: Group, people: number): void => void Object.assign(group, { baseMembers: 0, memberIds: group.memberIds.slice(0, people) });
const setHq = (ctx: TestContext, level: HqLevel | null) => send(ctx, 'setHq', { level });

describe('the leader moves the group', () => {
  it('takes the first place: pays in advance, brings in the material, as much as fits', () => {
    const { ctx, group } = led(ROLE.groupLeader, null);
    addItems(data, group, 'flag', 30, 'home');
    addItems(data, group, 'flare', 5, 'home');
    expect(setHq(ctx, 'garage')).toEqual({ ok: true });
    expect(group.hq).toEqual({ level: 'garage', owed: 0 });
    expect(group.hqChangedOn).toBe(ctx.world.date);
    expect(group.treasury).toBe(20_000 - data.balance.hq.advanceMonths * rentOf(data, 'garage'));
    expect(group.ledger.at(-1)!.lines.rent).toBe(-data.balance.hq.advanceMonths * rentOf(data, 'garage'));
    // What the police look for goes in first; what does not fit stays where it was.
    expect(stockOf(group, 'flare', 'hq')).toBe(5);
    expect(unitsInHq(group)).toBe(capacityOf(data, 'garage'));
    expect(units(group)).toBe(35);
    expect(told(ctx)).toEqual(['taken']);
    expect(told(ctx, NEWS)).toEqual(['taken']);
    expect(ctx.world.inbox.at(-1)!.money).toEqual({ group: group.treasury - 20_000, personal: 0 });
  });

  it('a smaller place sends the surplus home, legal material first; without one everything goes', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'full');
    addItems(data, group, 'flag', 60);
    addItems(data, group, 'smoke', 10);
    expect(athome(group)).toBe(0);
    setHq(ctx, 'garage');
    expect(unitsInHq(group)).toBe(capacityOf(data, 'garage'));
    expect(stockOf(group, 'smoke', 'hq')).toBe(10);
    expect(ctx.world.inbox.at(-1)!.bodyKey).toBe(`${MSG}changed.bodyHome`);
    setHq(ctx, null);
    expect(group.hq).toBeNull();
    expect(athome(group)).toBe(70);
    expect(told(ctx)).toEqual(['changed', 'left']);
  });

  it('up to a bigger place everything that was left in the homes comes in, unless the police are at the door', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage');
    addItems(data, group, 'flag', 35);
    expect(athome(group)).toBe(15);
    setHq(ctx, 'small');
    expect(athome(group)).toBe(0);
    expect(ctx.world.inbox.at(-1)!.bodyKey).toBe(`${MSG}changed.body`);

    const search = led(ROLE.groupLeader, null);
    addItems(data, search.group, 'flag', 5, 'home');
    fireEvent(search.ctx, eventDef(data, 'lw-home-search')!, { actors: {}, params: {} });
    setHq(search.ctx, 'garage');
    expect(athome(search.group)).toBe(5);
    expect(search.ctx.world.inbox.at(-1)!.bodyKey).toBe(`${MSG}taken.bodySearch`);
  });

  it('what he owes is paid with the move, and too little cash stops it', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'small');
    group.hq!.owed = 100;
    const cost = moveCost(data, group, 'garage');
    expect(cost).toBe(100 + data.balance.hq.advanceMonths * rentOf(data, 'garage'));
    group.treasury = cost - 1;
    expect(setHq(ctx, 'garage')).toEqual(error('noMoney'));
    group.treasury = cost;
    expect(setHq(ctx, 'garage')).toEqual({ ok: true });
    expect(group).toMatchObject({ treasury: 0, hq: { level: 'garage', owed: 0 } });
    expect(setHq(ctx, 'garage')).toEqual(error('same'));
  });
});

describe('the hq-manager proposes', () => {
  it('nobody else can', () => {
    const { ctx } = led('card-holder', 'small');
    expect(setHq(ctx, 'full')).toEqual(error('role'));
    expect(send(setup(quiet), 'setHq', { level: 'full' })).toEqual(error('notMember'));
    for (const e of HQ_ERRORS) expect(it_.error.hq[e], hqErrorKey(e)).toBeTruthy();
  });

  it('a yes moves the group, a no closes the matter for a while', () => {
    const always = (yes: boolean) => clubData((d) => Object.assign(d.balance.hq.proposal, { slope: 1000, sense: 0, relation: 0, skill: yes ? 1 : -1 }));
    for (const yes of [true, false]) {
      const { ctx, group } = led(ROLE.hqManager, 'small', 20_000, always(yes));
      Object.assign(ctx.world.members[ctx.world.protagonistId]!.attributes, { organization: 15, negotiation: 15 });
      expect(setHq(ctx, 'full')).toEqual({ ok: true });
      expect(group.hq!.level).toBe(yes ? 'full' : 'small');
      expect(told(ctx)).toEqual([yes ? 'changed' : 'refused']);
      if (yes) continue;
      expect(group.treasury).toBe(20_000);
      expect(setHq(ctx, null)).toEqual(error('refused'));
      expect(getHqView(ctx.world, ctx.data, group).places.every((p) => p.current || p.blockedKey === hqErrorKey('refused'))).toBe(true);
      ctx.setDate('2026-12-31');
      setHq(ctx, null);
      expect(told(ctx)).toEqual(['refused', 'refusedNone']);
    }
  });

  it('a no to a smaller place says so', () => {
    const { ctx } = led(ROLE.hqManager, 'full', 20_000, clubData((d) => Object.assign(d.balance.hq.proposal, { slope: 1000, sense: 1, relation: 0, skill: 0 })));
    setHq(ctx, 'garage');
    expect(told(ctx)).toEqual(['refused']);
    expect(ctx.world.inbox.at(-1)!.bodyKey).toBe(`${MSG}refused.bodySmaller`);
  });

  it('the odds follow the cash, the relation and what he can do', () => {
    const { ctx, group } = led(ROLE.hqManager, 'small');
    const { world } = ctx;
    group.baseMembers = 200;
    const odds = () => proposalOdds(world, data, group, 'full');
    const rich = odds();
    expect(rich).toBeGreaterThan(data.balance.hq.proposal.likely);
    group.treasury = moveCost(data, group, 'full');
    expect(odds()).toBeLessThan(rich);
    // Giving up a place the group can pay makes no sense to anybody.
    group.treasury = 20_000;
    expect(proposalOdds(world, data, group, null)).toBeLessThan(data.balance.hq.proposal.unlikely);
    const me = world.members[world.protagonistId]!;
    Object.assign(me.attributes, { organization: 1, negotiation: 1 });
    const clumsy = odds();
    Object.assign(me.attributes, { organization: 20, negotiation: 20 });
    expect(odds()).toBeGreaterThan(clumsy);
  });
});

describe('the rent', () => {
  /** Nothing comes in: only the rent counts. */
  const broke = clubData((d) => Object.assign(d.balance.economy.group, { duesPerMember: 0, cardFee: 0, materialPerMember: 0, bar: { none: 0, garage: 0, small: 0, full: 0 } }));

  it('what is not paid is owed and asked for again; after two months the place is lost', () => {
    const { ctx, group } = led('card-holder', 'small', 100, broke);
    addItems(data, group, 'flag', 12);
    const rent = rentOf(data, 'small');
    const { cohesion, respect } = group.stats;
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    leader.status.respect = 60;
    runMonthEnd(ctx, '2026-08-31');
    expect(group.hq).toEqual({ level: 'small', owed: rent - 100 });
    expect(group.treasury).toBe(0);
    expect(told(ctx)).toEqual(['late']);
    expect(ctx.world.inbox.at(-1)!.important).toBe(true);

    // Part of it comes in: the debt grows by what is missing only.
    group.treasury = 50;
    runMonthEnd(ctx, '2026-09-30');
    expect(group.hq!.owed).toBe(2 * rent - 150);
    runMonthEnd(ctx, '2026-10-31');
    expect(group.hq).toBeNull();
    expect(told(ctx)).toEqual(['late', 'late', 'evicted']);
    expect(told(ctx, NEWS)).toEqual(['evicted']);
    expect(athome(group)).toBe(12);
    const cfg = data.balance.hq.evicted;
    expect(group.stats.cohesion).toBeCloseTo(cohesion + cfg.cohesion, 5);
    expect(group.stats.respect).toBeCloseTo(respect + cfg.respect, 5);
    expect(leader.status.respect).toBe(60 + cfg.leaderRespect);
    // No place, no rent, no debt.
    group.treasury = 500;
    runMonthEnd(ctx, '2026-11-30');
    expect(group.treasury).toBe(500);
  });

  it('two whole months without paying are enough, and paying clears the debt', () => {
    const { ctx, group } = led('card-holder', 'garage', 0, broke);
    runMonthEnd(ctx, '2026-08-31');
    expect(group.hq!.owed).toBe(rentOf(data, 'garage'));
    group.treasury = 1000;
    runMonthEnd(ctx, '2026-09-30');
    expect(group).toMatchObject({ treasury: 1000 - 2 * rentOf(data, 'garage'), hq: { owed: 0 } });
    group.treasury = 0;
    runMonthEnd(ctx, '2026-10-31');
    runMonthEnd(ctx, '2026-11-30');
    expect(group.hq).toBeNull();
  });

  it('is in the forecast, debt included', () => {
    const { ctx, group } = led('card-holder', 'small', 5000, broke);
    group.hq!.owed = 120;
    const rent = rentOf(data, 'small');
    expect(cashForecast(ctx.world, ctx.data, group).slice(0, 2).map((m) => m.lines.rent)).toEqual([-(rent + 120), -rent]);
  });

  it('the other groups lose theirs by the same rule: news, no message', () => {
    const { ctx } = led('card-holder', 'small', 5000, broke);
    const other = followedGroups(ctx.world).find((g) => g.id !== ctx.world.members[ctx.world.protagonistId]!.groupId)!;
    Object.assign(other, { hq: newHq('garage'), treasury: 0 });
    runMonthEnd(ctx, '2026-08-31');
    expect(other.hq!.owed).toBeGreaterThan(0);
    runMonthEnd(ctx, '2026-09-30');
    expect(other.hq).toBeNull();
    expect(told(ctx)).toEqual([]);
    expect(told(ctx, NEWS)).toEqual(['evicted']);
  });
});

describe('what a place gives', () => {
  it('no more units than fit, whatever way they come in', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage');
    const room = capacityOf(data, 'garage');
    addItems(data, group, 'flag', room + 7);
    expect([unitsInHq(group), athome(group)]).toEqual([room, 7]);
    addItems(data, group, 'smoke', 3, 'hq');
    expect(stockOf(group, 'smoke', 'home')).toBe(3);
    const move = (itemId: string, storage: string, quantity: number) => send(ctx, 'moveItems', { itemId, storage, quantity });
    expect(move('smoke@home', 'hq', 1)).toEqual({ ok: false, errorKey: 'error.inventory.hqFull' });
    expect(move('flag@hq', 'home', 2)).toEqual({ ok: true });
    expect(move('smoke@home', 'hq', 3)).toEqual({ ok: false, errorKey: 'error.inventory.hqFull' });
    expect(move('smoke@home', 'hq', 2)).toEqual({ ok: true });
    expect(roomInHq(data, group)).toBe(0);
  });

  it('a workshop saves days, also to the other groups', () => {
    const { ctx, group } = led('card-holder', null);
    const days = [null, ...HQ_LEVELS].map((l) => {
      group.hq = l && newHq(l);
      return prepDays(ctx.world, data, 20);
    });
    expect(days).toEqual([20, 18, 16, 13]);
    expect(workshopDays(data, null, 7)).toBe(7);

    // A choreography that takes three weeks: only who has a workshop is ready for a match two weeks after the last.
    const long = clubData((d) => {
      Object.assign(d.balance.economy.spending.choreography, { chance: 1, exclude: [] });
      d.content.choreographies.choreographies = d.content.choreographies.choreographies.slice(0, 1).map((c) => ({ ...c, cost: 100, people: 1, prepDays: 21, illegal: false }));
    });
    for (const [level, shows] of [[null, false], ['full', true]] as const) {
      const c = setup(long);
      as(c, 'card-holder');
      ourMatches(c.world, true).forEach((m, i) => {
        if (i > 1) m.date = '2027-03-01';
        else Object.assign(m, { date: ['2026-10-04', '2026-10-18'][i], result: { home: 1, away: 0 } });
      });
      const other = followedGroups(c.world).find((g) => g.id !== c.world.members[c.world.protagonistId]!.groupId)!;
      Object.assign(other, { hq: level && newHq(level), treasury: 50_000 });
      c.setDate('2026-10-18');
      npcChoreographies(c);
      expect(other.treasury < 50_000, String(level)).toBe(shows);
    }
  });

  it('a meeting room raises the cohesion the group tends to', () => {
    const { ctx, group } = led('card-holder', null);
    const { target } = cohesionTerms(ctx.world, data, group);
    group.hq = newHq('full');
    const terms = cohesionTerms(ctx.world, data, group);
    expect(terms.meetingRoom).toBe(data.balance.hq.meetingRoom.full);
    expect(terms.target).toBeCloseTo(Math.min(100, target + data.balance.hq.meetingRoom.full), 1);
  });
});

describe('a leader who is not the protagonist', () => {
  const eager = clubData((d) => {
    d.balance.hq.npc.growChance = 1;
  });

  it('grows one step at a time, only when the group can keep the place', () => {
    const { ctx, group } = led('card-holder', null, 0, eager);
    group.baseMembers = 100;
    reviewHq(ctx, group);
    expect(group.hq).toBeNull();
    group.treasury = 5000;
    reviewHq(ctx, group);
    expect(group.hq!.level).toBe('garage');
    // Not again right away.
    reviewHq(ctx, group);
    expect(group.hq!.level).toBe('garage');
    group.hqChangedOn = '2025-01-01';
    expect(biggerPlace(ctx.world, eager, group)).toBe('small');
    // It could pay it, with too little left over.
    shrink(group, 60);
    expect(steadyBalance(eager, group, 'small')).toBeGreaterThan(0);
    expect(steadyBalance(eager, group, 'small')).toBeLessThan(eager.balance.hq.npc.spare * rentOf(eager, 'small'));
    expect(biggerPlace(ctx.world, eager, group)).toBeNull();
  });

  it('gives up what is too much for the best place it can keep', () => {
    const { ctx, group } = led('card-holder', 'full', 5000, eager);
    shrink(group, 30);
    expect(cheaperPlace(eager, group)).toBeUndefined();
    group.treasury = 700;
    expect(cheaperPlace(eager, group)).toBe('garage');
    ctx.world.members[groupLeaderId(group)!]!.attributes.organization = 20;
    ctx.setDate(`2026-09-0${data.balance.hq.npc.day}`);
    hqSystem.onDayStart!(ctx);
    expect(group.hq!.level).toBe('garage');
    group.hq = newHq('small');
    Object.assign(group, { treasury: 10 });
    expect(cheaperPlace(eager, group)).toBeNull();
  });

  it('waits when the hq-manager is the protagonist, and never decides for him when he leads', () => {
    for (const role of [ROLE.hqManager, ROLE.groupLeader]) {
      const { ctx, group } = led(role, 'garage', 9000, eager);
      group.baseMembers = 100;
      reviewHq(ctx, group);
      expect(group.hq!.level).toBe('garage');
    }
    const { ctx, group } = led(ROLE.groupLeader, 'full', 0, eager);
    shrink(group, 30);
    reviewHq(ctx, group);
    expect(group.hq!.level).toBe('full');
  });

  it('a group that ends leaves its place', () => {
    const { ctx } = led('card-holder', 'small');
    const [a, b] = followedGroups(ctx.world) as [Group, Group];
    a.hq = newHq('garage');
    mergeGroups(ctx, a, b);
    expect(a.hq).toBeNull();
  });
});

describe('what was chosen for the next match', () => {
  it('goes along when the material changes storage, never more than there is', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage');
    addItems(data, group, 'flare', 5, 'hq');
    addItems(data, group, 'flag', 12, 'hq');
    const [next, played] = ourMatches(ctx.world, true) as [Match, Match];
    const carried = planOf(ctx.world, next.id);
    carried.carried = { 'flare@hq': 3, 'flag@hq': 4 };
    const sealed = Object.assign(planOf(ctx.world, played.id), { carried: { 'flare@hq': 1 }, settled: true });
    setHq(ctx, null);
    expect(carried.carried).toEqual({ 'flare@home': 3, 'flag@home': 4 });
    expect(sealed.carried).toEqual({ 'flare@hq': 1 });
    setHq(ctx, 'garage');
    expect(carried.carried).toEqual({ 'flare@hq': 3, 'flag@hq': 4 });

    // Two of the five go home: three are still where they were chosen. Then only one is left there.
    send(ctx, 'moveItems', { itemId: 'flare@hq', storage: 'home', quantity: 2 });
    expect(carried.carried['flare@hq']).toBe(3);
    send(ctx, 'moveItems', { itemId: 'flare@hq', storage: 'home', quantity: 2 });
    expect(carried.carried).toEqual({ 'flag@hq': 4, 'flare@home': 2, 'flare@hq': 1 });
    group.inventory = [];
    addItems(data, group, 'flare', 1, 'home');
    setHq(ctx, null);
    expect(carried.carried).toEqual({ 'flare@home': 1 });
  });
});

describe('events about the place', () => {
  const HQ_EVENTS = data.events.filter((e) => e.id.startsWith('hq-'));
  const ask = (ctx: TestContext, id: string) => {
    const def = eventDef(ctx.data, id)!;
    const scope = prepareEvent(ctx, def);
    if (scope) fireEvent(ctx, def, scope);
    return scope;
  };
  const answer = (ctx: TestContext, choice: string) => resolveDecision(ctx, ctx.world.events.pending.at(-1)!.messageId, choice);

  it('are eight, with a choice always open and texts for every param', () => {
    expect(HQ_EVENTS).toHaveLength(8);
    for (const e of HQ_EVENTS) expect(e.choices.find((c) => c.id === e.defaultChoice)!.requires, e.id).toEqual([]);
  });

  it('the hq-manager offers a bigger place: the one in the text is the one that is taken', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage', 9000, data);
    group.baseMembers = 100;
    const manager = group.memberIds.find((id) => id !== ctx.world.protagonistId)!;
    ctx.world.members[manager]!.roles.push(ROLE.hqManager);
    group.roles[ROLE.hqManager] = [manager];
    const scope = ask(ctx, 'hq-bigger-offer')!;
    expect(scope.place).toBe('small');
    expect(scope.params).toMatchObject({ newRent: rentOf(data, 'small'), newCost: moveCost(data, group, 'small') });
    expect(missingParams(eventNeeds(data, eventDef(data, 'hq-bigger-offer')!), scope.params)).toEqual([]);
    const cash = group.treasury;
    expect(answer(ctx, 'take')).toEqual({ ok: true });
    expect(group.hq!.level).toBe('small');
    // Told once: the message of the move, with the cash it took.
    expect(ctx.world.inbox.at(-1)!.money!.group).toBe(group.treasury - cash);
    expect(ask(ctx, 'hq-bigger-offer')).toBeNull();
  });

  it('an offer that cannot be paid any more cannot be accepted', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage', 9000, data);
    group.baseMembers = 100;
    const manager = group.memberIds.find((id) => id !== ctx.world.protagonistId)!;
    ctx.world.members[manager]!.roles.push(ROLE.hqManager);
    ask(ctx, 'hq-bigger-offer');
    group.treasury = 10;
    expect(answer(ctx, 'take')).toMatchObject({ ok: false });
    expect(group.hq!.level).toBe('garage');
  });

  it('an offer is withdrawn when the place changes another way', () => {
    const { ctx, group } = led(ROLE.groupLeader, 'garage', 9000, data);
    group.baseMembers = 100;
    const manager = group.memberIds.find((id) => id !== ctx.world.protagonistId)!;
    ctx.world.members[manager]!.roles.push(ROLE.hqManager);
    ask(ctx, 'hq-bigger-offer');
    const { messageId } = ctx.world.events.pending.at(-1)!;
    setHq(ctx, 'full');
    expect(ctx.world.events.pending).toEqual([]);
    expect(ctx.world.inbox.find((m) => m.id === messageId)!.resolved).toBe(true);
    // Not for a group without a place: its texts speak of the one it has.
    Object.assign(group, { hq: null, hqChangedOn: null, treasury: 9000 });
    expect(ask(ctx, 'hq-bigger-offer')).toBeNull();
  });

  it('a break-in takes flags from the place only; late rent and the days without a place have theirs', () => {
    const { ctx, group } = led('card-holder', 'small', 1000, data);
    addItems(data, group, 'flag', 3, 'home');
    expect(ask(ctx, 'hq-break-in')).toBeNull();
    addItems(data, group, 'flag', 5, 'hq');
    ask(ctx, 'hq-break-in');
    expect([stockOf(group, 'flag', 'hq'), stockOf(group, 'flag', 'home')]).toEqual([2, 3]);
    expect(ask(ctx, 'hq-rent-late')).toBeNull();
    group.hq!.owed = 80;
    expect(ask(ctx, 'hq-rent-late')!.params.owed).toBe(80);
    group.hq = null;
    expect(ask(ctx, 'hq-nowhere')).toBeNull();
    group.hqChangedOn = ctx.world.date;
    expect(ask(ctx, 'hq-nowhere')).not.toBeNull();
    // What is set in the clubhouse does not happen without one.
    expect(prepareEvent(ctx, eventDef(data, 'msg-hub-rules')!)).toBeNull();
  });
});

describe('save and reload', () => {
  it('a place with rent owed comes back as it was, and the days go on the same', async () => {
    const { ctx, group } = led('card-holder', 'small', 0, dataWith(() => undefined));
    group.hq!.owed = 77.5;
    group.hqRefusedOn = '2026-07-01';
    checkRent(ctx, group);
    const engine = GameEngine.fromWorld(ctx.world, data);
    const { world } = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
    const back = (world as World).groups[group.id]!;
    expect(back.hq).toEqual({ level: 'small', owed: 77.5 });
    expect(back.hqRefusedOn).toBe('2026-07-01');
    const again = GameEngine.fromWorld(world as World, data);
    for (const e of [engine, again]) for (let i = 0; i < 6; i++) e.advanceOneDay();
    expect(again.stateHash()).toBe(engine.stateHash());
  });
});
