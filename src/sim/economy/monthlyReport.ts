/**
 * Example system (M0): at the end of each month it sends the treasury report to
 * the inbox as an important message, which interrupts Continue.
 *
 * Template for every system: a stateless object, hooks that read/write ctx.world,
 * text only through i18n keys + params, registration in src/core/systemOrder.ts.
 * M3: the treasury is Group.treasury of the protagonist's (affiliated) group.
 * M8 replaces this with the full monthly balance (income/expense breakdown).
 */
import { pushMessage } from '@/core/inbox';
import { month, year } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { protagonistGroupId, protagonistTreasury } from '@/sim/group/queries';
import { applyGroupFinance } from './groupFinance';

export const monthlyReportSystem: SimSystem = {
  id: 'economy.monthlyReport',
  onMonthEnd(ctx) {
    const { world, data } = ctx;
    const breakdowns = applyGroupFinance(world, data, month(world.date));
    const gid = protagonistGroupId(world);
    const b = gid ? breakdowns[gid] : undefined;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.monthlyReport.title',
      bodyKey: 'inbox.monthlyReport.body',
      params: {
        month: month(world.date),
        year: year(world.date),
        treasury: protagonistTreasury(world),
        income: b ? b.dues + b.bar + b.cards : 0,
        expenses: b ? b.rent + b.material : 0,
      },
      important: true,
    });
  },
};
