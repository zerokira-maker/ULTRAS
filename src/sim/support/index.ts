/**
 * Support index (IT, 0-100) of a curva for one match (sez. 16.4). Pure: reads
 * the World, never consumes RNG (expected values instead of random turnout), so
 * Simula and Gioca see the same IT and queries can show it.
 *
 *   IT = w.presence * presence + w.vocal * vocal + w.coordination * coordination
 *      + w.choreography * choreography + w.morale * morale + weather + moment
 *
 * Terms (0-1 unless noted), balance/support.json:
 *   presence      expected headcount / reference (tier; away sector = reference * awayReferenceShare)
 *   vocal         (mean(Voice, Stamina) of the present - 1) / 19
 *   coordination  chant leader (Leadership, Voice) and drummers (Rhythm, count)
 *   choreography  match plan (planModifiers: choreography.ts), 0 without a plan
 *   morale        mean morale of the present / 100
 *   weather       signed IT points (sim/weather/effects.ts), the same for both curve
 *   moment        signed IT points, live only (sim/support/barometer.ts)
 *
 * Followed club: computed from the Member records of the curva's detailed groups.
 * Other clubs: estimated from the aggregate fanbase (numbers, respect).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { SupportBalance } from '@/data/schemas/supportBalance';
import { clubDistanceKm } from '@/sim/career/attendance';
import { curvaOutOf } from '@/sim/club/sector';
import type { ClosureChoice } from '@/sim/club/types';
import { commonCoordination } from '@/sim/curva/common';
import { clamp, round1 } from '@/sim/football/math';
import type { SupportInput } from '@/sim/football/matchEngine';
import { tierOfClub } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { hasActiveDaspo, isInjured } from '@/sim/members/people';
import { weatherPresence, weatherSupport } from '@/sim/weather/effects';
import { drummerBonus, setlistBonus } from './chants';
import { choreographyTerm } from './choreography';
import { followedSideOf, isFollowedClub } from './planBase';
import type { Member } from '@/sim/members/types';
import type { Group } from '@/sim/group/types';

export type CurvaSide = 'home' | 'away';

export interface SupportTerms {
  presence: number;
  vocal: number;
  coordination: number;
  choreography: number;
  morale: number;
  /** Signed IT points. */
  weather: number;
  /** Signed IT points. */
  moment: number;
  /** Expected headcount (UI, chronicle "{count} in curva"). */
  present: number;
}

export const ZERO_TERMS: SupportTerms = {
  presence: 0,
  vocal: 0,
  coordination: 0,
  choreography: 0,
  morale: 0,
  weather: 0,
  moment: 0,
  present: 0,
};

/** The sez. 16.4 formula. One decimal, clamped to 0-100. */
export function computeSupportIndex(cfg: SupportBalance, t: SupportTerms): number {
  const w = cfg.weights;
  const it =
    w.presence * t.presence +
    w.vocal * t.vocal +
    w.coordination * t.coordination +
    w.choreography * t.choreography +
    w.morale * t.morale +
    t.weather +
    t.moment;
  return round1(clamp(it, 0, 100));
}

const norm20 = (v: number): number => clamp((v - 1) / 19, 0, 1);

/** Share of a curva that follows the team to this match. */
export function turnoutFor(world: World, data: GameData, match: Match, side: CurvaSide): number {
  const cfg = data.balance.support.presence;
  // On neutral ground both curve travel.
  if (match.neutral) return cfg.neutralTurnout * weatherPresence(world, data, match, 'away');
  const weather = weatherPresence(world, data, match, side);
  if (side === 'home') return weather;
  const km = clubDistanceKm(data, match.home, match.away);
  return clamp(cfg.awayBase * Math.exp(-km / cfg.awayDecayKm), cfg.awayMin, 1) * weather;
}

function referenceFor(world: World, data: GameData, clubId: string, travelling: boolean): number {
  const cfg = data.balance.support.presence;
  const tier = tierOfClub(world, data, clubId);
  const ref = cfg.referenceByTier[tier - 1] ?? cfg.referenceByTier[cfg.referenceByTier.length - 1] ?? 1;
  return travelling ? ref * cfg.awayReferenceShare : ref;
}

/** Expected presence of a detailed member at a match (0 if injured, ill or under DASPO). */
export function memberPresence(cfg: SupportBalance, m: Member, date: string): number {
  if (isInjured(m, date)) return 0;
  if (m.life.illUntil !== null && m.life.illUntil >= date) return 0;
  if (hasActiveDaspo(m, date)) return 0;
  const p = cfg.presence;
  return clamp(
    (m.status.availability / 100) * (p.passionBase + m.attributes.passion * p.passionPerPoint),
    0,
    1,
  );
}

/** Detailed groups of a curva, hegemon first (it leads the chants, sez. 13). */
function detailedGroups(world: World, clubId: string): Group[] {
  // Optional chaining: old saves replay matches in migrations before fanbases exist (v1 -> v2).
  const fb = world.fanbases?.[clubId];
  if (!fb) return [];
  const out: Group[] = [];
  for (const id of fb.groupIds) {
    const g = world.groups[id];
    if (g && !g.dissolvedOn) out.push(g);
  }
  const heg = out.findIndex((g) => g.id === fb.hegemonGroupId);
  if (heg > 0) out.unshift(...out.splice(heg, 1));
  return out;
}

function detailedTerms(
  world: World,
  data: GameData,
  groups: Group[],
  date: string,
  turnout: number,
  reference: number,
): SupportTerms {
  const cfg = data.balance.support;
  let present = 0;
  let pRecords = 0;
  let vocal = 0;
  let morale = 0;
  const presence = new Map<string, number>();
  for (const g of groups) {
    for (const id of g.memberIds) {
      const m = world.members[id];
      if (!m) continue;
      const p = memberPresence(cfg, m, date) * turnout;
      presence.set(id, p);
      pRecords += p;
      vocal += (p * (m.attributes.voice + m.attributes.stamina)) / 2;
      morale += p * m.status.morale;
    }
    present += g.baseMembers * cfg.presence.baseTurnout * turnout;
  }
  present += pRecords;

  const c = cfg.coordination;
  let leader = c.noLeader;
  search: for (const roleId of c.leaderRoles) {
    for (const g of groups) {
      for (const id of g.roles[roleId] ?? []) {
        const p = presence.get(id) ?? 0;
        const m = world.members[id];
        if (!m || p <= 0) continue;
        const value = norm20((m.attributes.leadership + m.attributes.voice) / 2);
        leader = p * value + (1 - p) * c.noLeader;
        break search;
      }
    }
  }
  let drummers = 0;
  let rhythm = 0;
  for (const roleId of c.drummerRoles) {
    for (const g of groups) {
      for (const id of g.roles[roleId] ?? []) {
        const p = presence.get(id) ?? 0;
        const m = world.members[id];
        if (!m || p <= 0) continue;
        drummers += p;
        rhythm += p * m.attributes.rhythm;
      }
    }
  }
  const drums = drummers > 0 ? norm20(rhythm / drummers) * Math.min(1, drummers / c.drummersNeeded) : 0;

  return {
    ...ZERO_TERMS,
    presence: clamp(present / reference, 0, 1),
    vocal: pRecords > 0 ? norm20(vocal / pRecords) : norm20(cfg.vocal.aggregateBase),
    coordination: c.leaderShare * leader + (1 - c.leaderShare) * drums,
    morale: pRecords > 0 ? clamp(morale / pRecords / 100, 0, 1) : cfg.morale.aggregate / 100,
    present: Math.round(present),
  };
}

function aggregateTerms(
  world: World,
  data: GameData,
  clubId: string,
  turnout: number,
  reference: number,
): SupportTerms {
  const cfg = data.balance.support;
  const fb = world.fanbases?.[clubId];
  if (!fb) return { ...ZERO_TERMS };
  const numbers = fb.aggregate.numbers || fb.aggregateGroups.reduce((s, g) => s + g.size, 0);
  const respect = fb.aggregate.respect;
  const present = numbers * cfg.presence.aggregateTurnout * turnout;
  return {
    ...ZERO_TERMS,
    presence: clamp(present / reference, 0, 1),
    vocal: norm20(cfg.vocal.aggregateBase + (respect - 50) * cfg.vocal.aggregatePerRespect),
    coordination: clamp(
      cfg.coordination.aggregateBase + (respect - 50) * cfg.coordination.aggregatePerRespect,
      0,
      1,
    ),
    morale: cfg.morale.aggregate / 100,
    present: Math.round(present),
  };
}

/**
 * Pre-match modifiers of the followed curva that come from other systems:
 *   choreography  match plan (sealed result at kick-off, else the expectation), 0-1 (choreography.ts)
 *   coordination  base + setlist bonus (chants.ts)
 *   presence      minus the gate delay penalty once sealed (matchday.ts)
 *   weather       IT points of the day (sim/weather/effects.ts)
 * Pure: reads the plan, never draws RNG. Other curve and matches without a plan: choreography 0.
 */
export function planModifiers(
  world: World,
  data: GameData,
  match: Match,
  side: CurvaSide,
  base: SupportTerms,
): Pick<SupportTerms, 'choreography' | 'weather' | 'coordination' | 'presence'> {
  const ours = side === followedSideOf(world, match) && isFollowedClub(world, match);
  // One voice for the whole curva, decided by the leaders (sim/curva/common.ts): plan or not.
  const together = ours ? commonCoordination(world, data, match.id) : 0;
  const weather = weatherSupport(world, data, match);
  const none = {
    choreography: 0,
    weather,
    coordination: clamp(base.coordination + together, 0, 1),
    presence: base.presence,
  };
  // Optional chaining: old saves replay matches in migrations before the v6 field exists.
  const plan = world.matchdayPlans?.[match.id];
  if (!plan || !ours) return none;
  const mod = data.balance.matchday;
  const bonus = setlistBonus(world, data, plan.prematch ? plan.prematch.setlist : plan.chantSetlist);
  const delay =
    plan.prematch?.delayed === true ? mod.gate.delayPenalty / Math.max(1, data.balance.support.weights.presence) : 0;
  return {
    choreography: choreographyTerm(world, data, match, plan, base.present),
    weather,
    coordination: clamp(base.coordination + together + bonus + drummerBonus(world, data, plan), 0, 1),
    presence: clamp(base.presence - delay, 0, 1),
  };
}

/** IT terms of one curva before the match plan (moment = 0). */
export function baseSupportTerms(world: World, data: GameData, match: Match, side: CurvaSide): SupportTerms {
  const clubId = side === 'home' ? match.home : match.away;
  const travelling = match.neutral || side === 'away';
  const turnout = turnoutFor(world, data, match, side);
  const reference = referenceFor(world, data, clubId, travelling);
  const groups = detailedGroups(world, clubId);
  return groups.length > 0
    ? detailedTerms(world, data, groups, match.date, turnout, reference)
    : aggregateTerms(world, data, clubId, turnout, reference);
}

/** IT terms of one curva for a match (moment = 0: pre-match). */
export function supportTermsFor(world: World, data: GameData, match: Match, side: CurvaSide): SupportTerms {
  const terms = baseSupportTerms(world, data, match, side);
  return { ...terms, ...planModifiers(world, data, match, side, terms) };
}

/** Our curva is not in its sector: the rest of the stadium, and what comes over the wall from outside. */
function closedIndex(world: World, data: GameData, match: Match, out: ClosureChoice): number {
  const cfg = data.balance.club.closure;
  if (out === 'home') return cfg.stadium;
  const usual = computeSupportIndex(data.balance.support, baseSupportTerms(world, data, match, 'home'));
  return round1(clamp(cfg.stadium + cfg.outsideShare * usual, 0, 100));
}

/** Pre-match IT of both curve. */
export function supportIndexForMatch(world: World, data: GameData, match: Match): SupportInput {
  const cfg = data.balance.support;
  const out = curvaOutOf(world, match);
  return {
    home: out ? closedIndex(world, data, match, out) : computeSupportIndex(cfg, supportTermsFor(world, data, match, 'home')),
    away: computeSupportIndex(cfg, supportTermsFor(world, data, match, 'away')),
  };
}
