/**
 * Contest for the centre of the curva (balance curva.contest): a challenger close to the hegemon
 * wears it down every month, unless the two are allies. Followed curva only, no RNG.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { followedGroups, sizeOf } from './queries';
import { getCurvaRelation } from './relations';

/** Strongest group after the hegemon (ties: size, then stored order). */
export function challengerOf(world: World, hegemon: Group): Group | null {
  return followedGroups(world)
    .filter((g) => g.id !== hegemon.id)
    .reduce<Group | null>((best, g) => {
      const d = best ? g.stats.respect - best.stats.respect || sizeOf(g) - sizeOf(best) : 1;
      return d > 0 ? g : best;
    }, null);
}

export function contestHegemony(world: World, data: GameData): void {
  const cfg = data.balance.curva.contest;
  const hegemon = world.groups[world.fanbases[world.followedClubId]?.hegemonGroupId ?? ''];
  if (!hegemon || hegemon.dissolvedOn) return;
  const challenger = challengerOf(world, hegemon);
  if (!challenger) return;
  const gap = hegemon.stats.respect - challenger.stats.respect;
  if (gap >= cfg.range) return;
  if (getCurvaRelation(world, world.followedClubId, hegemon.id, challenger.id)?.type === 'alliance') return;
  const k = clamp(1 - gap / cfg.range, 0, 1);
  hegemon.stats.respect = round1(clamp(hegemon.stats.respect - cfg.hegemonLoss * k, 0, 100));
  challenger.stats.respect = round1(clamp(challenger.stats.respect + cfg.challengerGain * k, 0, 100));
}
