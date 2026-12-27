/**
 * Support system (M4b): settles the matchday after the followed club's match
 * (football:matchPlayed, matchday.ts), wears out what every group of the curva took there and does the daily upkeep of plans and flags.
 * No RNG: every draw of the matchday is a deterministic lot (see matchday.ts).
 */
import type { SimSystem } from '@/core/system';
import type { SimContext } from '@/core/system';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { curvaOutOf } from '@/sim/club/sector';
import { guestsOut } from '@/sim/politics/measures';
import { wearOut } from '@/sim/group/equipmentMoves';
import { activeGroups } from '@/sim/group/queries';
import { weatherWear } from '@/sim/weather/effects';
import { takenTo } from './brought';
import { isFollowedClub } from './planBase';
import { matchdayUpkeep, settleMatchday } from './matchday';

/** Every group of the curva was there with its material, unless the whole curva stayed at home. */
function wearEquipment(ctx: SimContext, match: Match): void {
  const { world, data } = ctx;
  if (curvaOutOf(world, match) === 'home' || (match.away === world.followedClubId && guestsOut(world, data, match))) return;
  const weather = weatherWear(world, data, match);
  for (const group of activeGroups(world)) wearOut(ctx, group, takenTo(world, data, group, match.id), weather);
}

export const supportSystem: SimSystem = {
  id: 'support',

  init(ctx) {
    ctx.bus.on('football:matchPlayed', ({ matchId }) => {
      const loc = findMatch(ctx.world, matchId);
      if (!loc || !isFollowedClub(ctx.world, loc.match)) return;
      settleMatchday(ctx, matchId);
      wearEquipment(ctx, loc.match);
    });
  },

  onDayStart(ctx) {
    matchdayUpkeep(ctx, ctx.data.balance.matchday.post.keepPlanDays);
  },
};
