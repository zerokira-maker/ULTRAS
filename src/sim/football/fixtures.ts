/**
 * Fixture lists and calendar planning (balance/football.json -> calendar).
 *
 * - roundRobin(): circle method, first leg; the return leg repeats the same
 *   order with home/away swapped (Italian style).
 * - planLeagueDates(): weekend rounds inside the tier window minus breaks;
 *   extra weekends are dropped evenly, missing rounds become midweek rounds
 *   spread evenly (avoiding cup dates).
 */
import { addDays, daysInMonth, formatDate, toDayNumber, weekday, type GameDate } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { GameData } from '@/data/loader';
import type { MonthDay } from '@/data/schemas/footballBalance';

export type Pairing = [home: string, away: string];

/** Double round robin: returns 2 * (n - 1) rounds (n even; odd n gets a bye each round). */
export function doubleRoundRobin(teams: readonly string[]): Pairing[][] {
  const list: (string | null)[] = [...teams];
  if (list.length % 2 === 1) list.push(null);
  const n = list.length;
  const first: Pairing[][] = [];
  const arr = list.slice();
  for (let r = 0; r < n - 1; r++) {
    const round: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i] ?? null;
      const b = arr[n - 1 - i] ?? null;
      if (a === null || b === null) continue;
      // Alternate venues: the fixed team flips every round, the others by slot parity.
      const aHome = i === 0 ? r % 2 === 0 : i % 2 === 1;
      round.push(aHome ? [a, b] : [b, a]);
    }
    first.push(round);
    // Rotate all but the first element clockwise.
    const last = arr.pop() as string | null;
    arr.splice(1, 0, last);
  }
  const second = first.map((round) => round.map(([h, a]) => [a, h] as Pairing));
  return [...first, ...second];
}

/** Calendar date of a month/day inside a season (months >= seasonStart.month belong to the start year). */
export function seasonDate(data: GameData, season: number, md: MonthDay): GameDate {
  const year = md.month >= data.balance.time.seasonStart.month ? season : season + 1;
  return formatDate({ year, month: md.month, day: Math.min(md.day, daysInMonth(year, md.month)) });
}

export function onOrAfterWeekday(date: GameDate, wd: number): GameDate {
  return addDays(date, (wd - weekday(date) + 7) % 7);
}

export function onOrBeforeWeekday(date: GameDate, wd: number): GameDate {
  return addDays(date, -((weekday(date) - wd + 7) % 7));
}

/** Picks k items spread evenly over the list (k <= length). */
export function spreadEvenly<T>(items: readonly T[], k: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < k; i++) out.push(items[Math.floor(((i + 0.5) * items.length) / k)] as T);
  return out;
}

function inBreak(data: GameData, season: number, tier: number, date: GameDate): boolean {
  const day = toDayNumber(date);
  return data.balance.football.calendar.breaks.some(
    (b) =>
      b.tiers.includes(tier) &&
      day >= toDayNumber(seasonDate(data, season, b.from)) &&
      day <= toDayNumber(seasonDate(data, season, b.to)),
  );
}

function datesOnWeekday(from: GameDate, to: GameDate, wd: number): GameDate[] {
  const out: GameDate[] = [];
  for (let d = onOrAfterWeekday(from, wd); d <= to; d = addDays(d, 7)) out.push(d);
  return out;
}

/** Window [first, last] for league rounds of a tier. */
export function leagueWindow(
  data: GameData,
  season: number,
  tier: number,
): { start: GameDate; end: GameDate } {
  const w = data.balance.football.calendar.leagueWindows.find((x) => x.tiers.includes(tier));
  if (!w) throw new Error(`No league window for tier ${tier}`);
  return { start: seasonDate(data, season, w.start), end: seasonDate(data, season, w.end) };
}

/** One date per round, sorted. `reserved` dates (cup rounds) never host a midweek round. */
export function planLeagueDates(
  data: GameData,
  season: number,
  tier: number,
  rounds: number,
  reserved: ReadonlySet<GameDate>,
): GameDate[] {
  const cal = data.balance.football.calendar;
  const { start, end } = leagueWindow(data, season, tier);
  const free = (d: GameDate) => !inBreak(data, season, tier, d) && !reserved.has(d);
  let weekends = datesOnWeekday(start, end, cal.weekendDay).filter(free);
  if (weekends.length >= rounds) {
    const extra = weekends.length - rounds;
    const drop = new Set(spreadEvenly(weekends, extra));
    weekends = weekends.filter((d) => !drop.has(d));
    return weekends;
  }
  const need = rounds - weekends.length;
  const midweeks = datesOnWeekday(start, end, cal.midweekDay).filter(free);
  if (midweeks.length < need) {
    throw new Error(
      `Calendar: tier ${tier} needs ${rounds} rounds, window has ${weekends.length + midweeks.length}`,
    );
  }
  return [...weekends, ...spreadEvenly(midweeks, need)].sort();
}

/** Weighted kickoff time for a match on `date` (weekend or midweek table). */
export function pickKickoff(data: GameData, rng: Rng, date: GameDate): string {
  const k = data.balance.football.calendar.kickoffs;
  const table = weekday(date) === data.balance.football.calendar.midweekDay ? k.midweek : k.weekend;
  return rng.weighted(table, (t) => t.weight).time;
}

export function isEveningKickoff(data: GameData, kickoff: string): boolean {
  return kickoff >= data.balance.football.calendar.kickoffs.eveningFrom;
}
