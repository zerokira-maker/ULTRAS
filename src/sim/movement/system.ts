/**
 * Movement system (M11): the national campaigns of our curva (campaign.ts). Order: right after rivals.
 *   onDayStart    late ballots, the weeks of the campaign, its end; then the truces (sim/rivals/truces.ts)
 *   onMonthEnd    somebody thinks of one, once a season
 *   onSeasonEnd   nothing goes on over the summer
 * Lots only: without a cause, a campaign or a truce nothing is written and nothing is drawn from the engine RNG.
 */
import type { SimSystem } from '@/core/system';
import { stepTruces } from '@/sim/rivals/truces';
import { dropMovement, proposeMonth, stepMovement } from './campaign';

export const movementSystem: SimSystem = {
  id: 'movement',
  onDayStart(ctx) {
    stepMovement(ctx);
    stepTruces(ctx);
  },
  onMonthEnd(ctx) {
    proposeMonth(ctx);
  },
  onSeasonEnd(ctx) {
    dropMovement(ctx);
  },
};
