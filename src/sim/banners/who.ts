/** Who decides whether a trophy of our group burns (level 5 only). Pure reads. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { roleDef } from '@/sim/career/roles';
import { clamp } from '@/sim/football/math';
import { activeGroup, groupMembers, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import type { Member } from '@/sim/members/types';

const TOP_LEVEL = 5;

const atTheTop = (data: GameData, m: Member): boolean => m.roles.some((r) => roleDef(data, r).level >= TOP_LEVEL);

/** The protagonist's group, or the one he frequents. */
export const ourGroup = (world: World): Group | null => activeGroup(world, protagonistGroupId(world));

export function protagonistDecidesBanners(world: World, data: GameData): boolean {
  const p = world.members[world.protagonistId];
  return !!p && !!activeGroup(world, p.groupId) && atTheTop(data, p);
}

/** The level 5 members of the group, the protagonist left out. */
export const npcDeciders = (world: World, data: GameData, group: Group): Member[] =>
  groupMembers(world, group).filter((m) => m.id !== world.protagonistId && atTheTop(data, m));

/** Monthly chance that they burn one (formula: bannersBalance.ts). */
export function npcBurnChance(data: GameData, deciders: readonly Member[]): number {
  if (deciders.length === 0) return 0;
  const cfg = data.balance.banners.npcBurn;
  const hot = deciders.reduce((sum, { attributes: a }) => sum + (a.aggression + a.temperament - a.composure - a.discipline) / 40, 0);
  return clamp(cfg.base + (cfg.character * hot) / deciders.length, cfg.min, cfg.max);
}
