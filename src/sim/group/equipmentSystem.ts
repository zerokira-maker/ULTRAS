/**
 * Once a month the leaders who are not the protagonist buy the flags, drums and megaphones their group is
 * missing. The wear of a match is in sim/support/system.ts, which knows who took what.
 */
import { dayOfMonth } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { restock } from './equipmentMoves';
import { activeGroups } from './queries';

export const equipmentSystem: SimSystem = {
  id: 'group.equipment',
  onDayStart(ctx) {
    if (dayOfMonth(ctx.world.date) !== ctx.data.balance.equipment.npc.day) return;
    for (const group of activeGroups(ctx.world)) restock(ctx, group);
  },
};
