import { travelMark } from '@/sim/trips/character';
import type { Transport } from '@/sim/trips/types';
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { executeCommand } from '@/core/commands';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { TRIP_STATUSES, TRANSPORTS } from '@/sim/trips/types';
import { clubDistanceKm } from '@/sim/career/attendance';
import { openClash } from '@/sim/clashes/open';
import { groupSize } from '@/sim/clashes/power';
import { protagonistGroupId } from '@/sim/group/queries';
import { stockOf } from '@/sim/group/inventory';
import { getInventoryView } from '@/sim/group/inventoryViews';
import { newHq } from '@/sim/group/types';
import { getJusticeView } from '@/sim/law/views';
import { getProtagonist } from '@/sim/members/people';
import { pairKey } from '@/sim/members/relations';
import { setRivalry } from '@/sim/rivals/relations';
import { computePrescriptions } from '@/sim/trips/prescriptions';
import {
  awayFixture,
  crossesSea,
  ensureTripPlan,
  guestSeats,
  maxParticipants,
  quote,
  ticketPrice,
  transportBlock,
  upcomingAway,
} from '@/sim/trips/plan';
import { getTripsView } from '@/sim/trips/views';
import { findMatch } from '@/sim/football/state';
import { daysBetween, planOf } from '@/sim/support/planBase';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { dataWith, realData, testContext } from './helpers';

const real = realData();

/** No random events on the road and no prescriptions, unless a test turns them on. */
const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  dataWith((d) => {
    const t = d.balance.trips;
    d.balance.powers.boardLevel = 0;
    for (const k of Object.keys(t.prescriptions) as (keyof typeof t.prescriptions)[]) {
      const rule = t.prescriptions[k];
      if (typeof rule === 'object' && 'base' in rule) {
        rule.base = 0;
        rule.perHostility = 0;
        rule.heatWeight = 0;
      }
    }
    for (const tr of Object.values(t.transports)) {
      tr.places.station = 0;
      tr.places.serviceArea = 0;
      tr.breakdown = 0;
      tr.delay = 0;
      tr.check = 0;
    }
    t.journey.prematch.base = 0;
    t.journey.march = 0;
    t.journey.outflow.base = 0;
    mutate(d);
  });

/** Advances until the next away match is `days` days away; returns its id. */
function toAway(engine: GameEngine, days: number): string {
  const world = engine.world as World;
  for (let i = 0; i < 400; i++) {
    const f = upcomingAway(world, 1)[0];
    if (f && daysBetween(world.date, f.match.date) <= days) return f.match.id;
    engine.advanceOneDay();
  }
  throw new Error('no away match');
}

function runTo(engine: GameEngine, date: string): void {
  const world = engine.world as World;
  for (let i = 0; i < 60 && world.date < date; i++) engine.advanceOneDay();
}

const dateOf = (world: World, id: string): string => awayFixture(world, id)!.match.date;

describe('trip costs, capacity and availability (sez. 17)', () => {
  it('vehicles are charged per unit, train and plane per person; the group pays its share', () => {
    const ctx = testContext(real, 5);
    const host = upcomingAway(ctx.world, 1)[0]!.opponentId;
    const km = clubDistanceKm(real, ctx.world.followedClubId, host);
    const cfg = real.balance.trips;
    const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    group.treasury = 100_000; // rich enough: the share is not capped
    const coach = quote(ctx.world, real, 'coach', host, 60);
    expect(coach.vehicles).toBe(2);
    expect(coach.cost).toBeCloseTo(2 * (cfg.transports.coach.baseCost + cfg.transports.coach.costPerKm * km), 0);
    expect(coach.groupPays).toBeCloseTo(coach.cost * cfg.plan.groupShare, 0);
    const train = quote(ctx.world, real, 'train', host, 60);
    expect(train.vehicles).toBe(1);
    expect(train.cost).toBeCloseTo(60 * (cfg.transports.train.baseCost + cfg.transports.train.costPerKm * km), 0);
    // Every traveller pays his ticket on top of his transport share.
    expect(coach.perHead).toBe(Math.ceil((coach.cost - coach.groupPays + ticketPrice(ctx.world, real, host) * 60) / 60));
  });

  it('capacity is the lowest of transport, guest sector and group; a residents ban cuts it', () => {
    const ctx = testContext(real, 5);
    const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const host = upcomingAway(ctx.world, 1)[0]!.opponentId;
    const none = { residentsBan: false };
    const car = maxParticipants(ctx.world, real, group, 'car', host, none);
    expect(car).toBeLessThanOrEqual(real.balance.trips.transports.car.capacity * real.balance.trips.transports.car.maxUnits);
    expect(car).toBeLessThanOrEqual(guestSeats(ctx.world, real, host));
    expect(car).toBeLessThanOrEqual(groupSize(group));
    const banned = maxParticipants(ctx.world, real, group, 'car', host, { residentsBan: true });
    expect(banned).toBe(Math.floor(car * real.balance.trips.prescriptions.residentsFactor));
  });

  it('transports are limited by distance and by the sea', () => {
    const ctx = testContext(real, 5);
    const clubs = real.world.clubs.clubs;
    const island = clubs.find((c) => c.area === 'Isole')!;
    const mainland = clubs.find((c) => c.area !== 'Isole' && c.region !== island.region)!;
    expect(crossesSea(real, island.id, mainland.id)).toBe(true);
    const km = clubDistanceKm(real, island.id, mainland.id);
    expect(transportBlock(real, 'coach', km, true)).toBe('sea');
    expect(transportBlock(real, 'plane', km, true)).toBeNull();
    expect(transportBlock(real, 'plane', 100, false)).toBe('distanceShort');
    expect(transportBlock(real, 'car', 5000, false)).toBe('distanceLong');
    expect(ctx.world.followedClubId).toBeTruthy();
  });
});

describe('setTripPlan command', () => {
  it('validates level, distance in time, transport and headcount; a plan replaces the default', () => {
    const data = quiet((d) => {
      for (const t of Object.values(d.balance.trips.transports)) {
        t.minKm = 0;
        t.maxKm = 99999;
        t.overSea = true;
      }
      d.balance.trips.transports.plane.minKm = 99999;
    });
    const ctx = testContext(data, 6);
    const next = upcomingAway(ctx.world, 1)[0]!;
    const far = executeCommand(ctx, { type: 'setTripPlan', matchId: next.match.id, transport: 'coach', participants: 20 });
    // Beyond the horizon the group has not planned yet.
    expect(daysBetween(ctx.world.date, next.match.date) > data.balance.trips.plan.horizonDays).toBe(true);
    expect(far).toEqual({ ok: false, errorKey: 'error.trips.tooFar' });
    // Move close to the match.
    ctx.setDate(addDays(next.match.date, -3));
    const plan = ensureTripPlan(ctx, next.match.id)!;
    expect(plan.auto).toBe(true);
    expect(plan.status).toBe('planned');
    const dispatch = (transport: string | null, participants: number) =>
      executeCommand(ctx, { type: 'setTripPlan', matchId: next.match.id, transport, participants });
    expect(dispatch('coach', 0)).toEqual({ ok: false, errorKey: 'error.trips.tooFew' });
    expect(dispatch('coach', 4000)).toEqual({ ok: false, errorKey: 'error.trips.tooMany' });
    expect(dispatch('plane', 20)).toEqual({ ok: false, errorKey: 'error.trips.transportUnavailable' });
    expect(dispatch('car', 12)).toEqual({ ok: true });
    const stored = ctx.world.matchdayPlans[next.match.id]!.travel!;
    expect(stored).toMatchObject({ transport: 'car', participants: 12, vehicles: 3, auto: false, status: 'planned' });
    expect(dispatch(null, 0)).toEqual({ ok: true });
    expect(ctx.world.matchdayPlans[next.match.id]!.travel!.status).toBe('cancelled');
    // Without the role he cannot organise.
    const strict = testContext(real, 6);
    const m = upcomingAway(strict.world, 1)[0]!.match;
    strict.world.date = next.match.date;
    expect(executeCommand(strict, { type: 'setTripPlan', matchId: m.id, transport: 'coach', participants: 10 })).toEqual({
      ok: false,
      errorKey: 'error.trips.forbidden',
    });
  });
});

describe('questura prescriptions', () => {
  it('are deterministic and follow the hostility, heat and severity inputs', () => {
    const ctx = testContext(real, 3);
    const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const { match, opponentId } = upcomingAway(ctx.world, 1)[0]!;
    const a = computePrescriptions(ctx.world, real, group, match.id, opponentId, false);
    expect(computePrescriptions(ctx.world, real, group, match.id, opponentId, false)).toEqual(a);
    // Certain ban when the chance is 1.
    const sure = dataWith((d) => {
      d.balance.trips.prescriptions.totalBan.base = 1;
      d.balance.trips.prescriptions.totalBan.max = 1;
    });
    expect(computePrescriptions(ctx.world, sure, group, match.id, opponentId, true)).toMatchObject({ banned: true, decided: true });
    // An escort always brings the mandatory route.
    const escorted = dataWith((d) => {
      d.balance.trips.prescriptions.escort.base = 1;
      d.balance.trips.prescriptions.escort.max = 1;
    });
    const p = computePrescriptions(ctx.world, escorted, group, match.id, opponentId, true);
    expect(p.escort && p.mandatoryRoute).toBe(true);
  });
});

describe('trip flow on the calendar', () => {
  const flow = (seed: number, mutate?: (d: GameData) => void) => {
    const data = quiet(mutate);
    const engine = GameEngine.newGame(seed, data);
    const world = engine.world as World;
    const id = toAway(engine, 2);
    return { engine, world, data, id };
  };

  it('the group plans, departs on the match day, pays, and settles attendance and reputation', () => {
    const { engine, world, id } = flow(21);
    const group = world.groups[protagonistGroupId(world)!]!;
    const date = dateOf(world, id);
    runTo(engine, date);
    expect(world.date).toBe(date);
    const travel = world.matchdayPlans[id]!.travel!;
    expect(travel.status).toBe('departed');
    expect(travel.paid).toBeGreaterThan(0);
    expect(world.inbox.some((m) => m.titleKey === 'trips.msg.departed.title')).toBe(true);
    const reputation0 = group.stats.reputation;
    const away0 = group.memberIds.reduce((a, m) => a + (world.members[m]?.attendance.away ?? 0), 0);
    engine.advanceOneDay();
    expect(world.matchdayPlans[id]!.travel!.status).toBe('done');
    const record = world.trips.history.at(-1)!;
    expect(record).toMatchObject({ matchId: id, status: 'done', participants: travel.participants });
    expect(record.reputation).toBeGreaterThan(0);
    expect(group.stats.reputation).toBeGreaterThan(reputation0);
    const away1 = group.memberIds.reduce((a, m) => a + (world.members[m]?.attendance.away ?? 0), 0);
    expect(away1).toBeGreaterThan(away0);
    // The view tells the same story.
    const view = getTripsView(world, real);
    expect(view.history[0]).toMatchObject({ matchId: id, status: 'done' });
  });

  it('a total ban cancels the trip, tells the inbox and keeps the protagonist at home', () => {
    const { engine, world, id } = flow(22, (d) => {
      d.balance.trips.prescriptions.totalBan.base = 1;
      d.balance.trips.prescriptions.totalBan.max = 1;
    });
    const p = getProtagonist(world);
    p.career.matchPlan[id] = true;
    p.personalMoney = 5000;
    const away0 = p.attendance.away;
    const date = dateOf(world, id);
    runTo(engine, date);
    expect(world.matchdayPlans[id]!.travel!.status).toBe('banned');
    expect(world.inbox.some((m) => m.titleKey === 'trips.msg.banned.title')).toBe(true);
    expect(world.trips.history.at(-1)).toMatchObject({ matchId: id, status: 'banned' });
    // The plan had people and a vehicle, but nobody left: the history says so, as for a cancelled trip.
    expect(world.matchdayPlans[id]!.travel!.participants).toBeGreaterThan(0);
    expect(getTripsView(world, engine.data).history[0]).toMatchObject({ matchId: id, status: 'banned', participants: 0, transport: null });
    engine.advanceOneDay();
    expect(p.attendance.away).toBe(away0);
    expect(world.inbox.some((m) => m.bodyKey === 'trips.msg.missedBanned.body')).toBe(true);
  });

  it('the protagonist who goes pays his share and counts an away presence', () => {
    // No content events: one of them may cost him money in the same days.
    const { engine, world, id } = flow(23, (d) => void (d.events = []));
    const p = getProtagonist(world);
    p.career.matchPlan[id] = true;
    p.personalMoney = 5000;
    const away0 = p.attendance.away;
    runTo(engine, dateOf(world, id));
    const perHead = world.matchdayPlans[id]!.travel!.perHead;
    expect(perHead).toBeGreaterThan(0);
    engine.advanceOneDay();
    expect(p.attendance.away).toBe(away0 + 1);
    expect(p.personalMoney).toBeCloseTo(5000 - perHead, 0);
  });

  it('a DASPO says so in the missed-match message', () => {
    const { engine, world, id } = flow(24);
    const p = getProtagonist(world);
    p.career.matchPlan[id] = true;
    p.status.daspo = { from: world.date, until: '2099-01-01', reporting: false };
    const date = dateOf(world, id);
    runTo(engine, date);
    engine.advanceOneDay();
    expect(world.inbox.some((m) => m.bodyKey === 'inbox.career.missedMatch.body.daspo')).toBe(true);
  });

  it('an injury says so in the missed-match message, with its cause', () => {
    const { engine, world, id } = flow(24);
    const p = getProtagonist(world);
    p.career.matchPlan[id] = true;
    p.status.injuryUntil = '2099-01-01';
    p.status.injuryCause = { on: world.date, key: 'fallKnee' };
    runTo(engine, dateOf(world, id));
    engine.advanceOneDay();
    const msg = world.inbox.find((m) => m.bodyKey === 'inbox.career.missedMatch.body.injured');
    expect(msg?.params).toMatchObject({ cause: 'fallKnee', until: '2099-01-01' });
  });

  it('an empty treasury does not stop the trip: the members pay it all', () => {
    const { engine, world, id } = flow(25);
    const group = world.groups[protagonistGroupId(world)!]!;
    group.treasury = 0;
    runTo(engine, dateOf(world, id));
    const travel = world.matchdayPlans[id]!.travel!;
    expect(travel.status).toBe('departed');
    expect(travel.paid).toBe(0);
    expect(group.treasury).toBe(0);
    expect(world.inbox.some((m) => m.titleKey === 'trips.msg.capped.title')).toBe(true);
  });

  it('is deterministic: same seed, same trips, clashes and messages', () => {
    const run = (): string => {
      const data = dataWith((d) => {
        d.balance.powers.boardLevel = 0;
      });
      const engine = GameEngine.newGame(31, data);
      const world = engine.world as World;
      for (let i = 0; i < 160; i++) engine.advanceOneDay();
      return JSON.stringify([world.trips, world.clashes, world.rivalries, world.matchdayPlans, world.inbox.map((m) => m.titleKey)]);
    };
    expect(run()).toBe(run());
  });
});

describe('journey events', () => {
  it('a rival at the stadium opens a clash (hospitality for twinned), cap per trip respected', () => {
    const data = quiet((d) => {
      d.balance.trips.journey.prematch.base = 1;
      d.balance.trips.journey.prematch.normal = 1;
      d.balance.trips.journey.maxClashes = 1;
      for (const p of Object.values(d.balance.clashes.places)) p.police = 0;
    });
    const engine = GameEngine.newGame(41, data);
    const world = engine.world as World;
    const id = toAway(engine, 2);
    runTo(engine, dateOf(world, id));
    const travel = world.matchdayPlans[id]!.travel!;
    expect(travel.status).toBe('departed');
    expect(travel.clashIds.length + travel.hospitality.length).toBeGreaterThan(0);
    expect(travel.clashIds.length).toBeLessThanOrEqual(1);
  });

  /** A trip on its match day: messages, travel plan and value of the relation with the hosts. */
  const visit = (type: 'twinned' | 'friendly' | 'neutral', mutate?: (d: GameData) => void, seed = 41) => {
    const data = quiet(mutate);
    const engine = GameEngine.newGame(seed, data);
    const world = engine.world as World;
    const id = toAway(engine, 1);
    const host = awayFixture(world, id)!.opponentId;
    const value = { twinned: 85, friendly: 45, neutral: 0 }[type];
    setRivalry(world, data, world.followedClubId, host, value);
    runTo(engine, dateOf(world, id));
    const travel = world.matchdayPlans[id]!.travel!;
    expect(travel.status).toBe('departed');
    const received = () => world.inbox.filter((m) => m.titleKey === 'trips.msg.hospitality.title').length;
    const favours = () => (world.rivalries[pairKey(world.followedClubId, host)]?.history ?? []).filter((h) => h.kind === 'favour').length;
    return { engine, world, data, id, host, travel, received, favours };
  };
  const arrival = (twinned: number, friendly: number) => (d: GameData) =>
    void (d.balance.trips.journey.hospitality.arrival = { twinned, friendly });

  it('friendly hosts wait at the arrival, with the chance of their type', () => {
    for (const type of ['twinned', 'friendly'] as const) {
      const { travel, host, received, favours } = visit(type, arrival(type === 'twinned' ? 1 : 0, type === 'friendly' ? 1 : 0));
      expect(travel.hospitality, type).toEqual([host]);
      expect([received(), favours()]).toEqual([1, 1]);
      expect(travel.clashIds).toEqual([]);
      const nobody = visit(type, arrival(type === 'twinned' ? 0 : 1, type === 'friendly' ? 0 : 1));
      expect([nobody.travel.hospitality, nobody.received(), nobody.favours()]).toEqual([[], 0, 0]);
    }
    expect(visit('neutral', arrival(1, 1)).travel.hospitality).toEqual([]);
  });

  it('twinned hosts always, friendly ones only sometimes with the shipped numbers', () => {
    expect(real.balance.trips.journey.hospitality.arrival.twinned).toBe(1);
    expect(visit('twinned').received()).toBe(1);
    const seen = new Set<number>();
    for (let seed = 41; seed < 49 && seen.size < 2; seed++) seen.add(visit('friendly', undefined, seed).received());
    expect(seen.size).toBe(2);
  });

  it('hospitality counts once per fanbase in a trip, there and back', () => {
    const everywhere = (d: GameData): void => {
      for (const tr of Object.values(d.balance.trips.transports)) Object.assign(tr.places, { station: 1, serviceArea: 1 });
      Object.assign(d.balance.trips.journey, { march: 1, returnFactor: 1 });
      d.balance.trips.journey.outflow.base = 1;
      d.balance.trips.journey.road.twinnedWeight = 0;
      arrival(1, 1)(d);
    };
    const { engine, world, travel, host, received, favours } = visit('twinned', everywhere);
    expect(travel.hospitality).toEqual([host]);
    engine.advanceOneDay();
    expect(world.trips.history.at(-1)!.hospitality).toEqual([host]);
    expect([received(), favours()]).toEqual([1, 1]);
  });

  it('a police check on the way takes the illegal material carried', () => {
    const data = quiet((d) => {
      for (const tr of Object.values(d.balance.trips.transports)) tr.check = 1;
      d.balance.trips.journey.check.searchFactor = 10;
      d.balance.law.questore.effect = 0;
    });
    const engine = GameEngine.newGame(42, data);
    const world = engine.world as World;
    const id = toAway(engine, 2);
    const group = world.groups[protagonistGroupId(world)!]!;
    expect(stockOf(group, 'flare')).toBeGreaterThan(0);
    const before = stockOf(group, 'flare');
    const stack = group.inventory.find((i) => i.type === 'flare')!;
    planOf(world, id).carried = { [stack.id]: stack.quantity };
    runTo(engine, dateOf(world, id));
    expect(stockOf(group, 'flare')).toBeLessThan(before);
    expect(world.inbox.some((m) => m.titleKey === 'trips.msg.check.found.title')).toBe(true);
  });
});

describe('inventory commands and views', () => {
  it('moves between hq and home, throws away, validates and shows the risk', () => {
    const ctx = testContext(real, 9);
    const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    // Level 0 may not manage the stock.
    const flare = group.inventory.find((i) => i.type === 'flare')!;
    expect(executeCommand(ctx, { type: 'discardItems', itemId: flare.id, quantity: 1 })).toEqual({ ok: false, errorKey: 'error.inventory.forbidden' });
    const open = dataWith((d) => {
      d.balance.items.manageLevel = 0;
    });
    const c2 = testContext(open, 9);
    const g = c2.world.groups[protagonistGroupId(c2.world)!]!;
    const total = stockOf(g, 'flare');
    const start = g.inventory.find((i) => i.type === 'flare')!;
    expect(executeCommand(c2, { type: 'moveItems', itemId: start.id, storage: 'home', quantity: start.quantity })).toEqual({ ok: true });
    const f = g.inventory.find((i) => i.type === 'flare' && i.storage === 'home')!;
    g.hq = null;
    expect(executeCommand(c2, { type: 'moveItems', itemId: f.id, storage: 'hq', quantity: 1 })).toEqual({ ok: false, errorKey: 'error.inventory.noHq' });
    g.hq = newHq('garage');
    expect(executeCommand(c2, { type: 'moveItems', itemId: f.id, storage: 'hq', quantity: 1 })).toEqual({ ok: true });
    const view = getInventoryView(c2.world, open);
    const hq = view.stacks.find((s) => s.type === 'flare' && s.storage === 'hq')!;
    const home = view.stacks.find((s) => s.type === 'flare' && s.storage === 'home');
    expect(hq.quantity).toBe(1);
    expect(stockOf(g, 'flare')).toBe(total);
    expect(view.illegalUnits).toBeGreaterThan(0);
    // The hq is safer than the home on searches.
    expect(['low', 'medium', 'high']).toContain(hq.searchRisk);
    expect(executeCommand(c2, { type: 'moveItems', itemId: hq.itemId, storage: 'hq', quantity: 1 })).toEqual({ ok: false, errorKey: 'error.inventory.sameStorage' });
    expect(executeCommand(c2, { type: 'moveItems', itemId: hq.itemId, storage: 'home', quantity: 99 })).toEqual({ ok: false, errorKey: 'error.inventory.tooMany' });
    expect(executeCommand(c2, { type: 'discardItems', itemId: (home ?? hq).itemId, quantity: (home ?? hq).quantity })).toEqual({ ok: true });
    expect(stockOf(g, 'flare')).toBeLessThan(total);
    expect(executeCommand(c2, { type: 'discardItems', itemId: 'nope@hq', quantity: 1 })).toEqual({ ok: false, errorKey: 'error.inventory.unknownItem' });
  });

  it('carrying: the plan view offers the stock with the gate risk and keeps the selection', () => {
    const data = dataWith((d) => {
      d.balance.powers.boardLevel = 0;
    });
    const engine = GameEngine.newGame(8, data);
    const world = engine.world as World;
    const next = [...world.agenda].find((a) => a.kind === 'match' && a.refId)!;
    for (let i = 0; i < 40 && daysBetween(world.date, findMatch(world, next.refId!)!.match.date) > 10; i++) engine.advanceOneDay();
    const group = world.groups[protagonistGroupId(world)!]!;
    const stack = group.inventory.find((i) => i.type === 'flare')!;
    const res = engine.dispatch({ type: 'setCarried', matchId: next.refId, carried: { [stack.id]: 2 } });
    expect(res).toEqual({ ok: true });
    expect(planOf(world, next.refId!).carried).toEqual({ [stack.id]: 2 });
  });
});

describe('justice view', () => {
  it('shows heat, DASPO with duration and reporting, record, legal fund and the questore', () => {
    const ctx = testContext(real, 4);
    const p = getProtagonist(ctx.world);
    p.status.heat = 42;
    p.status.daspo = { from: ctx.world.date, until: '2030-01-01', reporting: true };
    p.legalRecord.push({ id: 'c1', kind: 'daspo', openedOn: ctx.world.date, status: 'open', months: 24, reporting: true });
    const v = getJusticeView(ctx.world, real);
    expect(v.protagonist.heat).toBe(42);
    expect(v.protagonist.daspo).toMatchObject({ reporting: true, until: '2030-01-01' });
    expect(v.protagonist.daspo!.daysLeft).toBeGreaterThan(1000);
    expect(v.protagonist.record).toHaveLength(1);
    expect(v.group?.legalFund).toBeGreaterThanOrEqual(0);
    expect(v.questore.severity).toBe(Math.round(ctx.world.law.questore.severity));
  });
});

describe('clash outcomes at scale (sez. 18.3)', () => {
  const calm = dataWith((d) => {
    for (const pl of Object.values(d.balance.clashes.places)) pl.police = 0;
    d.balance.clashes.police.escort = 0;
    d.balance.clashes.police.heatWeight = 0;
    // The engine is measured here, not the leader's caution: he always fights.
    d.balance.clashes.ai.confrontRatio = 0.01;
  });

  it('the stronger side wins more often, never always; the group stays plausible', () => {
    const rate = (own: number, opp: number): number => {
      const ctx = testContext(calm, 77);
      const group = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
      const members = group.memberIds.map((id) => ctx.world.members[id]!);
      const size0 = groupSize(group);
      // Every clash starts from the same group: no snowball from one result to the next.
      const saved = structuredClone({ group, members });
      const other = ctx.data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;
      let wins = 0;
      const n = 300;
      for (let i = 0; i < n; i++) {
        const res = openClash(ctx, { place: 'station', opponentClubId: other, protagonistPresent: false, ownNumbers: own, opponentNumbers: opp });
        expect(res.ok).toBe(true);
        const r = ctx.world.clashes.history.at(-1)!;
        if (r.resolution === 'win' || r.resolution === 'decisiveWin') wins += 1;
        expect(groupSize(group)).toBeLessThanOrEqual(size0 * 2);
        Object.assign(group, structuredClone(saved.group));
        members.forEach((m, k) => Object.assign(m, structuredClone(saved.members[k])));
        ctx.world.inbox.length = 0;
        ctx.world.clashes.history.length = 0;
      }
      return wins / n;
    };
    // Our members are stronger head for head: parity of power is around 180 against 200.
    const weak = rate(130, 200);
    const even = rate(200, 200);
    const strong = rate(400, 200);
    expect(weak).toBeLessThan(even);
    expect(even).toBeLessThan(strong);
    expect(strong).toBeLessThan(1);
    expect(even).toBeGreaterThan(0.2);
    expect(strong - weak).toBeGreaterThan(0.3);
  });
});

describe('long run', () => {
  it('runs 20 seasons with trips, clashes and law without errors and with bounded state', () => {
    const data = dataWith((d) => {
      d.balance.powers.boardLevel = 0;
    });
    const engine = GameEngine.newGame(2026, data);
    const world = engine.world as World;
    for (let s = 0; s < 20; s++) {
      const lastDay = `${world.football.season + 1}-06-30`;
      while (world.date < lastDay) engine.advanceOneDay();
      engine.advanceOneDay();
    }
    expect(world.trips.history.length).toBeLessThanOrEqual(data.balance.trips.maxHistory);
    expect(world.trips.history.length).toBeGreaterThan(5);
    expect(world.clashes.history.length).toBeLessThanOrEqual(data.balance.clashes.maxHistory ?? 1000);
    for (const g of Object.values(world.groups)) expect(groupSize(g)).toBeLessThan(3000);
    const statuses = new Set(world.trips.history.map((r) => r.status));
    for (const s of statuses) expect(['done', 'banned', 'cancelled']).toContain(s);
    expect(world.football.season).toBe(2026 + 20);
    for (const g of Object.values(world.groups)) {
      expect(g.stats.heat).toBeGreaterThanOrEqual(0);
      expect(g.stats.heat).toBeLessThanOrEqual(100);
      expect(g.stats.reputation).toBeLessThanOrEqual(100);
      expect(g.treasury).toBeGreaterThanOrEqual(0);
    }
    expect(world.law.questore.severity).toBeGreaterThanOrEqual(data.balance.law.questore.min);
    expect(world.law.questore.severity).toBeLessThanOrEqual(data.balance.law.questore.max);
    expect(world.clashes.pending.length).toBeLessThan(10);
  }, 240_000);
});

describe('trip texts exist', () => {
  const has = (tree: unknown, key: string): boolean =>
    key.split('.').reduce<unknown>((t, k) => (t && typeof t === 'object' ? (t as Record<string, unknown>)[k] : undefined), tree) !== undefined;
  it('labels used by the screens exist in both languages', () => {
    const keys = [
      ...TRANSPORTS.map((k) => `trip.transport.${k}`),
      ...TRIP_STATUSES.map((s) => `trips.status.${s}`),
      ...['distanceShort', 'distanceLong', 'sea'].map((b) => `trips.block.${b}`),
      ...['banned', 'departed', 'tooFar', 'locked'].map((b) => `trips.locked.${b}`),
      ...['open', 'closed'].map((s) => `justice.status.${s}`),
      ...['garage', 'small', 'full'].map((s) => `groupUi.hq.${s}`),
      ...['banned', 'prescriptions', 'capped', 'departed', 'breakdown', 'delay', 'hospitality', 'returned'].flatMap((m) => [`trips.msg.${m}.title`, `trips.msg.${m}.body`]),
      'trips.msg.check.found.title',
      'trips.msg.check.clean.body',
      'trips.msg.missedBanned.body',
      'inbox.career.missedMatch.body.daspo',
      ...['group', 'stance', 'loot'].map((s) => `inboxExt.clashFacts.${s}`),
      ...['notFound', 'notAway', 'forbidden', 'banned', 'transportUnavailable', 'tooMany', 'tooFew', 'tooFar'].map((e) => `error.trips.${e}`),
      ...['noGroup', 'forbidden', 'unknownItem', 'noHq', 'hqFull', 'sameStorage', 'tooMany'].map((e) => `error.inventory.${e}`),
    ];
    for (const k of keys) {
      expect(has(it_, k), `it ${k}`).toBe(true);
      expect(has(en, k), `en ${k}`).toBe(true);
    }
  });
});

describe('the character of a trip', () => {
  it('the longer the way the more tired, less so by train; cars scatter the group', () => {
    const data = realData();
    const at = (kind: Transport, km: number) => travelMark(data, kind, km);
    expect(at('coach', 100).tiredness).toBe('fresh');
    expect(at('coach', 700).tiredness).toBe('spent');
    expect(at('train', 700).morale).toBeGreaterThan(at('coach', 700).morale);
    expect(at('car', 200).cohesion).toBeLessThan(at('coach', 200).cohesion);
    expect(data.balance.trips.transports.car.together).toBeLessThan(data.balance.trips.transports.coach.together);
  });
});
