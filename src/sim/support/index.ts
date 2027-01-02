/**
 * Support index (IT, 0-100) of a curva for one match (sez. 16.4). Pure: reads
 * the World, never consumes RNG (expected values instead of random turnout), so
 * Simula and Gioca see the same IT and queries can show it.
 *
 *   IT = w.presence * presence + w.vocal * vocal + w.coordination * coordination
 *      + w.choreography * choreography + w.morale * morale + w.flags * flags + weather + movement + moment
 *
 * Terms (0-1 unless noted), balance/support.json:
 *   presence      expected headcount / reference (tier; away sector = reference * awayReferenceShare)
 *   vocal         (mean(Voice, Stamina) of the present - 1) / 19
 *   coordination  chant leader (Leadership, Voice; less without a megaphone) and drummers (Rhythm, count, one per drum)
 *   choreography  match plan (planModifiers: choreography.ts), 0 without a plan
 *   morale        mean morale of the present / 100
 *   flags         flag wavers (Flag waving, count, one per flag) and the weather
 *   weather       signed IT points (sim/weather/effects.ts), the same for both curve
 *   movement      signed IT points: a national campaign of ours, at home (sim/movement/rules.ts supportLoss)
 *   moment        signed IT points, live only (sim/support/barometer.ts)
 *
 * Followed club: computed from the Member records of the curva's detailed groups, each with the flags, drums and
 * megaphones it takes to the match (brought.ts): they limit what its people do, they add nothing by themselves.
 * Other clubs: estimated from the aggregate fanbase (numbers, respect).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { SupportBalance } from '@/data/schemas/supportBalance';
import { clubDistanceKm } from '@/sim/career/attendance';
import { curvaOutOf } from '@/sim/club/sector';
import { easedTurnout } from '@/sim/movement/relief';
import { lostGroundTurnout } from '@/sim/ventures/relief';
import { supportLoss } from '@/sim/movement/rules';
import { guestsOut, rulesFor } from '@/sim/politics/measures';
import type { ClosureChoice } from '@/sim/club/types';
import { commonCoordination } from '@/sim/curva/common';
import { clamp, round1 } from '@/sim/football/math';
import type { SupportInput } from '@/sim/football/matchEngine';
import { tierOfClub } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { hasActiveDaspo, isInjured } from '@/sim/members/people';
import { drummersOf, flagWaversOf, type Units } from '@/sim/group/equipment';
import { weatherFlags, weatherPresence, weatherSupport } from '@/sim/weather/effects';
import { equipmentAt, usualEquipment } from './brought';
import { drummerBonus, setlistBonus } from './chants';
import { choreographyTerm } from './choreography';
import { followedSideOf, isFollowedClub, plannerGroup } from './planBase';
import type { Member } from '@/sim/members/types';
import type { Group } from '@/sim/group/types';

export type CurvaSide = 'home' | 'away';

export interface SupportTerms {
  presence: number;
  vocal: number;
  coordination: number;
  choreography: number;
  morale: number;
  flags: number;
  /** Signed IT points. */
  weather: number;
  /** Signed IT points. Absent without a campaign. */
  movement?: number;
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
  flags: 0,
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
    w.flags * t.flags +
    t.weather +
    (t.movement ?? 0) +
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
  const { homeShare, tripShare } = rulesFor(world, data, match);
  if (side === 'home') return weather * homeShare * (match.home === world.followedClubId ? easedTurnout(world, data) * lostGroundTurnout(world, data) : 1);
  const km = clubDistanceKm(data, match.home, match.away);
  return clamp(cfg.awayBase * Math.exp(-km / cfg.awayDecayKm), cfg.awayMin, 1) * weather * tripShare;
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
  const fb = world.fanbases[clubId];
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

/** A group with what it takes to the match and who waves its flags. */
interface Equipped {
  group: Group;
  brought: Units;
  wavers: string[];
}

function detailedTerms(
  world: World,
  data: GameData,
  equipped: Equipped[],
  match: Match,
  turnout: number,
  reference: number,
): SupportTerms {
  const cfg = data.balance.support;
  let present = 0;
  let pRecords = 0;
  let vocal = 0;
  let morale = 0;
  const presence = new Map<string, number>();
  for (const { group: g } of equipped) {
    for (const id of g.memberIds) {
      const m = world.members[id];
      if (!m) continue;
      const p = memberPresence(cfg, m, match.date) * turnout;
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
    for (const { group: g, brought } of equipped) {
      for (const id of g.roles[roleId] ?? []) {
        const p = presence.get(id) ?? 0;
        const m = world.members[id];
        if (!m || p <= 0) continue;
        const value = norm20((m.attributes.leadership + m.attributes.voice) / 2) * (brought.megaphone > 0 ? 1 : c.noMegaphone);
        leader = p * value + (1 - p) * c.noLeader;
        break search;
      }
    }
  }
  /** People at work over the whole curva, each group with as many as its pieces: skill 0-1 x how many of the needed. */
  const atWork = (needed: number, who: (e: Equipped) => { ids: string[]; pieces: number }, attribute: 'rhythm' | 'flagWaving'): number => {
    let count = 0;
    let points = 0;
    for (const e of equipped) {
      const { ids, pieces } = who(e);
      let present = 0;
      let skill = 0;
      for (const id of ids) {
        const p = presence.get(id) ?? 0;
        const m = world.members[id];
        if (!m || p <= 0) continue;
        present += p;
        skill += p * m.attributes[attribute];
      }
      if (present <= 0) continue;
      const busy = Math.min(present, pieces);
      count += busy;
      points += (skill * busy) / present;
    }
    return count > 0 ? norm20(points / count) * Math.min(1, count / needed) : 0;
  };
  const drums = atWork(c.drummersNeeded, (e) => ({ ids: drummersOf(data, e.group), pieces: e.brought.drum }), 'rhythm');
  const flags = atWork(cfg.flags.needed, (e) => ({ ids: e.wavers, pieces: e.brought.flag }), 'flagWaving');

  return {
    ...ZERO_TERMS,
    presence: clamp(present / reference, 0, 1),
    vocal: pRecords > 0 ? norm20(vocal / pRecords) : norm20(cfg.vocal.aggregateBase),
    coordination: c.leaderShare * leader + (1 - c.leaderShare) * drums,
    morale: pRecords > 0 ? clamp(morale / pRecords / 100, 0, 1) : cfg.morale.aggregate / 100,
    flags: flags * weatherFlags(world, data, match),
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
 *   coordination  base + setlist bonus + assigned drummers, one per drum (chants.ts)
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
  const plan = world.matchdayPlans[match.id];
  if (!plan || !ours) return none;
  const mod = data.balance.matchday;
  const group = plannerGroup(world);
  const drums = group ? equipmentAt(world, data, group, match.id).drum : 0;
  const bonus = setlistBonus(world, data, plan.prematch ? plan.prematch.setlist : plan.chantSetlist);
  const delay =
    plan.prematch?.delayed === true ? mod.gate.delayPenalty / Math.max(1, data.balance.support.weights.presence) : 0;
  return {
    choreography: choreographyTerm(world, data, match, plan, base.present),
    weather,
    coordination: clamp(base.coordination + together + bonus + drummerBonus(world, data, plan, drums, group ? drummersOf(data, group) : []), 0, 1),
    presence: clamp(base.presence - delay, 0, 1),
  };
}

/** What the group takes and who waves its flags: as usual, or as its plan says. */
function equip(world: World, data: GameData, match: Match, group: Group, planned: boolean): Equipped {
  if (!planned) return { group, brought: usualEquipment(data, group), wavers: flagWaversOf(data, group) };
  const plan = plannerGroup(world)?.id === group.id ? world.matchdayPlans[match.id] : undefined;
  return {
    group,
    brought: equipmentAt(world, data, group, match.id),
    wavers: flagWaversOf(data, group, plan?.assignments.flagWavers),
  };
}

/** IT terms of one curva before the match plan (moment = 0). `planned`: with the material and the flag wavers of the plan. */
export function baseSupportTerms(world: World, data: GameData, match: Match, side: CurvaSide, planned = false): SupportTerms {
  const clubId = side === 'home' ? match.home : match.away;
  const travelling = match.neutral || side === 'away';
  const turnout = turnoutFor(world, data, match, side);
  const reference = referenceFor(world, data, clubId, travelling);
  const groups = detailedGroups(world, clubId);
  return groups.length > 0
    ? detailedTerms(world, data, groups.map((g) => equip(world, data, match, g, planned)), match, turnout, reference)
    : aggregateTerms(world, data, clubId, turnout, reference);
}

/** IT terms of one curva for a match (moment = 0: pre-match). */
export function supportTermsFor(world: World, data: GameData, match: Match, side: CurvaSide): SupportTerms {
  const terms = baseSupportTerms(world, data, match, side, true);
  const loss = side === 'home' ? supportLoss(world, data, match) : 0;
  return { ...terms, ...planModifiers(world, data, match, side, terms), ...(loss > 0 && { movement: -loss }) };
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
    away: guestsOut(world, data, match) ? 0 : computeSupportIndex(cfg, supportTermsFor(world, data, match, 'away')),
  };
}
