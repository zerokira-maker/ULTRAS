/**
 * Is our sector closed for a match, and where does the curva go that day. Pure reads, kept apart
 * from closure.ts because almost every system of the matchday asks (support, curva, career, events).
 * At kick-off the answer is sealed in the match plan (prematch.closed): it stays true for who reads
 * it after the closure has been served.
 */
import type { World } from '@/core/world';
import { allMatches, findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import type { ClosureChoice } from './types';

/** Where the curva is during the match: null = in its sector. Not decided = home. */
export function curvaOutOf(world: World, match: { id: string }): ClosureChoice | null {
  // Optional chaining: old saves replay matches in migrations before the field exists.
  const sealed = world.matchdayPlans?.[match.id]?.prematch;
  if (sealed) return sealed.closed ?? null;
  const closure = world.clubAffairs?.closure;
  return closure && closure.matchId === match.id ? (closure.choice ?? 'home') : null;
}

export const sectorClosed = (world: World, match: { id: string }): boolean => curvaOutOf(world, match) !== null;

/** Home matches of our club this season, played or not, by date: the ones the curva can go to. */
export function homeSchedule(world: World): Match[] {
  return [...allMatches(world)]
    .map((l) => l.match)
    .filter((m) => m.home === world.followedClubId && !m.neutral && !!world.clubs[m.away])
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
}

/** Is today the day of the match with the sector closed (before and after it is played). */
export function sectorClosedToday(world: World): boolean {
  const id = world.clubAffairs?.closure?.matchId;
  return !!id && findMatch(world, id)?.match.date === world.date;
}
