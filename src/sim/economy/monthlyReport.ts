/**
 * Example system (M0): at the end of each month it sends the treasury report to
 * the inbox as an important message, which interrupts Continue.
 *
 * Template for every system: a stateless object, hooks that read/write ctx.world,
 * text only through i18n keys + params, registration in src/core/systemOrder.ts.
 * M8 replaces this with the full monthly balance (income/expense breakdown).
 */
import { pushMessage } from '@/core/inbox';
import { month, year } from '@/core/date';
import type { SimSystem } from '@/core/system';

export const monthlyReportSystem: SimSystem = {
  id: 'economy.monthlyReport',
  onMonthEnd(ctx) {
    const { world } = ctx;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.monthlyReport.title',
      bodyKey: 'inbox.monthlyReport.body',
      params: { month: month(world.date), year: year(world.date), treasury: world.treasury },
      important: true,
    });
  },
};
