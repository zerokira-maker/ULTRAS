/**
 * The accounts of the groups day by day (sez. 10, 21). Morning: who has left is forgotten, a check gives its answer, the
 * rates come in, a dishonest treasurer takes his share, the leaders who are not the protagonist have the accounts
 * checked. Month end: the voices fade, or grow over a mess, a secret can come out. Runs after economy.merch: every other expense comes first.
 */
import { dayOfMonth } from '@/core/date';
import type { SimContext, SimSystem } from '@/core/system';
import { activeGroups } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { checkBlock, npcChecker, protagonistChecks, theftToday, treasurerOf, voicesDrift } from './accounts';
import { collectRates, dropStaleQuestions, finishCheck, forgetLeavers, moveVoices, reviewCovered, settleWaiting, startCheck, steal } from './accountsMoves';

const RATES_DAY = 1;

/** A sensible leader has them checked once there is enough talk. */
export function reviewAccounts(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  if (group.accounts.voices < data.balance.accounts.check.npcAt || protagonistChecks(world, data, group)) return;
  const byId = npcChecker(world, data, group);
  if (byId && !checkBlock(world, data, group)) startCheck(ctx, group, byId);
}

export const accountsSystem: SimSystem = {
  id: 'economy.accounts',
  onDayStart(ctx) {
    const { world, data } = ctx;
    const day = dayOfMonth(world.date);
    for (const group of activeGroups(world)) {
      forgetLeavers(ctx, group);
      settleWaiting(ctx, group);
      finishCheck(ctx, group);
      if (day === RATES_DAY) collectRates(ctx, group);
      const amount = theftToday(world, data, group);
      const thief = treasurerOf(world, group);
      if (amount > 0 && thief) steal(ctx, group, thief, amount);
      if (day === data.balance.accounts.check.npcDay) reviewAccounts(ctx, group);
    }
    dropStaleQuestions(ctx);
  },
  onMonthEnd(ctx) {
    for (const group of activeGroups(ctx.world)) {
      moveVoices(group, voicesDrift(ctx.world, ctx.data, group));
      reviewCovered(ctx, group);
    }
  },
};
