/**
 * Day scheduler: decides which hooks run for a day and runs them over the
 * systems in SYSTEM_ORDER. Timing contract documented on SimSystem (system.ts).
 */
import { addDays, isLastDayOfMonth, weekday } from './date';
import { agendaOn, isMatchday, prunePastAgenda } from './agenda';
import { dateOpenChoices } from './pending';
import type { SimContext, SimSystem, SystemHook } from './system';
import { isSeasonEnd, seasonOf } from './world';

export interface DayEndReport {
  /** The day that was closed. */
  date: string;
  matchday: boolean;
  weekEnded: boolean;
  monthEnded: boolean;
  seasonEnded: boolean;
}

function runHook(systems: readonly SimSystem[], hook: SystemHook, ctx: SimContext): void {
  for (const system of systems) system[hook]?.(ctx);
}

export function initSystems(systems: readonly SimSystem[], ctx: SimContext): void {
  for (const system of systems) system.init?.(ctx);
}

/** Arrival on world.date: agenda housekeeping, agenda interrupts, onDayStart. */
export function startDay(systems: readonly SimSystem[], ctx: SimContext): void {
  const { world } = ctx;
  prunePastAgenda(world, world.date);
  ctx.bus.emit('day:start', { date: world.date });
  runHook(systems, 'onDayStart', ctx);
  // After onDayStart so systems may add today's entries (e.g. a newly scheduled match).
  for (const entry of agendaOn(world, world.date)) {
    if (entry.kind === 'match') ctx.interrupt('matchday', entry.id);
    else if (entry.kind === 'deadline') ctx.interrupt('deadline', entry.id);
  }
}

/** Closes world.date: matchday, day, week, month and season end hooks. */
export function endDay(systems: readonly SimSystem[], ctx: SimContext): DayEndReport {
  const { world, data } = ctx;
  const { weekEndsOn, seasonStart } = data.balance.time;
  const date = world.date;
  const report: DayEndReport = {
    date,
    matchday: isMatchday(world, date),
    weekEnded: weekday(date) === weekEndsOn,
    monthEnded: isLastDayOfMonth(date),
    seasonEnded: isSeasonEnd(date, seasonStart),
  };
  if (report.matchday) runHook(systems, 'onMatchday', ctx);
  runHook(systems, 'onDayEnd', ctx);
  ctx.bus.emit('day:end', { date });
  if (report.weekEnded) runHook(systems, 'onWeekEnd', ctx);
  if (report.monthEnded) {
    runHook(systems, 'onMonthEnd', ctx);
    ctx.bus.emit('month:end', { date });
  }
  if (report.seasonEnded) {
    runHook(systems, 'onSeasonEnd', ctx);
    ctx.bus.emit('season:end', { season: world.season });
  }
  return report;
}

/** Closes the current day, moves to the next one and starts it. */
export function advanceDay(systems: readonly SimSystem[], ctx: SimContext): DayEndReport {
  const report = endDay(systems, ctx);
  const { world, data } = ctx;
  world.date = addDays(world.date, 1);
  world.season = seasonOf(world.date, data.balance.time.seasonStart);
  dateOpenChoices(world, report.date);
  startDay(systems, ctx);
  return report;
}
