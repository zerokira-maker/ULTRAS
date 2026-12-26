import { monthlyReportSystem } from '@/sim/economy/monthlyReport';
import { hqSystem } from '@/sim/group/hqSystem';
import type { TestContext } from './helpers';

/** The finances of a month and what follows for the places, in the order of the game. */
export function runMonthEnd(ctx: TestContext, date: string): void {
  ctx.setDate(date);
  monthlyReportSystem.onMonthEnd!(ctx);
  hqSystem.onMonthEnd!(ctx);
}
