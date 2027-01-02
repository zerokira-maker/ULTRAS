/**
 * «Imprese» (M12): the long stories he lives in his free evenings. The very last of the systems.
 *   onDayStart   a story comes (arrival.ts), or the one under way takes its step (run.ts)
 *   onDayEnd     the day of the finale is over
 * Lots and message ids of its own: a game where he never answers is the same as one without stories, but for what refusing costs.
 */
import type { SimSystem } from '@/core/system';
import { stepArrival } from './arrival';
import { closeDay, stepRun } from './run';

export const venturesSystem: SimSystem = {
  id: 'ventures',
  onDayStart(ctx) {
    const state = (ctx.world.ventures ??= { since: ctx.world.date, active: null, done: [] });
    if (state.active) stepRun(ctx, state.active);
    else stepArrival(ctx);
  },
  onDayEnd(ctx) {
    const run = ctx.world.ventures?.active;
    if (run) closeDay(ctx, run);
  },
};
