/** View models of the stolen pezze and of the new start after the end of a group. Read only. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { EXPELLED_FLAG_PREFIX } from '@/sim/career/promotion';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { groupLeaderId } from '@/sim/group/queries';
import { fullName } from '@/sim/members/people';
import { canRestart } from './end';
import { followersOf } from './restart';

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
