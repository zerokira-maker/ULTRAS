/**
 * Names for the search bar: teams, groups, footballers, people of our curva. Names and where they
 * belong, nothing else: no attribute and no figure leaves the simulation from here.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { curvaGroups, followedGroups } from '@/sim/curva/queries';
import { clubDef } from '@/sim/football/defs';
import { fullName } from '@/sim/members/people';

export interface SearchIndexView {
  clubs: { id: string; name: string; city: string }[];
  /** `ours`: of our curva. */
  groups: { id: string; name: string; clubId: string; ours: boolean }[];
  footballers: { id: string; name: string; clubId: string }[];
  /** People of our curva today, the protagonist left out. */
  members: { id: string; name: string; groupId: string; group: string }[];
}

export function getSearchIndex(world: World, data: GameData): SearchIndexView {
  const us = world.followedClubId;
  const ids = Object.keys(world.clubs);
  return {
    clubs: ids.map((id) => ({ id, name: clubDef(data, id).name, city: clubDef(data, id).city })),
    groups: ids.flatMap((clubId) => curvaGroups(world, clubId).map((g) => ({ id: g.id, name: g.name, clubId, ours: clubId === us }))),
    footballers: Object.values(world.footballers).map((f) => ({ id: f.id, name: `${f.firstName} ${f.lastName}`, clubId: f.clubId })),
    members: followedGroups(world).flatMap((g) =>
      g.memberIds.flatMap((id) => {
        const m = world.members[id];
        return m && id !== world.protagonistId ? [{ id, name: fullName(m), groupId: g.id, group: g.name }] : [];
      }),
    ),
  };
}
