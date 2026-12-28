/** What the goals of the season are worth for the leader at the June assembly (sim/group/assembly.ts). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';

/** Points of approval: only the protagonist's group has goals, whoever leads it. */
export function goalsApproval(world: World, data: GameData, groupId: string): number {
  const { reached, failed } = data.balance.goals.group.approval;
  return world.goals.groupHistory
    .filter((h) => h.groupId === groupId && h.season === world.season)
    .reduce((sum, h) => sum + (h.outcome === 'reached' ? reached : h.outcome === 'failed' ? failed : 0), 0);
}
