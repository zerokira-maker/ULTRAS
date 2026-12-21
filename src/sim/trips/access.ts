import type { SimContext } from '@/core/system';
import { protagonistLevel } from '@/sim/support/plan';

/** Who may change the trip plan: career level >= balance trips.plan.minLevel (sez. 9.1). */
export function canEditTrips(ctx: Pick<SimContext, 'world' | 'data'>): boolean {
  return protagonistLevel(ctx) >= ctx.data.balance.trips.plan.minLevel;
}
