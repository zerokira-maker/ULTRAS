/** Merchandise, collections and parties (M8, block 7): the store and the cash, the demand, what is left, who decides, the other groups, events. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays, weekday } from '@/core/date';
import type { World } from '@/core/world';
import { SYSTEM_ORDER } from '@/core/systemOrder';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { MERCH, merchBalanceSchema, type Merch } from '@/data/schemas/merchBalance';
import { paramsOfKeys } from '@/data/textCatalog';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { mergeGroups } from '@/sim/curva/lifecycle';
import { followedGroups } from '@/sim/curva/queries';
import { cashForecast } from '@/sim/economy/forecast';
import { partyCost, partyDate, raisedWith, response, restingUntil } from '@/sim/economy/fundraising';
import { holdCollection, holdParty, planParty, reviewFundraising } from '@/sim/economy/fundraisingMoves';
import { sumOf } from '@/sim/economy/ledger';
import { arriving, boxesAt, boxesOf, expectedSales, merchRoom, orderCost, piecesOf, priceOf, stallsToCome, totalOf, wantedBy } from '@/sim/economy/merch';
import { applyMerchEffect, fundraiserCondition, merchCondition } from '@/sim/economy/merchEvents';
import { closeMerchSeason, orderMerch, receiveOrders, renewAppetite, restockMerch } from '@/sim/economy/merchMoves';
import { merchSystem } from '@/sim/economy/merchSystem';
import { getEconomy } from '@/sim/economy/views';
import { missingParams } from '@/sim/events/context';
import { eventDef, fireEvent, prepareEvent, resolveDecision } from '@/sim/events/engine';
import type { Match } from '@/sim/football/types';
import { roomFor } from '@/sim/group/equipment';
import { rentOf } from '@/sim/group/hq';
import { getHqView } from '@/sim/group/hqViews';
import { addItems, unitsInHq } from '@/sim/group/inventory';
import { newHq, type Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { as, clubData, engineDays, engineOf, ourMatches, send, setup, US, worldOf } from './clubHelpers';
import { dataWith, realData, type TestContext } from './helpers';

const data = realData();
const quiet = clubData();
const cfg = quiet.balance.merch;
const error = (key: string) => ({ ok: false, errorKey: `error.merch.${key}` });
const fundError = (key: string) => ({ ok: false, errorKey: `error.fundraising.${key}` });

/** Our group in a small place, with this cash and nothing in store. */
function led(role: string, treasury = 5000, d = quiet): { ctx: TestContext; group: Group } {
  const ctx = setup(d);
  const { group } = as(ctx, role);
  Object.assign(group, { hq: newHq('small'), treasury, inventory: [], ledger: [] });
  return { ctx, group };
}
const others = (world: World, group: Group) => followedGroups(world).filter((g) => g.id !== group.id);
const homeMatches = (ctx: TestContext): Match[] => ourMatches(ctx.world, true).filter((m) => m.date >= ctx.world.date && !m.result);
/** The home match is played on paper and the stall does its part. */
function stall(ctx: TestContext, match: Match): void {
  ctx.setDate(match.date);
  match.result = { home: 1, away: 1, aet: false, pens: null, winnerId: null };
  merchSystem.onDayEnd!(ctx);
}
const order = (ctx: TestContext, item: Merch, batches = 1) => send(ctx, 'orderMerch', { item, batches });
/** As many boxes of stickers as there is room for (an order has at most 20). */
function fill(ctx: TestContext, group: Group): void {
  for (let room = merchRoom(quiet, group); room > 0; room = merchRoom(quiet, group)) expect(order(ctx, 'sticker', Math.min(20, room))).toEqual({ ok: true });
}
const lines = (group: Group) => group.ledger.at(-1)?.lines ?? {};
/** Names of the messages of this system; every param their texts use must be there. */
function told({ world }: { world: World }): string[] {
  const list = world.inbox.filter((m) => m.titleKey.startsWith('merchMsg.'));
  for (const m of list) expect(missingParams(paramsOfKeys(data.text, [m.titleKey, m.bodyKey]), m.params), m.bodyKey).toEqual([]);
  return list.map((m) => m.bodyKey.split('.').slice(1, 3).join('.'));
}

describe('ordering', () => {
  it('makes the news once there is enough of a type on its way, one batch at a time too', () => {
    const { ctx } = led(ROLE.groupLeader);
    const news = () => ctx.world.news.filter((n) => n.titleKey.startsWith('news.merch.newLine')).length;
    const batches = Math.ceil(cfg.newsFrom / orderCost(quiet, 'scarf', 1));
    for (let i = 0; i < batches - 1; i++) order(ctx, 'scarf');
    expect(news()).toBe(0);
    order(ctx, 'scarf');
    order(ctx, 'scarf');
    expect(news()).toBe(1);
  });

  it('is paid at once, arrives later, and is in the books', () => {
    const { ctx, group } = led(ROLE.groupLeader, 1000);
    expect(order(ctx, 'scarf', 2)).toEqual({ ok: true });
    const cost = 2 * cfg.types.scarf.batch * cfg.types.scarf.cost;
    expect(group.treasury).toBe(1000 - cost);
    expect(lines(group)).toEqual({ merchOut: -cost });
    expect(group.merch.stock.scarf).toBe(0);
    ctx.setDate(addDays(ctx.world.date, cfg.deliveryDays - 1));
    receiveOrders(ctx, group);
    expect(group.merch.stock.scarf).toBe(0);
    ctx.setDate(addDays(ctx.world.date, 1));
    receiveOrders(ctx, group);
    expect(group.merch).toMatchObject({ stock: { scarf: 2 * cfg.types.scarf.batch }, orders: [] });
  });

  it('never more than the cash, the rent money or the room', () => {
    const { ctx, group } = led(ROLE.groupLeader, orderCost(quiet, 'scarf', 1) - 1);
    expect(order(ctx, 'scarf')).toEqual(error('noMoney'));
    group.treasury = 100000;
    expect(merchRoom(quiet, group)).toBeGreaterThan(5);
    order(ctx, 'sticker', 5);
    addItems(quiet, group, 'flag', merchRoom(quiet, group) - 2);
    const room = merchRoom(quiet, group);
    expect(room).toBeLessThan(20);
    expect(order(ctx, 'sticker', room + 1)).toEqual(error('noRoom'));
    fill(ctx, group);
    // What is on its way counts already.
    expect(order(ctx, 'sticker')).toEqual(error('noRoom'));
    expect(merchRoom(quiet, group)).toBe(0);
    expect(send(ctx, 'orderMerch', { item: 'scarf', batches: 0 }).ok).toBe(false);
    expect(send(ctx, 'orderMerch', { item: 'mug', batches: 1 }).ok).toBe(false);
  });

  it('the leader and the merchandising role order, the second one with the rent aside; nobody else', () => {
    expect(order(led('card-holder').ctx, 'scarf')).toEqual(error('role'));
    expect(order(setup(quiet), 'scarf')).toEqual(error('notMember'));
    const { ctx, group } = led(ROLE.merchandising, orderCost(quiet, 'scarf', 1) + 10);
    expect(order(ctx, 'scarf')).toEqual(error('rentAside'));
    group.treasury = 5000;
    expect(order(ctx, 'scarf')).toEqual({ ok: true });
    expect(order(led(ROLE.groupLeader, orderCost(quiet, 'scarf', 1) + 10).ctx, 'scarf')).toEqual({ ok: true });
  });

  it('boxes take room but never keep a flag out: they go to the homes', () => {
    const { ctx, group } = led(ROLE.groupLeader, 100000);
    fill(ctx, group);
    ctx.setDate(addDays(ctx.world.date, cfg.deliveryDays));
    receiveOrders(ctx, group);
    const boxes = boxesOf(quiet, group);
    expect(boxes).toBeGreaterThan(0);
    const free = roomFor(quiet, group);
    expect(boxesAt(quiet, group)).toEqual({ hq: boxes, home: 0 });
    // The equipment sees the same room as with no merchandise at all.
    const { stock } = group.merch;
    group.merch.stock = piecesOf(() => 0);
    expect(roomFor(quiet, group)).toBe(free);
    group.merch.stock = stock;
    addItems(quiet, group, 'flag', free);
    const { used, capacity, boxes: inHq, boxesHome } = getHqView(ctx.world, quiet, group);
    expect(used).toBe(capacity);
    expect([inHq, boxesHome]).toEqual([capacity - unitsInHq(group), boxes - inHq]);
    expect(boxesHome).toBeGreaterThan(0);
    // Without a place everything is at home.
    group.hq = null;
    expect(boxesAt(quiet, group)).toEqual({ hq: 0, home: boxes });
  });
});

describe('selling', () => {
  it('at home matches only, what is in store and no more, at its price', () => {
    const { ctx, group } = led(ROLE.groupLeader, 1000);
    Object.assign(group.merch.stock, { scarf: 30, sticker: 5 });
    group.merch.appetite = piecesOf(() => 1);
    const away = ourMatches(ctx.world, false).find((m) => m.away === US && m.date >= ctx.world.date)!;
    stall(ctx, away);
    expect(totalOf(group.merch.sold)).toBe(0);
    for (const match of homeMatches(ctx).slice(0, 12)) {
      const before = structuredClone(group.merch);
      const cash = group.treasury;
      stall(ctx, match);
      const sold = piecesOf((t) => group.merch.sold[t] - before.sold[t]);
      for (const t of MERCH) {
        expect(sold[t]).toBeGreaterThanOrEqual(0);
        expect(group.merch.stock[t]).toBe(before.stock[t] - sold[t]);
        expect(group.merch.stock[t]).toBeGreaterThanOrEqual(0);
      }
      expect(group.treasury).toBe(cash + MERCH.reduce((sum, t) => sum + sold[t] * priceOf(quiet, t), 0));
    }
    expect(group.merch.sold.sticker).toBe(5);
    expect(told(ctx)).toContain('soldOut.body');
    expect(sumOf(Object.fromEntries(group.ledger.flatMap((e) => Object.entries(e.lines).map(([k, v]) => [`${e.month}${k}`, v]))))).toBe(group.treasury - 1000);
  });

  it('with the sector closed there is no stall', () => {
    const { ctx, group } = led(ROLE.groupLeader);
    group.merch.stock.scarf = 100;
    group.merch.appetite.scarf = 1;
    const match = homeMatches(ctx)[0]!;
    ctx.world.clubAffairs!.closure = { matchId: match.id, choice: 'home', matchesLeft: 1 } as never;
    expect(stallsToCome(ctx.world)).not.toContain(match);
    stall(ctx, match);
    expect(group.merch.stock.scarf).toBe(100);
  });

  it('the demand is limited: a season with endless stock never sells more than the group would like to have', () => {
    const { ctx, group } = led(ROLE.groupLeader);
    group.merch.stock = piecesOf(() => 100000);
    const expected = piecesOf((t) => expectedSales(ctx.world, quiet, group, t, stallsToCome(ctx.world)));
    let month = ctx.world.date.slice(0, 7);
    for (const match of homeMatches(ctx)) {
      for (; month < match.date.slice(0, 7); month = addDays(`${month}-28`, 5).slice(0, 7)) renewAppetite(quiet, group);
      stall(ctx, match);
    }
    for (const t of MERCH) {
      const wanted = wantedBy(quiet, group, t);
      expect(group.merch.sold[t], t).toBeLessThan(wanted);
      expect(group.merch.appetite[t], t).toBeLessThan(cfg.startAppetite + 0.2);
      expect(group.merch.appetite[t], t).toBeGreaterThan(0);
      // What the screen announces is what happens, more or less.
      expect(Math.abs(group.merch.sold[t] - expected[t]), t).toBeLessThan(Math.max(4, 0.35 * expected[t]));
    }
  });

  it('more people, more respect and somebody good at the stall sell more', () => {
    const { ctx, group } = led('card-holder');
    const matches = stallsToCome(ctx.world);
    const sales = () => expectedSales(ctx.world, quiet, group, 'scarf', matches);
    for (const id of [...(group.roles[ROLE.merchandising] ?? [])]) group.roles[ROLE.merchandising] = group.roles[ROLE.merchandising]!.filter((x) => x !== id);
    const nobody = sales();
    const seller = ctx.world.members[group.memberIds.find((id) => id !== ctx.world.protagonistId)!]!;
    group.roles[ROLE.merchandising] = [seller.id];
    Object.assign(seller.attributes, { moneyManagement: 20, creativity: 20 });
    const good = sales();
    expect(good).toBeGreaterThan(nobody);
    group.stats.respect = 100;
    const respected = sales();
    group.stats.respect = 0;
    expect(respected).toBeGreaterThan(sales());
    group.stats.respect = 100;
    group.baseMembers += 50;
    expect(sales()).toBeGreaterThan(respected);
  });
});

describe('what is left', () => {
  it('is old after the season, sells for less, and a season later is thrown away', () => {
    const { ctx, group } = led(ROLE.groupLeader, 1000);
    group.merch.stock.scarf = 20;
    closeMerchSeason(ctx, group);
    expect(group.merch).toMatchObject({ stock: { scarf: 0 }, old: { scarf: 20 }, sold: { scarf: 0 } });
    expect(told(ctx)).toEqual(['leftover.body']);
    expect(priceOf(quiet, 'scarf', true)).toBeLessThan(cfg.types.scarf.cost);
    group.merch.appetite.scarf = 1;
    const cash = group.treasury;
    for (const match of homeMatches(ctx).slice(0, 3)) stall(ctx, match);
    const sold = group.merch.sold.scarf;
    expect(sold).toBeGreaterThan(0);
    expect(group.treasury).toBe(cash + sold * priceOf(quiet, 'scarf', true));
    group.merch.stock.hoodie = 3;
    closeMerchSeason(ctx, group);
    expect(group.merch.old).toMatchObject({ scarf: 0, hoodie: 3 });
    expect(told(ctx)).toEqual(['leftover.body', 'leftover.bodyPoor']);
    // This year everything went: only what was old is thrown away.
    closeMerchSeason(ctx, group);
    expect(told(ctx).at(-1)).toBe('leftover.bodyThrown');
    // Nothing left, nothing said.
    closeMerchSeason(ctx, group);
    expect(told(ctx)).toHaveLength(3);
  });

  it('a group that joins another one brings its merchandise', () => {
    const { ctx, group } = led(ROLE.groupLeader);
    const from = others(ctx.world, group)[0]!;
    from.treasury = 1000;
    from.merch.stock.scarf = 7;
    from.merch.old.tshirt = 4;
    orderMerch(ctx, from, 'hoodie', 1);
    planParty(ctx, from);
    const { party } = from.fundraising;
    group.merch.stock.scarf = 3;
    mergeGroups(ctx, from, group);
    expect(group.merch).toMatchObject({ stock: { scarf: 10 }, old: { tshirt: 4 }, orders: [{ type: 'hoodie' }] });
    expect(totalOf(from.merch.stock) + totalOf(from.merch.old) + from.merch.orders.length).toBe(0);
    // The party it has paid for too.
    expect([group.fundraising.party, from.fundraising.party]).toEqual([party, null]);
  });
});

describe('the other groups', () => {
  it('order what they can sell, with the money over the rent, and never past the room', () => {
    const { ctx, group } = led(ROLE.groupLeader);
    const [rich, poor] = others(ctx.world, group) as [Group, Group];
    Object.assign(rich, { hq: newHq('small'), treasury: 3000, inventory: [], baseMembers: 60 });
    poor.hq = newHq('garage');
    poor.treasury = rentOf(quiet, 'garage');
    const matches = stallsToCome(ctx.world).slice(0, cfg.npc.matches);
    for (const g of [rich, poor]) restockMerch(ctx, g);
    expect(poor.merch.orders).toEqual([]);
    expect(rich.merch.orders.length).toBeGreaterThan(0);
    expect(3000 - rich.treasury).toBeLessThanOrEqual(cfg.npc.share * 3000);
    for (const { type, pieces } of rich.merch.orders)
      expect(pieces).toBeLessThan(expectedSales(ctx.world, quiet, rich, type, matches) + cfg.types[type].batch);
    // What is on its way counts: month after month never more than he can sell.
    for (let i = 0; i < 5; i++) restockMerch(ctx, rich);
    for (const type of MERCH) expect(arriving(rich, type), type).toBeLessThan(expectedSales(ctx.world, quiet, rich, type, matches) + cfg.types[type].batch);
    rich.inventory = [];
    addItems(quiet, rich, 'flag', 1000);
    rich.merch.orders = [];
    restockMerch(ctx, rich);
    expect(rich.merch.orders).toEqual([]);
  });

  it('nobody orders for the protagonist who runs the stall; for a simple member his leader does, and he is told', () => {
    const mine = led(ROLE.merchandising);
    restockMerch(mine.ctx, mine.group);
    expect(mine.group.merch.orders).toEqual([]);
    const { ctx, group } = led('card-holder');
    restockMerch(ctx, group);
    expect(group.merch.orders.length).toBeGreaterThan(0);
    expect(told(ctx)).toEqual(['ordered.body']);
  });
});

describe('collections', () => {
  it('bring what the group can give, cost some patience, and not twice in a row', () => {
    const { ctx, group } = led(ROLE.groupLeader, 100);
    const { mean, spread } = response(ctx.world, quiet, group, 'collection');
    const morale = getProtagonist(ctx.world).status.morale;
    expect(send(ctx, 'holdCollection')).toEqual({ ok: true });
    const raised = group.treasury - 100;
    expect(raised).toBeGreaterThanOrEqual(raisedWith(quiet, group, mean - spread));
    expect(raised).toBeLessThanOrEqual(raisedWith(quiet, group, Math.min(1, mean + spread)));
    expect(lines(group)).toEqual({ fundraising: raised });
    expect(getProtagonist(ctx.world).status.morale).toBeLessThan(morale);
    expect(told(ctx)[0]).toMatch(/^collection\./);
    expect(send(ctx, 'holdCollection')).toEqual(fundError('tooSoon'));
    ctx.setDate(addDays(ctx.world.date, cfg.collection.restDays - 1));
    expect(send(ctx, 'holdCollection')).toEqual(fundError('tooSoon'));
    ctx.setDate(addDays(ctx.world.date, 1));
    expect(restingUntil(ctx.world, quiet, group, 'collection')).toBeNull();
    expect(send(ctx, 'holdCollection')).toEqual({ ok: true });
  });

  it('are up to the leader and the treasurer, parties to the leader and the hq-manager', () => {
    expect(send(led(ROLE.treasurer).ctx, 'holdCollection')).toEqual({ ok: true });
    expect(send(led(ROLE.treasurer).ctx, 'planParty')).toEqual(fundError('roleParty'));
    expect(send(led(ROLE.hqManager).ctx, 'planParty')).toEqual({ ok: true });
    expect(send(led(ROLE.hqManager).ctx, 'holdCollection')).toEqual(fundError('roleCollection'));
    expect(send(setup(quiet), 'planParty')).toEqual(fundError('notMember'));
  });

  it('the other leaders pass the hat round when they need it, not otherwise', () => {
    const { ctx, group } = led(ROLE.groupLeader);
    const [poor, rich] = others(ctx.world, group) as [Group, Group];
    for (const g of [poor, rich]) g.hq = newHq('garage');
    poor.treasury = 20;
    rich.treasury = 20 * rentOf(quiet, 'garage');
    for (const g of [poor, rich]) reviewFundraising(ctx, g);
    expect(poor.fundraising.collectionOn).toBe(ctx.world.date);
    expect(poor.treasury).toBeGreaterThan(20);
    expect(rich.fundraising.collectionOn).toBeNull();
  });
});

describe('parties', () => {
  it('are paid at once and held on the first free Friday or Saturday', () => {
    const { ctx, group } = led(ROLE.groupLeader, 1000);
    const cost = partyCost(quiet, group);
    expect(send(ctx, 'planParty')).toEqual({ ok: true });
    expect(group.treasury).toBe(1000 - cost);
    const party = group.fundraising.party!;
    expect([5, 6]).toContain(weekday(party.date));
    expect(diffDays(ctx.world.date, party.date)).toBeGreaterThanOrEqual(cfg.party.prepDays);
    expect(ctx.world.agenda.filter((e) => e.kind === 'match' && e.date === party.date)).toEqual([]);
    expect(send(ctx, 'planParty')).toEqual(fundError('planned'));
    expect(getEconomy(ctx.world, quiet).merch!.party).toMatchObject({ plannedOn: party.date, blockedKey: 'error.fundraising.planned' });
    ctx.setDate(party.date);
    merchSystem.onDayEnd!(ctx);
    expect(group.fundraising).toMatchObject({ party: null, partyOn: party.date });
    expect(group.treasury).toBeGreaterThan(1000 - cost);
    expect(told(ctx).at(-1)).toMatch(/^party\./);
    expect(send(ctx, 'planParty')).toEqual(fundError('tooSoon'));
    group.treasury = 10;
    ctx.setDate(addDays(party.date, cfg.party.restDays));
    expect(send(ctx, 'planParty')).toEqual(fundError('noMoney'));
  });

  it('a match of ours moves it to another evening', () => {
    const { ctx } = led(ROLE.groupLeader);
    const first = partyDate(ctx.world, quiet);
    ctx.world.agenda.push({ id: 'x', date: first, kind: 'match' } as never);
    expect(partyDate(ctx.world, quiet) > first).toBe(true);
  });

  it('of another leader are told to his members, with the money that leaves', () => {
    const plenty = clubData((d) => {
      d.balance.merch.party.npcChance = 1;
      d.balance.merch.party.spend = 50;
    });
    const { ctx, group } = led(ROLE.cardHolder, 20_000, plenty);
    reviewFundraising(ctx, group);
    expect(group.fundraising.party).not.toBeNull();
    expect(told(ctx)).toEqual(['partyPlanned.body']);
    expect(ctx.world.inbox.at(-1)!.money).toMatchObject({ group: group.treasury - 20_000 });
  });

  it('a united group fills the room, a divided one does not', () => {
    const night = (cohesion: number) => {
      const { ctx, group } = led(ROLE.groupLeader, 1000);
      group.stats.cohesion = cohesion;
      planParty(ctx, group);
      const cash = group.treasury;
      ctx.setDate(group.fundraising.party!.date);
      holdParty(ctx, group);
      return { takings: group.treasury - cash, cohesion: group.stats.cohesion - cohesion, told: told(ctx) };
    };
    const good = night(95);
    const flop = night(0);
    expect(good.takings).toBeGreaterThan(flop.takings);
    expect(good).toMatchObject({ cohesion: cfg.party.goodCohesion, told: ['party.bodyGood'] });
    expect(flop).toMatchObject({ cohesion: 0, told: ['party.bodyPoor'] });
  });
});

describe('events', () => {
  it('conditions', () => {
    const { ctx, group } = led(ROLE.groupLeader, 5000);
    const merch = (c: object) => merchCondition(ctx, group, { type: 'merch', ...c });
    const fund = (c: object) => fundraiserCondition(ctx.world, group, { type: 'fundraiser', ...c });
    expect([merch({ idle: true }), merch({ idle: false }), merch({ canOrder: 'scarf' })]).toEqual([true, false, true]);
    Object.assign(group.merch.stock, { scarf: 10, hoodie: 2 });
    group.merch.old.tshirt = 6;
    group.merch.sold.sticker = 9;
    expect([merch({ idle: true }), merch({ min: 12 }), merch({ min: 13 }), merch({ item: 'hoodie', min: 3 })]).toEqual([false, true, false, false]);
    group.merch.stock = piecesOf(() => 0);
    expect(merch({ idle: true })).toBe(false);
    Object.assign(group.merch.stock, { scarf: 10, hoodie: 2 });
    expect([merch({ old: 6 }), merch({ old: 7 }), merch({ sold: 9 }), merch({ item: 'scarf', sold: 1 })]).toEqual([true, false, true, false]);
    group.treasury = 0;
    expect(merch({ canOrder: 'scarf' })).toBe(false);
    expect(merchCondition(ctx, null, { type: 'merch' })).toBe(false);
    expect([fund({ collectionWithin: 5 }), fund({ partyWithin: 0 }), fund({ partyIn: 30 })]).toEqual([false, false, false]);
    group.treasury = 5000;
    holdCollection(ctx, group);
    planParty(ctx, group);
    const { date } = group.fundraising.party!;
    expect([fund({ collectionWithin: 0 }), fund({ partyIn: diffDays(ctx.world.date, date) }), fund({ partyIn: 3 })]).toEqual([true, true, false]);
    ctx.setDate(date);
    holdParty(ctx, group);
    expect([fund({ partyWithin: 0 }), fund({ partyIn: 30 }), fund({ collectionWithin: 3 })]).toEqual([true, false, false]);
    for (const flop of [true, false]) {
      group.fundraising.partyFlop = flop;
      expect([fund({ flop: true }), fund({ flop: false })]).toEqual([flop, !flop]);
    }
  });

  it('effects never go under zero', () => {
    const { ctx, group } = led(ROLE.groupLeader, 100);
    const apply = (e: object) => applyMerchEffect(ctx, group, e as never);
    Object.assign(group.merch.stock, { scarf: 10, hoodie: 3 });
    apply({ type: 'loseMerch', item: 'scarf', share: 0.3 });
    apply({ type: 'loseMerch', item: 'hoodie', pieces: 5 });
    expect(group.merch.stock).toMatchObject({ scarf: 7, hoodie: 0 });
    // Strangers buy, and the curva wants them as before.
    const { scarf } = group.merch.appetite;
    group.merch.old.scarf = 5;
    apply({ type: 'sellMerch', item: 'scarf', pieces: 5, old: true, strangers: true });
    expect([group.merch.old.scarf, group.merch.appetite.scarf]).toEqual([0, scarf]);
    group.treasury = 100;
    apply({ type: 'sellMerch', item: 'scarf', pieces: 20 });
    expect(group.merch.stock.scarf).toBe(0);
    expect(group.merch.appetite.scarf).toBeLessThan(scarf);
    expect(group.treasury).toBe(100 + 7 * priceOf(quiet, 'scarf'));
    apply({ type: 'sellMerch', item: 'hoodie', pieces: 1 });
    expect(group.treasury).toBe(100 + 7 * priceOf(quiet, 'scarf'));
    apply({ type: 'merchAppetite', delta: -1 });
    expect(group.merch.appetite).toEqual(piecesOf(() => 0));
    apply({ type: 'orderMerch', item: 'hoodie', batches: 5 });
    expect(group.merch.orders).toEqual([]);
    // No party, no turnout to move.
    apply({ type: 'partyTurnout', delta: 0.1 });
    expect(group.fundraising.party).toBeNull();
    group.treasury = 1000;
    planParty(ctx, group);
    apply({ type: 'partyTurnout', delta: 0.1 });
    expect(group.fundraising.party).toMatchObject({ boost: 0.1 });
  });

  it('the shipped ones fire when they should, with every param, and each choice works', () => {
    const shipped = dataWith((d) => {
      d.tasks = [];
    });
    const ids = shipped.events.filter((e) => /^(merch|fund|party)-/.test(e.id)).map((e) => e.id);
    expect(ids).toHaveLength(10);
    for (const id of ids) {
      const def = eventDef(shipped, id)!;
      for (const choice of def.choices) {
        const { ctx, group } = led(ROLE.groupLeader, 5000, shipped);
        const match = homeMatches(ctx)[0]!;
        ctx.setDate(match.date);
        if (id !== 'merch-first-line') group.merch.stock = piecesOf(() => 30);
        group.merch.old = piecesOf(() => (id === 'merch-first-line' ? 0 : 15));
        group.merch.sold.scarf = 20;
        group.fundraising = { collectionOn: ctx.world.date, partyOn: ctx.world.date, partyFlop: false, party: { date: addDays(ctx.world.date, 8), boost: 0 } };
        for (const role of [ROLE.merchandising, ROLE.treasurer]) if (!group.roles[role]?.length) group.roles[role] = [group.memberIds.find((m) => m !== ctx.world.protagonistId)!];
        const p = getProtagonist(ctx.world);
        p.personalMoney = 100;
        p.career.lastMatch = { matchId: match.id, date: match.date, home: true, opponentId: match.away, outcome: 'draw', attended: true };
        const ready = prepareEvent(ctx, def);
        expect(ready, id).not.toBeNull();
        fireEvent(ctx, def, ready!);
        const message = ctx.world.inbox.findLast((m) => m.kind === 'decision')!;
        expect(missingParams(paramsOfKeys(shipped.text, [message.titleKey, message.bodyKey]), message.params), id).toEqual([]);
        expect(resolveDecision(ctx, message.id, choice.id), `${id} ${choice.id}`).toEqual({ ok: true });
        for (const pieces of [group.merch.stock, group.merch.old]) for (const t of MERCH) expect(pieces[t]).toBeGreaterThanOrEqual(0);
        expect(group.treasury).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('the whole of it', () => {
  it('runs after the equipment, and the numbers of the balance hold together', () => {
    const order = SYSTEM_ORDER.map((s) => s.id);
    expect(order.indexOf('economy.merch')).toBe(order.indexOf('group.equipment') + 1);
    const broken = structuredClone(data.balance.merch);
    broken.types.scarf.price = broken.types.scarf.cost;
    expect(merchBalanceSchema.safeParse(broken).success).toBe(false);
  });

  it('the screen: who can do what, what a batch costs, and the forecast without any of it', () => {
    const { ctx, group } = led(ROLE.groupLeader, 5000);
    const view = () => getEconomy(ctx.world, quiet).merch!;
    expect(view()).toMatchObject({ access: 'leader', collection: { mine: true, blockedKey: null }, party: { mine: true, cost: partyCost(quiet, group) } });
    const { collection, party } = view();
    expect(collection.from).toBeLessThan(collection.to);
    expect(party.guestsTo).toBeLessThanOrEqual(group.memberIds.length + group.baseMembers);
    order(ctx, 'scarf');
    expect(view().rows[0]).toMatchObject({ type: 'scarf', arriving: cfg.types.scarf.batch, arrivesOn: addDays(ctx.world.date, cfg.deliveryDays), batchCost: orderCost(quiet, 'scarf', 1) });
    group.treasury = 0;
    expect(view().rows.every((r) => r.blockedKey === 'error.merch.noMoney')).toBe(true);
    const member = led('card-holder');
    expect(getEconomy(member.ctx.world, quiet).merch).toMatchObject({ access: null, collection: { mine: false, blockedKey: null }, party: { mine: false } });
    for (const month of cashForecast(ctx.world, quiet, group)) for (const kind of ['merchIn', 'merchOut', 'fundraising', 'party'] as const) expect(month.lines[kind]).toBeUndefined();
  });

  it('months of play: cash and books agree, nothing below zero, and a saved game goes on the same way', async () => {
    const run = (d: GameData) => {
      const { ctx, group } = led('card-holder', 2500, d);
      planParty(ctx, group);
      return { engine: engineOf(ctx), id: group.id };
    };
    const { engine, id } = run(quiet);
    const start = new Map(followedGroups(worldOf(engine)).map((g) => [g.id, g.treasury - sumOf(Object.assign({}, ...g.ledger.map((e) => e.lines)))]));
    const half = addDays(engine.world.date, 60);
    engineDays(engine, half);
    const loaded = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
    const again = engineOf({ world: loaded.world, data: quiet } as TestContext);
    const end = addDays(half, 60);
    for (const e of [engine, again]) engineDays(e, end);
    expect(again.stateHash()).toBe(engine.stateHash());
    let sold = 0;
    for (const g of followedGroups(worldOf(engine))) {
      const moved = g.ledger.reduce((sum, e) => sum + sumOf(e.lines), 0);
      expect(g.treasury, g.name).toBeCloseTo((start.get(g.id) ?? g.treasury - moved) + moved, 1);
      expect(g.treasury).toBeGreaterThanOrEqual(0);
      for (const pieces of [g.merch.stock, g.merch.old]) for (const t of MERCH) expect(pieces[t]).toBeGreaterThanOrEqual(0);
      sold += totalOf(g.merch.sold);
    }
    expect(sold).toBeGreaterThan(0);
    expect(worldOf(engine).groups[id]!.fundraising.partyOn).not.toBeNull();
  });
});
