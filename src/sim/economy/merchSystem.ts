/**
 * Merchandise, collections and parties of the groups day by day (sez. 21). Morning: what was ordered arrives, and
 * once a month the leaders who are not the protagonist look at the stall. Evening: the stall at the home match, the
 * party. Runs after group.equipment: flags and drums come first, with the cash as with the room.
 */
import { isMatchday } from '@/core/agenda';
import { dayOfMonth } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { homeSchedule, sectorClosed } from '@/sim/club/sector';
import { activeGroups } from '@/sim/group/queries';
import { holdParty, reviewFundraising } from './fundraisingMoves';
import { closeMerchSeason, receiveOrders, renewAppetite, restockMerch, sellAtMatch } from './merchMoves';

export const merchSystem: SimSystem = {
  id: 'economy.merch',
  onDayStart(ctx) {
    const { world, data } = ctx;
    const review = dayOfMonth(world.date) === data.balance.merch.npc.day;
    for (const group of activeGroups(world)) {
      if (group.merch.orders.length > 0) receiveOrders(ctx, group);
      if (!review) continue;
      restockMerch(ctx, group);
      reviewFundraising(ctx, group);
    }
  },
  onDayEnd(ctx) {
    const { world } = ctx;
    const match = isMatchday(world, world.date) ? homeSchedule(world).find((m) => m.date === world.date && m.result) : undefined;
    for (const group of activeGroups(world)) {
      if (match && !sectorClosed(world, match)) sellAtMatch(ctx, group, match);
      if (group.fundraising.party?.date === world.date) holdParty(ctx, group);
    }
  },
  onMonthEnd(ctx) {
    for (const group of activeGroups(ctx.world)) renewAppetite(ctx.data, group);
  },
  onSeasonEnd(ctx) {
    for (const group of activeGroups(ctx.world)) closeMerchSeason(ctx, group);
  },
};
