/**
 * Support system (M4b): settles the matchday after the followed club's match
 * (football:matchPlayed, matchday.ts) and does the daily upkeep of plans and flags.
 * No RNG: every draw of the matchday is a deterministic lot (see matchday.ts).
 */
import type { SimSystem } from '@/core/system';
import { isFollowedClub } from './planBase';
import { findMatch } from '@/sim/football/state';
import { matchdayUpkeep, settleMatchday } from './matchday';

export const supportSystem: SimSystem = {
  id: 'support',

  init(ctx) {
    ctx.bus.on('football:matchPlayed', ({ matchId }) => {
      const loc = findMatch(ctx.world, matchId);
      if (loc && isFollowedClub(ctx.world, loc.match)) settleMatchday(ctx, matchId);
    });
  },

  onDayStart(ctx) {
    matchdayUpkeep(ctx, ctx.data.balance.matchday.post.keepPlanDays);
  },
};
