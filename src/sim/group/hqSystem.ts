/**
 * The places of the groups day by day (sez. 12): once a month the leaders look at theirs, at month end
 * who did not pay is warned or thrown out. Runs after the finances of the month (monthlyReport.ts).
 */
import { dayOfMonth } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { checkRent, reviewHq } from './hqMoves';
import { activeGroups } from './queries';

export const hqSystem: SimSystem = {
  id: 'group.hq',
  onDayStart(ctx) {
    if (dayOfMonth(ctx.world.date) !== ctx.data.balance.hq.npc.day) return;
    for (const group of activeGroups(ctx.world)) reviewHq(ctx, group);
  },
  onMonthEnd(ctx) {
    for (const group of activeGroups(ctx.world)) checkRent(ctx, group);
  },
};
