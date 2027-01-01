/** View models of the stolen pezze and of the new start after the end of a group. Read only. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { EXPELLED_FLAG_PREFIX } from '@/sim/career/promotion';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { groupLeaderId } from '@/sim/group/queries';
import { fullName } from '@/sim/members/people';
import { clubDef, hasClub } from '@/sim/football/defs';
import { twinnedClubs } from '@/sim/rivals/relations';
import { canRestart } from './end';
import { followersOf } from './restart';
import { allThefts, trophiesOf } from './store';
import type { BannerTheft } from './types';
import { npcDeciders, ourGroup, protagonistDecidesBanners } from './who';

export interface RestartView {
  groupName: string;
  on: GameDate;
  /** People who would found a new group with him. */
  followers: number;
  nameLength: { min: number; max: number };
  groups: { id: string; name: string; leader: string | null; size: number; respect: number; expelled: boolean }[];
}

/** null: there is nothing to start again from. */
export function getRestart(world: World, data: GameData): RestartView | null {
  const downfall = world.banners?.downfall;
  if (!downfall || !canRestart({ world, data })) return null;
  return {
    groupName: downfall.groupName,
    on: downfall.on,
    followers: followersOf({ world, data }).length,
    nameLength: { ...data.balance.banners.restart.nameLength },
    groups: followedGroups(world)
      .map((g) => {
        const leader = world.members[groupLeaderId(g) ?? ''];
        return {
          id: g.id,
          name: g.name,
          leader: leader ? fullName(leader) : null,
          size: sizeOf(g),
          respect: Math.round(g.stats.respect),
          expelled: world.flags[EXPELLED_FLAG_PREFIX + g.id] !== undefined,
        };
      })
      .sort((a, b) => b.respect - a.respect || (a.id < b.id ? -1 : 1)),
  };
}

/* ------------------------------------------------------------------ the «Pezze» screen */

interface BannerSide {
  clubId: string;
  club: string;
  group: string;
}

export interface BannerTheftView {
  id: string;
  on: GameDate;
  by: BannerSide;
  from: BannerSide;
  burnedOn: GameDate | null;
  /** About a fanbase twinned with ours today. */
  twins: boolean;
  /** Our fanbase took it or lost it. */
  ours: boolean;
}

export interface BannersView {
  /** His group, or the one he frequents; null: none. */
  group: string | null;
  /** He has a level 5 role: nobody else decides. */
  canBurn: boolean;
  /** Who decides when he does not. */
  deciders: string[];
  /** Taken by his group, newest first. */
  trophies: BannerTheftView[];
  /** Every theft, newest first. */
  history: BannerTheftView[];
  /** Fanbases named in the history, by name. */
  clubs: { id: string; name: string }[];
}

export function getBanners(world: World, data: GameData): BannersView {
  const us = world.followedClubId;
  const twins = new Set(twinnedClubs(world, us));
  const nameOf = (id: string): string => (hasClub(data, id) ? clubDef(data, id).name : id);
  const view = (t: BannerTheft): BannerTheftView => ({
    id: t.id,
    on: t.on,
    by: { clubId: t.byClubId, club: nameOf(t.byClubId), group: t.byName },
    from: { clubId: t.fromClubId, club: nameOf(t.fromClubId), group: t.fromName },
    burnedOn: t.burnedOn,
    twins: twins.has(t.byClubId) || twins.has(t.fromClubId),
    ours: t.byClubId === us || t.fromClubId === us,
  });
  const group = ourGroup(world);
  const history = [...allThefts(world)].reverse().map(view);
  const clubs = new Map(history.flatMap((t) => [t.by, t.from]).map((s) => [s.clubId, s.club]));
  const canBurn = protagonistDecidesBanners(world, data);
  return {
    group: group?.name ?? null,
    canBurn,
    deciders: group && !canBurn ? npcDeciders(world, data, group).map(fullName) : [],
    trophies: trophiesOf(world, group?.id ?? null).map(view),
    history,
    clubs: [...clubs].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'it')),
  };
}
