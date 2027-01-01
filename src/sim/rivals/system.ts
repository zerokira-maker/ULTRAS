/**
 * Rivals system (sez. 14). Order: ... curva -> RIVALS -> ideology ...
 *   onDayStart   news of the changes of type of the day before, whoever caused them (news.ts), then
 *                the motion on our ties that is due: their answer, a missing ballot (diplomacy.ts).
 *   onMonthEnd   stored relations drift back to their base, then the pairs without the followed
 *                fanbase evolve on their own (evolution.ts), then our curva may open a motion on a
 *                tie of its own (diplomacy.ts). Lots only: the engine RNG just picks text variants.
 * Events (clashes, stolen banners, favours) call changeRivalry() directly.
 */
import type { SimSystem } from '@/core/system';
import { tellIncidents } from '@/sim/banners/tell';
import { npcMotion, settleMotion } from './diplomacy';
import { evolveRivalries } from './evolution';
import { announceChanges } from './news';
import { driftRivalries } from './relations';

export const rivalsSystem: SimSystem = {
  id: 'rivals',
  onDayStart(ctx) {
    announceChanges(ctx);
    settleMotion(ctx);
  },
  onMonthEnd(ctx) {
    driftRivalries(ctx.world, ctx.data);
    tellIncidents(ctx, evolveRivalries(ctx.world, ctx.data));
    npcMotion(ctx);
  },
};
