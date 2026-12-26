import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { pairIds } from '@/sim/members/relations';
import { realData } from './helpers';

describe('M3 long run', () => {
  it('two seasons run clean: bounded groups, factions and relations, sane stats', () => {
    const engine = GameEngine.newGame(2024, realData());
    for (let i = 0; i < 730; i++) engine.advanceOneDay();
    const w = engine.world;
    const caps = realData().balance.group.size.maxDetailedMembers;
    for (const g of Object.values(w.groups)) {
      expect(g.memberIds.length).toBeLessThanOrEqual(caps.protagonistGroup);
      expect(g.stats.cohesion).toBeGreaterThanOrEqual(0);
      expect(g.stats.cohesion).toBeLessThanOrEqual(100);
      expect(g.baseMembers).toBeLessThan(2000);
      for (const id of g.memberIds) expect(w.members[id]?.groupId).toBe(g.id);
      if (!g.dissolvedOn) expect(g.cohesionTerms).not.toBeNull();
    }
    for (const f of Object.values(w.factions))
      for (const id of f.memberIds) expect(w.members[id]?.factionId).toBe(f.id);
    for (const key of Object.keys(w.relations)) {
      const [a, b] = pairIds(key);
      expect(w.members[a] && w.members[b]).toBeTruthy();
    }
    expect(Object.keys(w.members).length).toBeLessThan(1000);
  });
});
