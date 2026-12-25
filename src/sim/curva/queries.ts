/** Read helpers over fanbases: a uniform view of detailed and aggregate groups. Never mutate here. */
import type { World } from '@/core/world';
import type { Ideology } from '@/data/schemas/people';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import type { Fanbase } from './types';

export interface CurvaGroupView {
  id: string;
  /** true = world.groups entry with Member records. */
  detailed: boolean;
  name: string;
  /** Total members (detailed: records + baseMembers). */
  size: number;
  respect: number;
  ideology: Ideology;
  ideologyPosition: number;
}

export function getFanbase(world: World, clubId: string): Fanbase | null {
  return world.fanbases[clubId] ?? null;
}

/** Active (not dissolved) groups of a club's curva, detailed first, in stored order. */
export function curvaGroups(world: World, clubId: string): CurvaGroupView[] {
  const fb = world.fanbases[clubId];
  if (!fb) return [];
  const out: CurvaGroupView[] = [];
  for (const id of fb.groupIds) {
    const g = world.groups[id];
    if (!g || g.dissolvedOn) continue;
    out.push({
      id,
      detailed: true,
      name: g.name,
      size: g.memberIds.length + g.baseMembers,
      respect: g.stats.respect,
      ideology: g.ideology,
      ideologyPosition: g.ideologyPosition,
    });
  }
  for (const g of fb.aggregateGroups) {
    out.push({
      id: g.id,
      detailed: false,
      name: g.name,
      size: g.size,
      respect: g.stats.respect,
      ideology: g.ideology,
      ideologyPosition: g.ideologyPosition,
    });
  }
  return out;
}

/** Active detailed groups of the followed curva, in stored order. */
export function followedGroups(world: World): Group[] {
  return (world.fanbases[world.followedClubId]?.groupIds ?? []).flatMap((id) => {
    const g = world.groups[id];
    return g && !g.dissolvedOn ? [g] : [];
  });
}

/** Lives on its own: a group of the followed curva that is not the protagonist's (his or the one he frequents). */
export function isNpcGroup(world: World, group: Group): boolean {
  return group.clubId === world.followedClubId && !group.dissolvedOn && group.id !== protagonistGroupId(world);
}

export const sizeOf = (group: Group): number => group.memberIds.length + group.baseMembers;

/** Detailed groups of the followed curva (where the protagonist can move at level 0, decision B). */
export function followedCurvaGroupIds(world: World): string[] {
  return curvaGroups(world, world.followedClubId)
    .filter((g) => g.detailed)
    .map((g) => g.id);
}
