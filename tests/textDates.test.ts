import { describe, expect, it } from 'vitest';
import { withDate } from '@/i18n/dates';

describe('dates inside texts', () => {
  it('writes a game date out, with the Italian article that fits', () => {
    expect(withDate('2026-09-30', 'il_day', 'it')).toBe('il 30 settembre 2026');
    expect(withDate('2026-10-08', 'il_day', 'it')).toBe("l'8 ottobre 2026");
    expect(withDate('2026-10-11', 'del_day', 'it')).toBe("dell'11 ottobre 2026");
    expect(withDate('2026-10-01', 'al_day', 'it')).toBe('al 1º ottobre 2026');
    expect(withDate('2026-09-30', 'day', 'en')).toBe('September 30, 2026');
  });

  it('only adds the article to a date the UI already formatted', () => {
    expect(withDate('8 ottobre 2026', 'il_day', 'it')).toBe("l'8 ottobre 2026");
    expect(withDate('mercoledì 23 settembre 2026', 'il_day', 'it')).toBe('il mercoledì 23 settembre 2026');
    expect(withDate('', 'il_day', 'it')).toBe('');
  });
});
