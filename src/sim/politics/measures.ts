/**
 * What the measures of the government do to a match or to a day. Pure reads, the same for every
 * club and every group: trips, support, gates, law, career and events ask here.
 *
 *   measuresOn(world, date)          in force that day (also ended since)
 *   rulesFor(world, data, match)     what they change for a match
 *   guestsOut(world, data, match)    the away fans are not in the stadium
 *   tripForbidden(world, data, id)   it is one of our trips, and nobody can go
 *   measuresFor(world, data, match)  the ones our curva feels in one of its matches
 *   daspoFactor(world, data)         on the length of a DASPO given today
 */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { MeasureEffects } from '@/data/schemas/politicsBalance';
import { clubDef } from '@/sim/football/defs';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { getRivalry } from '@/sim/rivals/relations';
import type { Measure } from './types';

type Fixture = Pick<Match, 'id' | 'date' | 'home' | 'away' | 'neutral'>;

export interface MatchRules {
  /** The measure that keeps the away fans out. */
  ban: Measure | null;
  /** The ones that let fewer of them travel. */
  limits: Measure[];
  tripShare: number;
  homeShare: number;
  pyro: number;
  gate: number;
}

export function measuresOn(world: World, date: GameDate): Measure[] {
  const { past, measures } = world.politics;
  return [...past, ...measures].filter((m) => m.from <= date && date <= m.until);
}

const effectsOf = (data: GameData, m: Measure): MeasureEffects => data.balance.politics.kinds[m.kind].effects;

const appliesTo = (data: GameData, m: Measure, match: Fixture): boolean => m.region === null || clubDef(data, match.home).region === m.region;

export function bansGuests(world: World, data: GameData, m: Measure, match: Fixture): boolean {
  const { bans } = effectsOf(data, m);
  // On neutral ground nobody is the guest of the other.
  return bans.length > 0 && !match.neutral && appliesTo(data, m, match) && bans.includes(getRivalry(world, data, match.home, match.away).type);
}

export function rulesFor(world: World, data: GameData, match: Fixture): MatchRules {
  const on = measuresOn(world, match.date).filter((m) => appliesTo(data, m, match));
  const all = (key: 'tripShare' | 'homeShare' | 'pyro' | 'gate'): number => on.reduce((f, m) => f * effectsOf(data, m)[key], 1);
  return {
    ban: on.find((m) => bansGuests(world, data, m, match)) ?? null,
    limits: match.neutral ? [] : on.filter((m) => effectsOf(data, m).tripShare < 1),
    tripShare: match.neutral ? 1 : all('tripShare'),
    homeShare: match.neutral ? 1 : all('homeShare'),
    pyro: all('pyro'),
    gate: all('gate'),
  };
}

/** Kept out by a measure, or (only our trips are decided one by one) by the questura. */
export function guestsOut(world: World, data: GameData, match: Fixture): boolean {
  if (match.neutral) return false;
  if (match.away === world.followedClubId && world.matchdayPlans[match.id]?.travel?.status === 'banned') return true;
  return rulesFor(world, data, match).ban !== null;
}

export function tripForbidden(world: World, data: GameData, matchId: string): boolean {
  const match = findMatch(world, matchId)?.match;
  return match?.away === world.followedClubId && guestsOut(world, data, match);
}

/** Does it change anything for our curva in this match of ours? */
export function touchesUs(world: World, data: GameData, m: Measure, match: Fixture): boolean {
  const fx = effectsOf(data, m);
  const home = match.home === world.followedClubId;
  if (match.date < m.from || match.date > m.until || !appliesTo(data, m, match)) return false;
  if (fx.bans.length > 0) return bansGuests(world, data, m, match);
  return fx.pyro !== 1 || fx.gate !== 1 || (!match.neutral && (home ? fx.homeShare : fx.tripShare) < 1);
}

export const measuresFor = (world: World, data: GameData, match: Fixture): Measure[] =>
  world.politics.measures.filter((m) => touchesUs(world, data, m, match));

export const daspoFactor = (world: World, data: GameData): number =>
  measuresOn(world, world.date).reduce((f, m) => f * effectsOf(data, m).daspo, 1);
