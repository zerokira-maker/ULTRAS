/**
 * Curva system (sez. 13). Order: football -> members -> group -> CURVA -> ideology...
 *   onMonthEnd   for every fanbase: hegemony, relations between its groups, aggregates.
 * Aggregate groups (non-followed clubs) do not evolve yet: M7 adds their dynamics.
 */
import type { SimSystem } from '@/core/system';
import { refreshFanbaseAggregate, updateHegemony } from './hegemony';
import { updateCurvaRelations } from './relations';

export const curvaSystem: SimSystem = {
  id: 'curva',
  onMonthEnd(ctx) {
    for (const clubId of Object.keys(ctx.world.fanbases)) {
      updateCurvaRelations(ctx.world, ctx.data, clubId);
      updateHegemony(ctx, clubId);
      refreshFanbaseAggregate(ctx.world, clubId);
    }
  },
};
