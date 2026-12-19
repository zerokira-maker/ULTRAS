import { describe, expect, it } from 'vitest';
import { DataValidationError, loadGameData } from '@/data/loader';
import { getGameData, rawGameData } from '@/data';

describe('game data validation', () => {
  it('all data files validate at startup', () => {
    expect(() => loadGameData(rawGameData)).not.toThrow();
    expect(getGameData().balance.time.startDate).toBe('2026-07-01');
  });

  it('leagues: three tiers, 20/20/60 teams, third tier in three pools of 20', () => {
    const { leagues, cup } = getGameData().world.leagues;
    expect(leagues.map((l) => [l.name, l.tier, l.teamCount])).toEqual([
      ['Serie AH', 1, 20],
      ['Serie BH', 2, 20],
      ['Serie CH', 3, 60],
    ]);
    expect(leagues[2]?.pools.map((p) => p.teamCount)).toEqual([20, 20, 20]);
    expect(cup.name.length).toBeGreaterThan(0);
  });

  it('reports every invalid file with its name', () => {
    const bad = structuredClone(rawGameData) as unknown as {
      balance: { time: { startDate: string; continue: { maxDays: number } } };
      world: { leagues: { leagues: { teamCount: number }[] } };
    };
    bad.balance.time.startDate = '2026-08-15';
    bad.balance.time.continue.maxDays = 0;
    (bad.world.leagues.leagues[2] as { teamCount: number }).teamCount = 59;
    try {
      loadGameData(bad as unknown as typeof rawGameData);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(DataValidationError);
      const issues = (err as DataValidationError).issues.join('\n');
      expect(issues).toMatch(/balance\/time\.json: startDate/);
      expect(issues).toMatch(/balance\/time\.json: continue\.maxDays/);
      expect(issues).toMatch(/world\/leagues\.json: leagues\.2\.pools/);
    }
  });

  it('rejects missing interrupt defaults', () => {
    const bad = structuredClone(rawGameData) as unknown as {
      balance: { time: { continue: { defaultInterrupts: Record<string, boolean> } } };
    };
    delete bad.balance.time.continue.defaultInterrupts.matchday;
    expect(() => loadGameData(bad as unknown as typeof rawGameData)).toThrow(DataValidationError);
  });
});
