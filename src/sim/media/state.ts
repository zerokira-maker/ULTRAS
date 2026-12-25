/**
 * world.media: pages of the groups of our curva, our posts and statements, the crisis in progress.
 * Formulas: header of src/data/schemas/mediaBalance.ts. No RNG; only light imports, because
 * core/world.ts and the save migration create the state from here.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { clamp } from '@/sim/football/math';
import type { Group, GroupStats } from '@/sim/group/types';
import type { GroupSocial, MediaCrisis, MediaState } from './types';

/** As many as a group like this one has. */
export function expectedFollowers(data: GameData, group: Group): number {
  const { perMember, base, perReputation } = data.balance.media.followers;
  return Math.max(0, sizeOf(group) * perMember * (base + (group.stats.reputation / 100) * perReputation));
}

export const milestoneAt = (data: GameData, followers: number): number =>
  Math.max(0, ...data.balance.media.followers.milestones.filter((m) => m <= followers));

function newPage(data: GameData, group: Group): GroupSocial {
  const followers = Math.round(expectedFollowers(data, group));
  return { followers, history: [], milestone: milestoneAt(data, followers) };
}

export function emptyMediaState(): MediaState {
  return { social: {}, posts: [], statements: [], crisis: null, crisisEndedOn: null };
}

/** New game (once the groups exist) and older saves. */
export function createMedia(world: World, data: GameData): MediaState {
  return {
    ...emptyMediaState(),
    social: Object.fromEntries(followedGroups(world).map((g) => [g.id, newPage(data, g)])),
  };
}

/** Day start: a new group opens its page, a group that is no more loses it, with its crisis. */
export function syncPages(world: World, data: GameData): void {
  const { media } = world;
  const groups = followedGroups(world);
  const alive = new Set(groups.map((g) => g.id));
  for (const id of Object.keys(media.social)) if (!alive.has(id)) delete media.social[id];
  for (const g of groups) media.social[g.id] ??= newPage(data, g);
  if (media.crisis && !alive.has(media.crisis.groupId)) media.crisis = null;
}

/** To change it. */
export function pageOf(world: World, data: GameData, group: Group): GroupSocial {
  return (world.media.social[group.id] ??= newPage(data, group));
}

/** Read only: a group born today has no page yet. */
export function pageSeen(world: World, data: GameData, group: Group): GroupSocial {
  return world.media.social[group.id] ?? newPage(data, group);
}

/** Weight of its words: 1 = as followed as a group like this one. */
export function reachOf(world: World, data: GameData, group: Group): number {
  const { min, max } = data.balance.media.followers.reach;
  const expected = expectedFollowers(data, group);
  return expected > 0 ? clamp(pageSeen(world, data, group).followers / expected, min, max) : min;
}

export function growFollowers(world: World, data: GameData, group: Group, share: number): void {
  const page = pageOf(world, data, group);
  page.followers = Math.max(0, Math.round(page.followers * (1 + share)));
}

/** The crisis of this group, if any. */
export function crisisOf(world: World, groupId: string | undefined): MediaCrisis | null {
  const { crisis } = world.media;
  return crisis && crisis.groupId === groupId ? crisis : null;
}

/** What a change of the public image is worth from where it is now: less and less towards 0 and 100. */
export const imageShift = (image: number, delta: number): number =>
  (delta * (delta < 0 ? image : 100 - image)) / 50;

/** Clamped but not rounded: many of these changes are smaller than the decimal the other systems keep. */
export function nudge(group: Group, delta: Partial<Record<keyof GroupStats, number>>): void {
  for (const [key, value] of Object.entries(delta) as [keyof GroupStats, number][])
    group.stats[key] = clamp(
      group.stats[key] + (key === 'publicImage' ? imageShift(group.stats[key], value) : value),
      0,
      100,
    );
}
