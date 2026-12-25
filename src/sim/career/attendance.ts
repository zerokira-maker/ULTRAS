/**
 * Followed-club matchdays from the protagonist's side (career onDayEnd, after
 * football has played the match): attend or not, ticket, work/study clash,
 * curva effects (respect, relations, heat, practice), morale by result,
 * career.lastMatch. M4a/M4b replace the "attend" part with the full matchday
 * (plan, live chronicle); M5 adds away trips (transport, events).
 */
import { agendaOn } from '@/core/agenda';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { ID, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { AttributeKey } from '@/data/schemas/people';
import { homeTicket } from '@/sim/club/agreements';
import { tell as tellClub } from '@/sim/club/news';
import { curvaOutOf, sectorClosed } from '@/sim/club/sector';
import { affiliatedGroup } from '@/sim/events/context';
import { clubDef } from '@/sim/football/defs';
import { clamp, round1 } from '@/sim/football/math';
import { findMatch, tierOfClub, type MatchLocation } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { practice } from '@/sim/members/growth';
import { getProtagonist, hasActiveDaspo, isInjured } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { matchSlot, rollAbsence } from './job';
import { refreshLadder } from './level0';
import { matchDayForTwo } from './partner';
import type { LastMatch } from './types';

/** Great-circle distance in km between two clubs' cities. */
export function clubDistanceKm(data: GameData, a: string, b: string): number {
  const ca = clubDef(data, a);
  const cb = clubDef(data, b);
  const rad = Math.PI / 180;
  const dLat = (cb.lat - ca.lat) * rad;
  const dLon = (cb.lon - ca.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(ca.lat * rad) * Math.cos(cb.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function isHomeMatch(world: World, m: Match): boolean {
  return m.home === world.followedClubId && !m.neutral;
}

/** Where he stands: an unknown position falls back to the default one. */
function standOf(data: GameData, p: Protagonist) {
  const cfg = data.balance.career;
  return cfg.standPositions[p.career.standPosition] ?? cfg.standPositions[cfg.defaultStandPosition];
}

/** He stands in the curva and it is closed for this match: nobody sells him a ticket. */
function standClosed(world: World, data: GameData, p: Protagonist, m: Match): boolean {
  return isHomeMatch(world, m) && !!standOf(data, p)?.inCurva && sectorClosed(world, m);
}

/** He pays now for a match to come (a ticket, a seat in a car): at most what is in his pocket. */
export function payAhead(p: Protagonist, matchId: ID, price: number): void {
  const paid = clamp(price, 0, Math.max(0, p.personalMoney));
  p.personalMoney = round1(p.personalMoney - paid);
  p.career.paidAhead[matchId] = round1((p.career.paidAhead[matchId] ?? 0) + paid);
}

/** What is left of a price once what he has already paid for that match is taken off. */
export function stillToPay(p: Protagonist, matchId: ID, price: number): number {
  return Math.max(0, price - (p.career.paidAhead[matchId] ?? 0));
}

/** What the match still costs the protagonist: ticket (+ travel for away matches), less what he has paid ahead. */
export function matchCost(world: World, data: GameData, p: Protagonist, m: Match): number {
  return stillToPay(p, m.id, fullCost(world, data, p, m));
}

/** 0 at home with a valid season ticket or with his sector closed. */
function fullCost(world: World, data: GameData, p: Protagonist, m: Match): number {
  const cfg = data.balance.career.matchTicket;
  if (isHomeMatch(world, m)) {
    if (p.career.seasonTicketSeason === world.season || standClosed(world, data, p, m)) return 0;
    const tier = tierOfClub(world, data, world.followedClubId);
    return homeTicket(world, data, cfg.homePriceByTier[tier - 1] ?? cfg.homePriceByTier[cfg.homePriceByTier.length - 1] ?? 0);
  }
  // M5: with a group trip the protagonist pays his share (ticket + part of the transport).
  const travel = world.matchdayPlans?.[m.id]?.travel;
  if (travel?.transport && (travel.status === 'planned' || travel.status === 'departed' || travel.status === 'done'))
    return travel.perHead;
  const other = m.home === world.followedClubId ? m.away : m.home;
  return Math.round(cfg.awayBase + cfg.awayPerKm * clubDistanceKm(data, world.followedClubId, other));
}

/** Planned attendance: explicit plan, otherwise home matches for season ticket holders. */
export function plansToAttend(world: World, p: Protagonist, m: Match): boolean {
  const planned = p.career.matchPlan[m.id];
  if (planned !== undefined) return planned;
  return isHomeMatch(world, m) && p.career.seasonTicketSeason === world.season;
}

export function matchOutcome(world: World, m: Match): LastMatch['outcome'] | null {
  const r = m.result;
  if (!r) return null;
  if (r.winnerId !== null) return r.winnerId === world.followedClubId ? 'win' : 'loss';
  const home = m.home === world.followedClubId;
  const diff = home ? r.home - r.away : r.away - r.home;
  return diff > 0 ? 'win' : diff < 0 ? 'loss' : 'draw';
}

/** Today's played match of the followed club, if any. */
export function todaysFollowedMatch(ctx: SimContext): MatchLocation | null {
  for (const e of agendaOn(ctx.world, ctx.world.date)) {
    if (e.kind !== 'match' || !e.refId) continue;
    const loc = findMatch(ctx.world, e.refId);
    if (loc?.match.result) return loc;
  }
  return null;
}

export function processFollowedMatch(ctx: SimContext): void {
  const { world, data } = ctx;
  const loc = todaysFollowedMatch(ctx);
  if (!loc) return;
  const m = loc.match;
  const outcome = matchOutcome(world, m);
  if (!outcome) return;
  const p = getProtagonist(world);
  const cfg = data.balance.career;
  const home = isHomeMatch(world, m);
  let attended = false;
  let outside = false;

  if (standClosed(world, data, p, m)) outside = closedStand(ctx, p, m);
  else if (plansToAttend(world, p, m)) {
    const cost = matchCost(world, data, p, m);
    // DASPO (sez. 19): no stadium; the protagonist can still work behind the scenes.
    if (hasActiveDaspo(p, world.date)) {
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.missedMatch.title',
        bodyKey: 'inbox.career.missedMatch.body.daspo',
        params: { until: p.status.daspo?.until ?? '', reporting: p.status.daspo?.reporting ? 1 : 0 },
      });
    } else if (isInjured(p, world.date)) {
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.missedMatch.title',
        bodyKey: 'inbox.career.missedMatch.body.unavailable',
        params: {},
      });
    } else if (!home && world.matchdayPlans?.[m.id]?.travel?.status === 'banned') {
      // Away ban (questura, sez. 17): no trip for anyone.
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.missedMatch.title',
        bodyKey: 'trips.msg.missedBanned.body',
        params: { opponent: clubDef(data, m.home).name },
      });
    } else if (p.personalMoney < cost) {
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.missedMatch.title',
        bodyKey: 'inbox.career.missedMatch.body.money',
        params: { cost },
      });
    } else {
      attended = true;
      p.personalMoney -= cost;
      const opponent = clubDef(data, home ? m.away : m.home).name;
      rollAbsence(ctx, p, matchSlot(data, m.date, m.kickoff), opponent);
      countAttendance(p, home);
      stand(ctx, p, home);
    }
  }
  const moraleTable = attended || outside ? cfg.attendance.morale : cfg.attendance.absentMorale;
  p.status.morale = clamp(p.status.morale + moraleTable[outcome], 0, 100);
  const opponentId = m.home === world.followedClubId ? m.away : m.home;
  p.career.lastMatch = { matchId: m.id, date: m.date, home, opponentId, outcome, attended };
  matchDayForTwo(world, data, p, attended || outside ? (home ? 'home' : 'away') : 'free');
  delete p.career.matchPlan[m.id];
  delete p.career.paidAhead[m.id];
  refreshLadder(ctx);
}

/**
 * His sector is closed: outside with his group (true), or at home. The season ticket and the match
 * plan have no say: who goes answered the leader, or is the leader (sim/club/closure.ts).
 */
function closedStand(ctx: SimContext, p: Protagonist, m: Match): boolean {
  const { world, data } = ctx;
  const closure = world.clubAffairs?.closure;
  const member = affiliatedGroup(world) !== null;
  const opponent = clubDef(data, m.away).name;
  const goes =
    curvaOutOf(world, m) === 'outside' && closure?.attends === true && !hasActiveDaspo(p, world.date) && !isInjured(p, world.date);
  if (goes) {
    rollAbsence(ctx, p, matchSlot(data, m.date, m.kickoff), opponent);
    stand(ctx, p, true);
  } else if (plansToAttend(world, p, m) && (!member || curvaOutOf(world, m) === 'outside')) tellClub(ctx, 'closure.missed', { opponent });
  return goes;
}

function countAttendance(p: Protagonist, home: boolean): void {
  if (home) {
    p.attendance.home += 1;
    p.attendance.season.home += 1;
  } else {
    p.attendance.away += 1;
    p.attendance.season.away += 1;
  }
  p.attendance.career += 1;
}

/** What a match with the others gives, in the stand or outside its gates. */
function stand(ctx: SimContext, p: Protagonist, home: boolean): void {
  const { world, data } = ctx;
  const cfg = data.balance.career;
  const pos = standOf(data, p);
  if (!pos) return;
  if (pos.inCurva || !home) p.career.curvaMatchesSeason += 1;
  const respect = pos.respect + (home ? 0 : cfg.attendance.awayRespectBonus);
  p.status.respect = round1(clamp(p.status.respect + respect, 0, 100));
  p.status.heat = round1(clamp(p.status.heat + pos.heat, 0, 100));
  for (const [key, xp] of Object.entries(pos.practice)) practice(data, p, key as AttributeKey, xp ?? 0);
  const group = affiliatedGroup(world);
  if (group && pos.relation > 0) {
    const others = group.memberIds.filter((id) => id !== p.id);
    const n = ctx.rng.int(cfg.attendance.membersMet.min, cfg.attendance.membersMet.max);
    for (const id of ctx.rng.shuffle(others).slice(0, n)) changeRelation(world, p.id, id, pos.relation);
  }
}
