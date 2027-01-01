/**
 * Stolen pezze (sez. 12, 14, 18). Last of the systems: whatever happened today had its group until now.
 *   onDayEnd     the groups of our curva whose pezza was burned today end
 *   onMonthEnd   the level 5 people of our group may burn a trophy
 */
import type { SimSystem } from '@/core/system';
import { getProtagonist } from '@/sim/members/people';
import { npcBurns } from './burn';
import { endOurGroups } from './end';

export const bannersSystem: SimSystem = {
  id: 'banners',
  onDayEnd(ctx) {
    endOurGroups(ctx);
    // In a group again, whatever the way: the choice is over.
    const state = ctx.world.banners;
    if (state?.downfall && getProtagonist(ctx.world).groupId !== null) state.downfall = null;
  },
  onMonthEnd(ctx) {
    npcBurns(ctx);
  },
};
