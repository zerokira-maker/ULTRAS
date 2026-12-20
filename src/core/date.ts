/**
 * Game calendar. Dates are plain 'YYYY-MM-DD' strings (serializable, sortable,
 * timezone-free). All arithmetic goes through a day number (days since 1970-01-01)
 * computed with integer civil-calendar formulas: no JS Date, no time zones.
 */

export type GameDate = string;

/** Nominal days per year for tenure/seniority arithmetic (not calendar-exact). */
export const DAYS_PER_YEAR = 365;

/** 0 = Sunday ... 6 = Saturday (same convention as JS). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function parseDate(date: GameDate): DateParts {
  if (!isValidDate(date)) throw new Error(`Invalid game date: ${date}`);
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  };
}

export function formatDate({ year, month, day }: DateParts): GameDate {
  const out = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (!isValidDate(out)) throw new Error(`Invalid date parts: ${out}`);
  return out;
}

/** Days since 1970-01-01 (H. Hinnant's days_from_civil). */
export function toDayNumber(date: GameDate): number {
  const { year, month, day } = parseDate(date);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of toDayNumber (civil_from_days). */
export function fromDayNumber(dayNumber: number): GameDate {
  const z = dayNumber + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return formatDate({ year, month, day });
}

export function addDays(date: GameDate, days: number): GameDate {
  return fromDayNumber(toDayNumber(date) + days);
}

/** b - a in days. */
export function diffDays(a: GameDate, b: GameDate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** 1970-01-01 was a Thursday (4). */
export function weekday(date: GameDate): Weekday {
  return ((((toDayNumber(date) + 4) % 7) + 7) % 7) as Weekday;
}

export function year(date: GameDate): number {
  return parseDate(date).year;
}

export function month(date: GameDate): number {
  return parseDate(date).month;
}

export function dayOfMonth(date: GameDate): number {
  return parseDate(date).day;
}

/** Negative if a < b, 0 if equal, positive if a > b. Lexicographic order is chronological. */
export function compareDates(a: GameDate, b: GameDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isBefore(a: GameDate, b: GameDate): boolean {
  return a < b;
}

export function isAfter(a: GameDate, b: GameDate): boolean {
  return a > b;
}

export function isLastDayOfMonth(date: GameDate): boolean {
  const { year: y, month: m, day } = parseDate(date);
  return day === daysInMonth(y, m);
}

export function isSameMonth(a: GameDate, b: GameDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}
