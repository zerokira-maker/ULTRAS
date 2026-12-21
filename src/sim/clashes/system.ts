/**
 * Clashes system (sez. 18). Order: ... trips -> CLASHES -> law ...
 *   onDayStart   clears the one-day flag clash.today; unanswered clash decisions take
 *                their default choice (sim/clashes/decision.ts).
 * Clashes are opened by trips and events (openClash, sim/clashes/open.ts); this system
 * never starts one by itself.
 */
import type { SimSystem } from '@/core/system';
import { expireClashDecisions } from './decision';

export const clashesSystem: SimSystem = {
  id: 'clashes',
  onDayStart(ctx) {
    delete ctx.world.flags['clash.today'];
    expireClashDecisions(ctx);
  },
};
