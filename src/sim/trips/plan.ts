/**
 * Trip plan rules and command (sez. 17).
 *
 *   awayFixture(world, matchId)       the followed club's away match (not neutral) or null
 *   upcomingAway(world, limit)        next away fixtures, soonest first
 *   transportOptions / quote          what each transport costs and allows for a headcount
 *   maxParticipants                   capacity of the transport, the guest sector, the group, residents ban, measures
 *   ensureTripPlan(ctx, matchId)      the group's default plan, created trips.plan.horizonDays before
 *   decidePrescriptions(ctx, matchId) the questura decides trips.prescriptions.decideDays before; a measure of
 *                                     the government that forbids the trip counts as soon as it is announced
 *
 * Command:
 *   { type: 'setTripPlan', matchId, transport: kind | null, participants }   replaces the plan
 * Errors: error.trips.{notFound|notAway|alreadyPlayed|locked|tooFar|noGroup|forbidden|banned|departed
 *                      |transportUnavailable|tooMany|tooFew}
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDistanceKm } from '@/sim/career/attendance';
import { awayTicket } from '@/sim/club/agreements';
import { clubDef } from '@/sim/football/defs';
import { clamp, round1 } from '@/sim/football/math';
import { findMatch, tierOfClub } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { groupSize } from '@/sim/clashes/power';
import type { Group } from '@/sim/group/types';
import { gatheredFor } from '@/sim/ventures/relief';
import { daysBetween, planOf, plannerGroup } from '@/sim/support/planBase';
import { canEditTrip } from './access';
import { computePrescriptions } from './prescriptions';
import { TRANSPORTS, type Transport, type TripPlan, type TripPrescriptions } from './types';
import { pushMessage } from '@/core/inbox';

const ERR = ['error', 'trips'].join('.');
const MSG = ['trips', 'msg'].join('.');
const fail = (key: string): CommandResult => ({ ok: false, errorKey: `${ERR}.${key}` });

export function awayFixture(world: World, matchId: string): { match: Match; opponentId: string } | null {
  const loc = findMatch(world, matchId);
  if (!loc) return null;
  const m = loc.match;
  if (m.neutral || m.away !== world.followedClubId) return null;
  return { match: m, opponentId: m.home };
}

/** Next unplayed away fixtures of the followed club, soonest first (agenda order). */
export function upcomingAway(world: World, limit = 4): { match: Match; opponentId: string }[] {
  const out: { match: Match; opponentId: string }[] = [];
  for (const e of world.agenda) {
    if (e.kind !== 'match' || !e.refId) continue;
    const f = awayFixture(world, e.refId);
    if (f && f.match.result === null && f.match.date >= world.date) out.push(f);
  }
  out.sort((a, b) => (a.match.date < b.match.date ? -1 : a.match.date > b.match.date ? 1 : a.match.id < b.match.id ? -1 : 1));
  return out.slice(0, limit);
}

/** Crossing the sea (islands <-> mainland, or two islands): only overSea transports. */
export function crossesSea(data: GameData, a: string, b: string): boolean {
  const ca = clubDef(data, a);
  const cb = clubDef(data, b);
  return (ca.area === 'Isole' || cb.area === 'Isole') && ca.region !== cb.region;
}

export type TransportBlock = 'distanceShort' | 'distanceLong' | 'sea';

/** Why a transport cannot be used for this trip (null = usable). */
export function transportBlock(data: GameData, kind: Transport, km: number, sea: boolean): TransportBlock | null {
  const t = data.balance.trips.transports[kind];
  if (sea && !t.overSea) return 'sea';
  if (km < t.minKm) return 'distanceShort';
  if (km > t.maxKm) return 'distanceLong';
  return null;
}

export function guestSeats(world: World, data: GameData, hostId: string): number {
  const caps = data.balance.trips.guestSector.capacityByTier;
  return caps[tierOfClub(world, data, hostId) - 1] ?? caps[caps.length - 1] ?? 0;
}

/** Of the guest sector: less with a ticket agreement of our group. */
export function ticketPrice(world: World, data: GameData, hostId: string): number {
  const prices = data.balance.trips.guestSector.ticketPriceByTier;
  return awayTicket(world, data, prices[tierOfClub(world, data, hostId) - 1] ?? prices[prices.length - 1] ?? 0);
}

/** Most people a plan can take: transport, guest sector, group size, residents ban, measures of the government. */
export function maxParticipants(
  world: World,
  data: GameData,
  group: Group,
  kind: Transport,
  hostId: string,
  prescriptions: Pick<TripPrescriptions, 'residentsBan'> & Partial<Pick<TripPrescriptions, 'share'>>,
): number {
  const t = data.balance.trips.transports[kind];
  const cfg = data.balance.trips.prescriptions;
  let cap = Math.min(t.capacity * t.maxUnits, guestSeats(world, data, hostId), groupSize(group));
  if (prescriptions.residentsBan) cap = Math.floor(cap * cfg.residentsFactor);
  cap = Math.floor(cap * (prescriptions.share ?? 1));
  return Math.max(0, cap);
}

export interface TripQuote {
  vehicles: number;
  /** Total transport cost. */
  cost: number;
  tickets: number;
  /** Paid by the group treasury / by each traveller. */
  groupPays: number;
  perHead: number;
}

/** What the treasury puts towards a transport: its share, but never too much of what is there. */
export function groupContribution(data: GameData, treasury: number, cost: number): number {
  const cfg = data.balance.trips.plan;
  return round1(Math.min(cost * cfg.groupShare, Math.max(0, treasury) * cfg.maxTreasuryShare));
}

export function quote(world: World, data: GameData, kind: Transport, hostId: string, participants: number): TripQuote {
  const cfg = data.balance.trips;
  const t = cfg.transports[kind];
  const km = clubDistanceKm(data, world.followedClubId, hostId);
  const price = t.baseCost + t.costPerKm * km;
  const vehicles = t.pricing === 'unit' ? Math.max(1, Math.ceil(participants / t.capacity)) : 1;
  const cost = round1(t.pricing === 'unit' ? vehicles * price : participants * price);
  const ticket = ticketPrice(world, data, hostId);
  const groupPays = groupContribution(data, plannerGroup(world)?.treasury ?? 0, cost);
  const members = cost - groupPays + ticket * participants;
  return {
    vehicles,
    cost,
    tickets: round1(ticket * participants),
    groupPays,
    perHead: participants > 0 ? Math.ceil(members / participants) : 0,
  };
}

/** Cheapest usable transport (ties: declaration order). null = none. */
export function defaultTransport(world: World, data: GameData, hostId: string, participants: number): Transport | null {
  const km = clubDistanceKm(data, world.followedClubId, hostId);
  const sea = crossesSea(data, world.followedClubId, hostId);
  let best: Transport | null = null;
  let bestCost = Infinity;
  for (const kind of TRANSPORTS) {
    if (transportBlock(data, kind, km, sea)) continue;
    const t = data.balance.trips.transports[kind];
    if (participants > t.capacity * t.maxUnits) continue;
    const q = quote(world, data, kind, hostId, participants);
    if (q.cost < bestCost) {
      best = kind;
      bestCost = q.cost;
    }
  }
  return best;
}

/** Default headcount: the group's turnout, falling with the distance, within the guest sector. `share`: of the measures (TripPrescriptions). */
export function defaultParticipants(world: World, data: GameData, group: Group, hostId: string, share = 1): number {
  const cfg = data.balance.trips.plan;
  const km = clubDistanceKm(data, world.followedClubId, hostId);
  const factor = Math.max(cfg.minDistanceFactor, 1 - km / cfg.turnoutFalloffKm);
  const wanted = Math.round(groupSize(group) * cfg.baseTurnout * factor * share);
  return clamp(wanted, 1, Math.max(1, Math.min(guestSeats(world, data, hostId), groupSize(group))));
}

/** What the group would bring on its own, or the people the protagonist has gathered for that match if they are more (sim/ventures). */
function wantedFor(world: World, data: GameData, group: Group, matchId: string, hostId: string, share = 1): number {
  const own = defaultParticipants(world, data, group, hostId, share);
  return Math.max(own, Math.min(gatheredFor(world, matchId), guestSeats(world, data, hostId), groupSize(group)));
}

function buildPlan(
  world: World,
  data: GameData,
  hostId: string,
  transport: Transport | null,
  participants: number,
  prescriptions: TripPrescriptions,
  auto: boolean,
  keep: Pick<TripPlan, 'clashIds' | 'hospitality' | 'paid'> = { clashIds: [], hospitality: [], paid: 0 },
): TripPlan {
  const km = Math.round(clubDistanceKm(data, world.followedClubId, hostId));
  if (!transport || participants <= 0) {
    return { transport: null, participants: 0, vehicles: 0, cost: 0, perHead: 0, km, prescriptions, auto, status: 'cancelled', clashIds: keep.clashIds, hospitality: keep.hospitality, paid: keep.paid };
  }
  const q = quote(world, data, transport, hostId, participants);
  return {
    transport,
    participants,
    vehicles: q.vehicles,
    cost: q.cost,
    perHead: q.perHead,
    km,
    prescriptions,
    auto,
    status: prescriptions.banned ? 'banned' : 'planned',
    clashIds: keep.clashIds,
    hospitality: keep.hospitality,
    paid: keep.paid,
  };
}

/** A plan nobody has touched grows with the people he keeps gathering. */
function withGathered(world: World, data: GameData, travel: TripPlan, matchId: string, hostId: string): TripPlan {
  const group = plannerGroup(world);
  if (!group || !travel.auto || travel.status !== 'planned' || gatheredFor(world, matchId) <= travel.participants) return travel;
  const wanted = wantedFor(world, data, group, matchId, hostId, travel.prescriptions.share);
  const transport = defaultTransport(world, data, hostId, wanted) ?? travel.transport;
  const people = transport ? Math.min(wanted, maxParticipants(world, data, group, transport, hostId, travel.prescriptions)) : 0;
  if (people <= travel.participants) return travel;
  return (planOf(world, matchId).travel = buildPlan(world, data, hostId, transport, people, travel.prescriptions, true, travel));
}

/**
 * Creates the group's default plan for an away match within trips.plan.horizonDays.
 * Idempotent. Returns the plan or null (not away, played, no group, too far).
 */
export function ensureTripPlan(ctx: Pick<SimContext, 'world' | 'data'>, matchId: string): TripPlan | null {
  const { world, data } = ctx;
  const f = awayFixture(world, matchId);
  if (!f || f.match.result !== null) return null;
  const plan = world.matchdayPlans[matchId];
  if (plan?.travel) return withGathered(world, data, plan.travel, matchId, f.opponentId);
  if (daysBetween(world.date, f.match.date) > data.balance.trips.plan.horizonDays) return null;
  const group = plannerGroup(world);
  if (!group) return null;
  const prescriptions = computePrescriptions(world, data, group, matchId, f.opponentId, false);
  const wanted = wantedFor(world, data, group, matchId, f.opponentId, prescriptions.share);
  const transport = defaultTransport(world, data, f.opponentId, wanted);
  const people = transport
    ? Math.min(wanted, maxParticipants(world, data, group, transport, f.opponentId, prescriptions))
    : 0;
  const travel = buildPlan(world, data, f.opponentId, transport, people, { ...prescriptions, banned: false, bannedBy: null }, true);
  const target = planOf(world, matchId);
  target.travel = travel;
  return travel;
}

const sameMeasures = (a: TripPrescriptions, b: TripPrescriptions): boolean => a.measures.map((m) => m.kind).join() === b.measures.map((m) => m.kind).join();

/**
 * The questura decides: the prescriptions become final, the headcount shrinks under a residents
 * ban, a total ban cancels the trip. Message to the inbox when anything is prescribed.
 * Before that day only the measures of the government count: who has a plan already sees it change.
 * After it one thing can still happen: two fanbases become rivals while a measure keeps rivals at home.
 */
export function decidePrescriptions(ctx: SimContext, matchId: string): void {
  const { world, data } = ctx;
  const f = awayFixture(world, matchId);
  const travel = world.matchdayPlans[matchId]?.travel;
  const group = plannerGroup(world);
  if (!f || !travel || !group || f.match.result !== null) return;
  const computed = computePrescriptions(world, data, group, matchId, f.opponentId, true);
  const forbidden = computed.banned && computed.bannedBy !== 'questura';
  if (travel.prescriptions.decided && !(forbidden && travel.status === 'planned')) return;
  const final = forbidden || daysBetween(world.date, f.match.date) <= data.balance.trips.prescriptions.decideDays;
  if (!final && sameMeasures(computed, travel.prescriptions)) return;
  const pres: TripPrescriptions = final ? computed : { ...computed, banned: false, bannedBy: null, decided: false };
  let next: TripPlan;
  if (pres.banned) {
    next = { ...travel, prescriptions: pres, status: 'banned' };
  } else {
    let people = travel.participants;
    if (travel.transport) people = Math.min(people, maxParticipants(world, data, group, travel.transport, f.opponentId, pres));
    if (travel.auto) people = Math.min(people, wantedFor(world, data, group, matchId, f.opponentId, pres.share));
    next = buildPlan(world, data, f.opponentId, travel.transport, people, pres, travel.auto, travel);
  }
  world.matchdayPlans[matchId]!.travel = next;
  const opponent = clubDef(data, f.opponentId).name;
  if (!pres.banned && !travel.auto && next.participants < travel.participants && !sameMeasures(pres, travel.prescriptions)) {
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${MSG}.cut.title`,
      bodyKey: `${MSG}.cut.body`,
      params: { opponent, participants: next.participants, before: travel.participants, measure: `$t(politics.kind.${pres.measures.at(-1)!.kind}.name)` },
      important: true,
    });
  }
  if (!final) return;
  if (forbidden) {
    const [measure] = pres.measures;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${MSG}.banned.title`,
      bodyKey: `${MSG}.banned.byMeasure`,
      params: { opponent, measure: `$t(politics.kind.${measure!.kind}.name)`, until: measure!.until },
      important: true,
    });
  } else if (pres.banned) {
    pushMessage(ctx, { kind: 'info', titleKey: `${MSG}.banned.title`, bodyKey: `${MSG}.banned.body`, params: { opponent }, important: true });
  } else if (pres.residentsBan || pres.escort || pres.mandatoryRoute || pres.fixedSchedule) {
    const measures = [
      pres.residentsBan ? '$t(trips.prescriptions.residentsBan)' : '',
      pres.escort ? '$t(trips.prescriptions.escort)' : '',
      pres.mandatoryRoute ? '$t(trips.prescriptions.mandatoryRoute)' : '',
      pres.fixedSchedule ? '$t(trips.prescriptions.fixedSchedule)' : '',
    ].filter(Boolean);
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${MSG}.prescriptions.title`,
      bodyKey: `${MSG}.prescriptions.body`,
      params: { opponent, measures: measures.join(', '), participants: next.participants },
      important: true,
    });
  }
}

export const setTripPlanSchema = z.object({
  type: z.literal('setTripPlan'),
  matchId: z.string().min(1),
  transport: z.enum(TRANSPORTS).nullable(),
  participants: z.number().int().min(0).max(5000),
});

export function setTripPlan(ctx: SimContext, matchId: string, transport: Transport | null, participants: number): CommandResult {
  const { world, data } = ctx;
  const f = awayFixture(world, matchId);
  if (!world.matchdayPlans[matchId] && !findMatch(world, matchId)) return fail('notFound');
  if (!f) return fail('notAway');
  if (f.match.result !== null) return fail('alreadyPlayed');
  const group = plannerGroup(world);
  if (!group) return fail('noGroup');
  if (!canEditTrip(ctx, matchId)) return fail('forbidden');
  if (daysBetween(world.date, f.match.date) > data.balance.trips.plan.horizonDays) return fail('tooFar');
  const existing = ensureTripPlan(ctx, matchId);
  if (!existing) return fail('tooFar');
  if (existing.status === 'banned') return fail('banned');
  if (existing.status === 'departed' || existing.status === 'done') return fail('departed');
  if (world.matchdayPlans[matchId]?.prematch) return fail('locked');
  if (transport === null) {
    world.matchdayPlans[matchId]!.travel = buildPlan(world, data, f.opponentId, null, 0, existing.prescriptions, false, existing);
    return { ok: true };
  }
  const km = clubDistanceKm(data, world.followedClubId, f.opponentId);
  if (transportBlock(data, transport, km, crossesSea(data, world.followedClubId, f.opponentId))) return fail('transportUnavailable');
  if (participants < 1) return fail('tooFew');
  if (participants > maxParticipants(world, data, group, transport, f.opponentId, existing.prescriptions)) return fail('tooMany');
  world.matchdayPlans[matchId]!.travel = buildPlan(world, data, f.opponentId, transport, participants, existing.prescriptions, false, existing);
  return { ok: true };
}

export const TRIPS_COMMAND_HANDLERS = {
  setTripPlan(ctx: SimContext, cmd: z.infer<typeof setTripPlanSchema>): CommandResult {
    return setTripPlan(ctx, cmd.matchId, cmd.transport, cmd.participants);
  },
};
export const TRIPS_COMMAND_SCHEMAS = [setTripPlanSchema] as const;
