/**
 * What happens on the way (sez. 17): hazards (breakdown, delay, police checks) and meetings
 * with other fanbases at risky places. Every draw is a pure lot keyed by
 * (seed, match, leg, what): the trip never consumes the main RNG stream by itself (the clash
 * flow it opens does, through openClash).
 *
 *   outbound(ctx, matchId)   match day, before the match: road legs, hazards, march, arrival
 *   homeward(ctx, matchId)   after the match: outflow, return legs
 *
 * Meetings: the road candidates are the host fanbase and the twinned fanbases (weights in
 * balance trips.journey.road): nobody else is on our way. A twinned or friendly fanbase means hospitality
 * (changeRivalry 'favour', respect, morale), once per fanbase in a trip; anyone else is a clash
 * (openClash). Hosts who are friends wait for us at the arrival (balance trips.journey.hospitality).
 * The hazards of a stop call searchCarried with the carried material.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ClashPlace } from '@/data/schemas/clashesBalance';
import { plansToAttend, stillToPay } from '@/sim/career/attendance';
import { commonTravellers } from '@/sim/curva/common';
import { openClash } from '@/sim/clashes/open';
import { clubDef } from '@/sim/football/defs';
import { lotKey } from '@/core/lots';
import { clamp, lot, round1 } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';
import { protagonistGroupId } from '@/sim/group/queries';
import { severityFactor } from '@/sim/law/heat';
import { lotRoller } from '@/sim/law/chance';
import { searchCarried } from '@/sim/law/search';
import { canPay, getProtagonist, hasActiveDaspo, isInjured } from '@/sim/members/people';
import { changeRivalry, getRivalry, twinnedClubs } from '@/sim/rivals/relations';
import type { Group } from '@/sim/group/types';
import { hostilityOf } from './prescriptions';
import { travelMark } from './character';
import type { TripPlan } from './types';

const MSG = ['trips', 'msg'].join('.');
const MORALE_CAP = 100;

export interface TripCtx {
  matchId: string;
  match: Match;
  opponentId: string;
  group: Group;
  travel: TripPlan;
}

/** Does the protagonist travel with the group (plan to attend, fit, not banned, can pay)? */
export function protagonistTravels(world: World, match: Match, travel: TripPlan): boolean {
  const p = getProtagonist(world);
  if (travel.status === 'banned' || travel.status === 'cancelled') return false;
  if (!plansToAttend(world, p, match)) return false;
  if (isInjured(p, world.date) || hasActiveDaspo(p, world.date)) return false;
  return canPay(p, stillToPay(p, match.id, travel.perHead));
}

const draw = (world: World, matchId: string, ...parts: (string | number)[]): number => lot(world.seed, matchId, lotKey('trips', 'draw'), ...parts);

function moraleAll(world: World, group: Group, delta: number): void {
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m) m.status.morale = clamp(m.status.morale + delta, 0, MORALE_CAP);
  }
}

/** Friends met on the way: they count once per fanbase in a trip. */
function hospitality(ctx: SimContext, t: TripCtx, clubId: string, place: ClashPlace): void {
  if (t.travel.hospitality.includes(clubId)) return;
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey.hospitality;
  changeRivalry(world, data, world.followedClubId, clubId, 'favour', cfg.rivalryScale);
  t.group.stats.respect = round1(clamp(t.group.stats.respect + cfg.respect, 0, 100));
  moraleAll(world, t.group, cfg.morale);
  t.travel.hospitality.push(clubId);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `${MSG}.hospitality.title`,
    bodyKey: `${MSG}.hospitality.body`,
    params: { club: clubDef(data, clubId).name, place: `$t(clash.place.${place})` },
  });
}

/** Candidates of a road meeting with their weights: host fanbase, twinned. */
function roadCandidates(world: World, data: GameData, opponentId: string): { id: string; w: number }[] {
  const cfg = data.balance.trips.journey.road;
  const map = new Map<string, number>();
  const add = (id: string, w: number): void => {
    if (id !== world.followedClubId && w > 0) map.set(id, (map.get(id) ?? 0) + w);
  };
  add(opponentId, cfg.opponentWeight);
  for (const id of twinnedClubs(world, world.followedClubId)) add(id, cfg.twinnedWeight);
  return [...map.entries()].map(([id, w]) => ({ id, w })).sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The fanbase met at a place: the host at the stadium, otherwise a weighted road candidate. */
function whoIsMet(world: World, data: GameData, t: TripCtx, place: ClashPlace, leg: string): string {
  if (place === 'prematch' || place === 'march' || place === 'outflow') return t.opponentId;
  const list = roadCandidates(world, data, t.opponentId);
  const total = list.reduce((a, c) => a + c.w, 0);
  let x = draw(world, t.matchId, leg, place, 'who') * total;
  for (const c of list) {
    x -= c.w;
    if (x < 0) return c.id;
  }
  return t.opponentId;
}

/** Who is on the road: our people and those of the groups that travel with us (sim/curva/common.ts). */
export function travellers(world: World, data: GameData, t: TripCtx): number {
  return t.travel.participants + commonTravellers(world, data, t.matchId, t.group.id);
}

/** A meeting at `place`: hospitality or a clash. Returns true when a clash was opened. */
function meet(ctx: SimContext, t: TripCtx, place: ClashPlace, leg: string): boolean {
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey;
  const other = whoIsMet(world, data, t, place, leg);
  const type = getRivalry(world, data, world.followedClubId, other).type;
  if (type === 'twinned' || type === 'friendly') {
    hospitality(ctx, t, other, place);
    return false;
  }
  if (t.travel.clashIds.length >= cfg.maxClashes) return false;
  const stadium = other === t.opponentId && (place === 'prematch' || place === 'march' || place === 'outflow');
  const turnout = data.balance.clashes.places[place].turnout;
  // Whoever comes in scattered cars is not all there, and the road is in everybody's legs.
  const kind = t.travel.transport;
  const mark = kind ? travelMark(data, kind, t.travel.km) : null;
  const together = kind ? data.balance.trips.transports[kind].together : 1;
  const res = openClash(ctx, {
    place,
    opponentClubId: other,
    groupId: t.group.id,
    ground: stadium ? 'away' : 'neutral',
    matchId: t.matchId,
    ownNumbers: Math.max(1, Math.round(travellers(world, data, t) * turnout * together)),
    escort: t.travel.prescriptions.escort,
    pezzaPresent: t.group.historicBanner.state === 'held' && t.travel.participants >= cfg.pezzaMinParticipants,
    protagonistPresent: protagonistTravels(world, t.match, t.travel),
    ...(mark ? { travel: { morale: mark.morale, cohesion: mark.cohesion } } : {}),
  });
  if (!res.ok) return false;
  t.travel.clashIds.push(res.clashId);
  return true;
}

/** Encounter factor of the prescriptions (escort, fixed route, fixed schedule). */
function prescriptionFactor(data: GameData, travel: TripPlan, kind: 'road' | 'stadium'): number {
  const cfg = data.balance.trips.journey;
  const p = travel.prescriptions;
  let f = 1;
  if (p.escort) f *= cfg.escortFactor;
  if (kind === 'road' && p.mandatoryRoute) f *= cfg.routeFactor;
  if (kind === 'stadium' && p.fixedSchedule) f *= cfg.scheduleFactor;
  return f;
}

function legHazards(ctx: SimContext, t: TripCtx, leg: 'out' | 'back'): void {
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey;
  const tr = data.balance.trips.transports[t.travel.transport!];
  const factor = leg === 'out' ? 1 : cfg.returnFactor;
  const key = `${leg}`;
  if (draw(world, t.matchId, key, 'breakdown') < tr.breakdown * factor) {
    moraleAll(world, t.group, cfg.breakdownMorale);
    if (leg === 'out') world.flags['mday.gathering.late'] = 1;
    pushMessage(ctx, { kind: 'info', titleKey: `${MSG}.breakdown.title`, bodyKey: `${MSG}.breakdown.body`, params: { transport: `$t(trip.transport.${t.travel.transport})` } });
  } else if (draw(world, t.matchId, key, 'delay') < tr.delay * factor) {
    moraleAll(world, t.group, cfg.delayMorale);
    if (leg === 'out') world.flags['mday.gathering.late'] = 1;
    pushMessage(ctx, { kind: 'info', titleKey: `${MSG}.delay.title`, bodyKey: `${MSG}.delay.body`, params: { transport: `$t(trip.transport.${t.travel.transport})` } });
  }
  const heat = t.group.stats.heat / 100;
  const pCheck = clamp(tr.check * factor * (1 + heat * cfg.check.heatWeight) * severityFactor(world, data, t.group), 0, 1);
  if (draw(world, t.matchId, key, 'check') < pCheck) {
    const plan = world.matchdayPlans[t.matchId];
    const carried = leg === 'out' ? (plan?.carried ?? {}) : {};
    const finds = searchCarried(ctx, t.group, carried, lotRoller(ctx, `${lotKey('trips', 'searchRoller')}${t.matchId}-${leg}`), cfg.check.searchFactor);
    const count = finds.reduce((a, f) => a + f.quantity, 0);
    const kind = count > 0 ? 'found' : 'clean';
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${MSG}.check.${kind}.title`,
      bodyKey: `${MSG}.check.${kind}.body`,
      params: { count, opponent: clubDef(data, t.opponentId).name },
      important: count > 0,
    });
  }
}

function roadLegs(ctx: SimContext, t: TripCtx, leg: 'out' | 'back'): void {
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey;
  const tr = data.balance.trips.transports[t.travel.transport!];
  const factor =
    (leg === 'out' ? 1 : cfg.returnFactor) *
    prescriptionFactor(data, t.travel, 'road') *
    (cfg.roadHostility.base + cfg.roadHostility.weight * hostilityOf(world, data, t.opponentId));
  for (const place of ['station', 'serviceArea'] as const) {
    const p = tr.places[place] * factor;
    if (p > 0 && draw(world, t.matchId, leg, place) < p) meet(ctx, t, place, leg);
  }
}

/** Match day, before the kick-off: road, hazards, escorted march, arrival at the stadium. */
export function outbound(ctx: SimContext, t: TripCtx): void {
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey;
  legHazards(ctx, t, 'out');
  roadLegs(ctx, t, 'out');
  const hostility = 1 + hostilityOf(world, data, t.opponentId) * cfg.hostilityWeight;
  const stadium = prescriptionFactor(data, t.travel, 'stadium');
  const p = t.travel.prescriptions;
  if ((p.escort || p.mandatoryRoute) && draw(world, t.matchId, 'out', 'march') < clamp(cfg.march * hostility * stadium, 0, 1)) {
    meet(ctx, t, 'march', 'out');
  }
  const { type } = getRivalry(world, data, world.followedClubId, t.opponentId);
  if (type === 'twinned' || type === 'friendly') {
    if (draw(world, t.matchId, 'out', 'arrival') < cfg.hospitality.arrival[type]) hospitality(ctx, t, t.opponentId, 'prematch');
    return;
  }
  const arrival = world.flags['mday.gathering.late'] ? 'late' : (world.matchdayPlans[t.matchId]?.arrival ?? 'normal');
  const pre = clamp(cfg.prematch.base * cfg.prematch[arrival] * hostility * stadium, 0, 1);
  if (draw(world, t.matchId, 'out', 'prematch') < pre) meet(ctx, t, 'prematch', 'out');
}

/** After the match: outflow and the way back. */
export function homeward(ctx: SimContext, t: TripCtx): void {
  const { world, data } = ctx;
  const cfg = data.balance.trips.journey;
  const hostility = 1 + hostilityOf(world, data, t.opponentId) * cfg.hostilityWeight;
  const tension = (world.flags['mday.tension'] ?? 0) > 0 ? cfg.outflow.tensionFactor : 1;
  const out = clamp(cfg.outflow.base * tension * hostility * prescriptionFactor(data, t.travel, 'stadium'), 0, 1);
  if (draw(world, t.matchId, 'back', 'outflow') < out) meet(ctx, t, 'outflow', 'back');
  legHazards(ctx, t, 'back');
  roadLegs(ctx, t, 'back');
}

export function isOwnGroup(world: World, group: Group): boolean {
  return protagonistGroupId(world) === group.id;
}
