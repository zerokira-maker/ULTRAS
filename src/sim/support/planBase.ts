/**
 * Small shared helpers of the matchday plan: who plans, which side the followed
 * club is on, the club relation, plan defaults. No game rules here.
 */
import type { World } from '@/core/world';
import type { Group } from '@/sim/group/types';
import { protagonistGroupId } from '@/sim/group/queries';
import { clamp } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';
import type { MatchdayPlan } from './types';

/** Group whose curva plan the protagonist works on (his own, or the one he frequents). */
export function plannerGroup(world: World): Group | null {
  const id = protagonistGroupId(world);
  const g = id ? world.groups[id] : undefined;
  return g && !g.dissolvedOn ? g : null;
}

export function isFollowedClub(world: World, match: Match): boolean {
  return match.home === world.followedClubId || match.away === world.followedClubId;
}

export function followedSideOf(world: World, match: Match): 'home' | 'away' {
  return match.home === world.followedClubId ? 'home' : 'away';
}

/** Relation of the followed club with a group, -100..100 (0 until something moves it). */
export function clubRelation(world: World, groupId: string): number {
  return world.clubs[world.followedClubId]?.relationWithGroups[groupId] ?? 0;
}

export function addClubRelation(world: World, groupId: string, delta: number): void {
  const club = world.clubs[world.followedClubId];
  if (!club) return;
  club.relationWithGroups[groupId] = clamp((club.relationWithGroups[groupId] ?? 0) + delta, -100, 100);
}

export function emptyPlan(world: World, matchId: string): MatchdayPlan {
  return {
    matchId,
    updatedOn: world.date,
    choreographyId: null,
    choreographySetOn: null,
    choreographyCustom: { design: null, colours: null, text: null },
    chantSetlist: [],
    banners: [],
    assignments: { flagWavers: [], drummers: [], stewards: [] },
    protest: null,
    arrival: 'normal',
    carried: {},
    travel: null,
    prematch: null,
    live: null,
    settled: false,
  };
}

/** The plan of a match, created empty on first access. */
export function planOf(world: World, matchId: string): MatchdayPlan {
  return (world.matchdayPlans[matchId] ??= emptyPlan(world, matchId));
}

/** Weather severity 0-1 (wind, rain) of a match. M8 (weather system) fills it; 0 until then. */
export function weatherSeverity(): { wind: number; rain: number } {
  return { wind: 0, rain: 0 };
}

/** Days between two game dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
