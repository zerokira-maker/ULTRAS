import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareDates,
  daysInMonth,
  diffDays,
  fromDayNumber,
  isLastDayOfMonth,
  isValidDate,
  month,
  parseDate,
  toDayNumber,
  weekday,
} from '@/core/date';
import { isSeasonEnd, seasonOf } from '@/core/world';

describe('game dates', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-07-01', 365)).toBe('2027-07-01');
  });

  it('computes weekdays (0 = Sunday)', () => {
    expect(weekday('1970-01-01')).toBe(4);
    expect(weekday('2026-07-01')).toBe(3);
    expect(weekday('2026-07-05')).toBe(0);
    expect(weekday('2000-02-29')).toBe(2);
  });

  it('round-trips day numbers over a long range', () => {
    let d = '1999-12-25';
    for (let i = 0; i < 20000; i += 7) {
      expect(fromDayNumber(toDayNumber(d))).toBe(d);
      d = addDays(d, 7);
    }
    expect(toDayNumber('1970-01-01')).toBe(0);
  });

  it('compares, diffs and reads parts', () => {
    expect(compareDates('2026-07-01', '2026-07-02')).toBeLessThan(0);
    expect(compareDates('2026-07-02', '2026-07-02')).toBe(0);
    expect(diffDays('2026-07-01', '2027-07-01')).toBe(365);
    expect(month('2026-11-03')).toBe(11);
    expect(parseDate('2026-11-03')).toEqual({ year: 2026, month: 11, day: 3 });
  });

  it('validates and detects month ends', () => {
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-7-1')).toBe(false);
    expect(() => parseDate('nope')).toThrow();
    expect(isLastDayOfMonth('2026-04-30')).toBe(true);
    expect(isLastDayOfMonth('2026-05-30')).toBe(false);
    expect(daysInMonth(2100, 2)).toBe(28);
  });

  it('maps dates to seasons', () => {
    const start = { month: 7, day: 1 };
    expect(seasonOf('2026-07-01', start)).toBe(2026);
    expect(seasonOf('2027-06-30', start)).toBe(2026);
    expect(seasonOf('2027-07-01', start)).toBe(2027);
    expect(isSeasonEnd('2027-06-30', start)).toBe(true);
    expect(isSeasonEnd('2027-07-01', start)).toBe(false);
  });
});
