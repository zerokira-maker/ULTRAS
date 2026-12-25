/** Small changes to the numbers of a group, clamped and rounded like everywhere else. */
import type { World } from '@/core/world';
import { clamp, round1 } from '@/sim/football/math';
import { groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';

type Stat = 'respect' | 'reputation' | 'publicImage' | 'cohesion' | 'heat';

export function shift(group: Group, delta: Partial<Record<Stat, number>>): void {
  for (const [key, value] of Object.entries(delta) as [Stat, number][])
    group.stats[key] = round1(clamp(group.stats[key] + value, 0, 100));
}

export function shiftMorale(world: World, group: Group, delta: number): void {
  if (delta === 0) return;
  for (const m of groupMembers(world, group)) m.status.morale = clamp(m.status.morale + delta, 0, 100);
}
