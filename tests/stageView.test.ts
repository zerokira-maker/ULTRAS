import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { PRESENTATION } from '@/data/presentation';
import { liveSetupFor } from '@/sim/football/day';
import { getMatchStage } from '@/sim/football/stageView';
import { allMatches } from '@/sim/football/state';
import { realData } from './helpers';

const data = realData();

describe('what the pitch is told of a match', () => {
  it('changes nothing in the world, and says the same every time', () => {
    const world = createWorld(7, data);
    const locs = [...allMatches(world)].slice(0, 40);
    const before = JSON.stringify(world);
    const first = locs.map((l) => getMatchStage(world, data, PRESENTATION.formations, l.match.id));
    expect(JSON.stringify(world)).toBe(before);
    expect(locs.map((l) => getMatchStage(world, data, PRESENTATION.formations, l.match.id))).toEqual(first);
    expect(first.every((s) => s !== null)).toBe(true);
    expect(getMatchStage(world, data, PRESENTATION.formations, 'no-such-match')).toBeNull();
  });

  it('gives everybody a place and a number, no number twice, one goalkeeper', () => {
    const world = createWorld(7, data);
    for (const loc of [...allMatches(world)].filter((l) => l.kind === 'league').slice(0, 60)) {
      const setup = liveSetupFor(world, data, loc, true);
      const stage = getMatchStage(world, data, PRESENTATION.formations, loc.match.id)!;
      for (const side of ['home', 'away'] as const) {
        const { people, formation, attendance } = stage[side];
        const squad = setup[side].squad;
        expect(Object.keys(people).sort()).toEqual(squad.map((f) => f.id).sort());
        const numbers = Object.values(people).map((p) => p.number);
        expect(new Set(numbers).size).toBe(numbers.length);
        const slots = PRESENTATION.formations.formations[formation];
        for (const f of squad) {
          const p = people[f.id]!;
          expect(p.slot === 0).toBe(f.position === 'GK');
          expect(slots[p.slot]).toBeDefined();
        }
        expect(attendance.people).toBeGreaterThanOrEqual(0);
        expect(attendance.fill).toBeGreaterThanOrEqual(0);
        expect(attendance.fill).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a club keeps its formation, and not all clubs have the same', () => {
    const world = createWorld(7, data);
    const seen = new Map<string, string>();
    for (const loc of [...allMatches(world)].filter((l) => l.kind === 'league').slice(0, 200)) {
      const stage = getMatchStage(world, data, PRESENTATION.formations, loc.match.id)!;
      for (const [club, side] of [[loc.match.home, stage.home], [loc.match.away, stage.away]] as const) {
        expect(seen.get(club) ?? side.formation).toBe(side.formation);
        seen.set(club, side.formation);
      }
    }
    expect(new Set(seen.values()).size).toBe(3);
  });
});
