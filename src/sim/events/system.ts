/**
 * Events system (sez. 24). Runs after career (systemOrder.ts) so events see the
 * day's attendance, tasks and results. See engine.ts for the daily flow.
 */
import type { SimSystem } from '@/core/system';
import { dropLeaderDecisions, expireDecisions, runEventPass, runScheduled } from './engine';

export const eventsSystem: SimSystem = {
  id: 'events',
  onDayStart(ctx) {
    dropLeaderDecisions(ctx.world, ctx.data);
    runScheduled(ctx);
    expireDecisions(ctx);
    runEventPass(ctx, 'morning');
  },
  onDayEnd(ctx) {
    runEventPass(ctx, 'evening');
  },
};
