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

/** A group as the page of its club shows it. */
export interface ClubGroupView {
  id: string;
  name: string;
  founded: number;
  colors: [string, string];
  size: number;
  respect: number;
  reputation: number;
  ideology: Ideology;
  /** It still has its own pezza. */
  bannerHeld: boolean;
  hegemon: boolean;
  /** Has its own page (the followed curva). */
  detailed: boolean;
}

/** Groups of any curva, the one that leads first, then by respect. */
export function clubGroups(world: World, clubId: string): ClubGroupView[] {
  const fb = world.fanbases[clubId];
  return curvaGroups(world, clubId)
    .flatMap((v): ClubGroupView[] => {
      const own = v.detailed ? world.groups[v.id] : undefined;
      const g = own ?? fb?.aggregateGroups.find((a) => a.id === v.id);
      if (!g) return [];
      return [
        {
          id: v.id,
          name: v.name,
          founded: g.founded,
          colors: [g.colors[0], g.colors[1]],
          size: v.size,
          respect: Math.round(v.respect),
          reputation: Math.round(g.stats.reputation),
          ideology: { ...v.ideology },
          bannerHeld: 'bannerHeld' in g ? g.bannerHeld : g.historicBanner.state === 'held',
          hegemon: fb?.hegemonGroupId === v.id,
          detailed: v.detailed,
        },
      ];
    })
    .sort((a, b) => Number(b.hegemon) - Number(a.hegemon) || b.respect - a.respect || b.size - a.size);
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
