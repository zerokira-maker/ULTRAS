/**
 * Rivals system (sez. 14). Order: ... curva -> RIVALS -> ideology ...
 *   onMonthEnd   stored relations drift back to their base (no RNG).
 * Events (clashes, stolen banners, favours) call changeRivalry() directly.
 * M7 adds the autonomous evolution between non-followed fanbases.
 */
import type { SimSystem } from '@/core/system';
import { driftRivalries } from './relations';

export const rivalsSystem: SimSystem = {
  id: 'rivals',
  onMonthEnd(ctx) {
    driftRivalries(ctx.world, ctx.data);
  },
};
