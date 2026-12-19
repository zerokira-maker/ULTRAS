/**
 * THE single place that defines which systems run and in which order.
 * Every hook (onDayStart, onMatchday, onDayEnd, onWeekEnd, onMonthEnd,
 * onSeasonEnd) iterates this list top to bottom.
 *
 * Changing the order changes the simulation (and the RNG sequence): existing
 * saves stay loadable but diverge from a run made with the old order.
 *
 * Planned order as systems arrive (sez. 7):
 *   weather -> politics -> football -> club -> members -> group -> curva -> rivals
 *   -> ideology -> trips -> clashes -> law -> economy -> media -> career -> events
 * career runs before events so that events see the day's attendance, tasks and results.
 */
import type { SimSystem } from './system';
import { monthlyReportSystem } from '@/sim/economy/monthlyReport';
import { footballSystem } from '@/sim/football/system';
import { careerSystem } from '@/sim/career/system';
import { eventsSystem } from '@/sim/events/system';

export const SYSTEM_ORDER: readonly SimSystem[] = [
  footballSystem,
  monthlyReportSystem,
  careerSystem,
  eventsSystem,
];
