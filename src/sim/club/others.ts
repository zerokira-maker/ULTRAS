/** The club and the other groups of our curva: each has its own dealings, that we do not see (balance `others`). */
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { followedGroups } from '@/sim/curva/queries';
import { clamp, lot, round1 } from '@/sim/football/math';
import { clubState } from '@/sim/football/state';
import { clubRelation } from '@/sim/support/planBase';
import { clubGroup } from './who';

/** Month end. */
export function driftOthers(world: World, data: GameData): void {
  const cfg = data.balance.club.others;
  const ours = clubGroup(world)?.id;
  const { relationWithGroups } = clubState(world, world.followedClubId);
  for (const { id } of followedGroups(world)) {
    if (id === ours) continue;
    const target = cfg.mean + cfg.spread * (2 * lot(world.seed, lotKey('club', 'groupLean'), id) - 1);
    const noise = cfg.noise * (2 * lot(world.seed, world.date, lotKey('club', 'groupDrift'), id) - 1);
    const now = clubRelation(world, id);
    relationWithGroups[id] = round1(clamp(now + cfg.pull * (target - now) + noise, -100, 100));
  }
}
