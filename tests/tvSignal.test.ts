import { describe, expect, it } from 'vitest';
import { PRESENTATION } from '@/data/presentation';
import { lossMinutes } from '@/ui/screens/match/tvSignal';

const cfg = PRESENTATION.interface.tv;

describe('television: the signal goes', () => {
  it('at least once in every match, more often the lower Technology is', () => {
    const count = (technology: number) => lossMinutes(cfg, 'm1', technology).length;
    expect(count(20)).toBe(1);
    expect(count(1)).toBe(5);
    for (let v = 1; v < 20; v++) expect(count(v)).toBeGreaterThanOrEqual(count(v + 1));
  });

  it('in the match, one after the other, at the same minutes every time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++)
      for (const technology of [1, 10, 20]) {
        const minutes = lossMinutes(cfg, `m${i}`, technology);
        expect(lossMinutes(cfg, `m${i}`, technology)).toEqual(minutes);
        minutes.forEach((m, k) => {
          expect(m).toBeGreaterThanOrEqual(cfg.between[0]);
          expect(m).toBeLessThanOrEqual(cfg.between[1]);
          if (k > 0) expect(m).toBeGreaterThan(minutes[k - 1]!);
        });
        seen.add(minutes.join());
      }
    expect(seen.size).toBeGreaterThan(100);
  });
});
