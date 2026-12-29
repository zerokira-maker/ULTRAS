/**
 * Respect that does not stay stuck at an end (M9c): a group that fell very low climbs back slowly to
 * `drift.respectFloor.below`. Numbers always come from the balance files.
 */
import { describe, expect, it } from 'vitest';
import type { World } from '@/core/world';
import { round1 } from '@/sim/football/math';
import { activeGroups, protagonistGroupId } from '@/sim/group/queries';
import { liftFallen } from '@/sim/group/standing';
import { groupSystem } from '@/sim/group/system';
import type { Group } from '@/sim/group/types';
import { dataWith, realData, testContext } from './helpers';

const real = realData();
const floor = real.balance.group.drift.respectFloor;
const ownGroup = (world: World): Group => world.groups[protagonistGroupId(world)!]!;

function setup(seed = 5) {
  const ctx = testContext(real, seed);
  return { ctx, world: ctx.world, g: ownGroup(ctx.world) };
}

describe('a group that fell very low', () => {
  it('climbs back in proportion to what it lost, and only under the floor', () => {
    const { world, g } = setup();
    g.stats.respect = 0;
    liftFallen(world, real, g);
    expect(g.stats.respect).toBe(round1(floor.below * floor.rate));
    for (const value of [floor.below, floor.below + 5, 100]) {
      g.stats.respect = value;
      liftFallen(world, real, g);
      expect(g.stats.respect).toBe(value);
    }
  });

  it('reaches the floor and never passes it, even with a slow rate', () => {
    const slow = dataWith((d) => {
      d.balance.group.drift.respectFloor.rate = 0.01;
    });
    for (const data of [real, slow]) {
      const { world, g } = setup();
      g.stats.respect = 0;
      for (let i = 0; i < 1000; i++) {
        liftFallen(world, data, g);
        expect(g.stats.respect).toBeLessThanOrEqual(floor.below);
      }
      expect(g.stats.respect).toBe(floor.below);
    }
  });

  it('needs years, not weeks: after a season it is still under three quarters of the floor', () => {
    const { world, g } = setup();
    g.stats.respect = 0;
    for (let i = 0; i < 12; i++) liftFallen(world, real, g);
    expect(g.stats.respect).toBeGreaterThan(floor.below / 4);
    expect(g.stats.respect).toBeLessThan((floor.below * 3) / 4);
  });

  it('happens at the end of the month, and leaves the groups that live on their own to their phases', () => {
    const { ctx, world, g } = setup();
    const others = activeGroups(world).filter((x) => x.id !== g.id && x.clubId === world.followedClubId);
    expect(others.length).toBeGreaterThan(0);
    for (const x of [g, ...others]) x.stats.respect = 5;
    groupSystem.onMonthEnd!(ctx);
    expect(g.stats.respect).toBe(round1(5 + (floor.below - 5) * floor.rate));
    for (const x of others) expect(x.stats.respect, x.name).toBe(5);
  });
});
