/**
 * Rivals system (sez. 14). Order: ... curva -> RIVALS -> ideology ...
 *   onDayStart   news of the changes of type of the day before, whoever caused them (news.ts), then
 *                the motion on our ties that is due: their answer, a missing ballot (diplomacy.ts); then
 *                the friends who call for help (allyCall.ts, also when a clash is over).
 *   onMonthEnd   stored relations drift back to their base, then the pairs without the followed
 *                fanbase evolve on their own (evolution.ts), then our curva may open a motion on a
 *                tie of its own (diplomacy.ts). Lots only: the engine RNG just picks text variants.
 * Events (clashes, stolen banners, favours) call changeRivalry() directly.
 */
import type { SimSystem } from '@/core/system';
import { tellIncidents } from '@/sim/banners/tell';
import { closeAllyCall, stepAllyCall } from './allyCall';
import { npcMotion, settleMotion } from './diplomacy';
import { evolveRivalries } from './evolution';
import { announceChanges } from './news';
import { driftRivalries } from './relations';

export const rivalsSystem: SimSystem = {
  id: 'rivals',
  init(ctx) {
    ctx.bus.on('clash:resolved', ({ clashId }) => closeAllyCall(ctx, clashId));
  },
  onDayStart(ctx) {
    announceChanges(ctx);
    settleMotion(ctx);
    stepAllyCall(ctx);
  },
  onMonthEnd(ctx) {
    driftRivalries(ctx.world, ctx.data);
    tellIncidents(ctx, evolveRivalries(ctx.world, ctx.data));
    npcMotion(ctx);
  },
};
