import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { createLiveMatch, emit, simulateLiveMatch, type NewEvent } from '@/sim/football/liveEngine';
import type { LiveMatchState } from '@/sim/football/liveTypes';
import { allMatches, type MatchLocation } from '@/sim/football/state';
import type { RivalryType } from '@/sim/rivals/types';
import { initPanel, panelMinute, tensionFloor } from '@/sim/support/panel';
import type { PanelSetup } from '@/sim/support/types';
import { realData } from './helpers';

const data = realData();
const cfg = engineConfig(data);
const mday = data.balance.matchday;
const world = createWorld(7, data);
const loc = [...allMatches(world)].find((l) => l.kind === 'league') as MatchLocation;

const setup = (rivalry?: RivalryType, patch: Partial<PanelSetup> = {}): PanelSetup => ({
  side: 'home',
  setlist: [],
  choreographyStrength: 0,
  choreographyId: null,
  protest: null,
  flagSkill: 0,
  flags: 0,
  stewardCover: 1,
  delayed: false,
  items: [],
  pyroFactor: 1,
  ...(rivalry && { rivalry }),
  ...patch,
});
const match = (panel: PanelSetup, seed = 1) => ({ ...liveSetupFor(world, data, loc, true), seed, panel });
const played = (panel: PanelSetup, seed: number): LiveMatchState => simulateLiveMatch(cfg, match(panel, seed));

/** One quiet minute (no incidents) after these events. */
function minuteAfter(rivalry: RivalryType, tension: number, ...events: NewEvent[]): number {
  const quiet = structuredClone(mday);
  for (const i of Object.values(quiet.panel.incidents)) i.rate = 0;
  const s = createLiveMatch(cfg, match(setup(rivalry)));
  s.panel = initPanel(quiet, 1, setup(rivalry));
  s.panel.tension = tension;
  s.panel.felt = s.seq;
  for (const e of events) emit(s, e);
  panelMinute(quiet, s, () => {});
  const after = s.panel.tension;
  // What has been felt is not felt twice.
  panelMinute(quiet, s, () => {});
  expect(Math.abs(s.panel.tension - after)).toBeLessThanOrEqual(quiet.panel.tensionDecay);
  return after;
}
const goal = (side: 'home' | 'away'): NewEvent => ({ kind: 'goal', side, scorerId: null, assistId: null, penalty: false, ownGoal: false, weight: 3 });
const card = (side: 'home' | 'away', color: 'yellow' | 'red'): NewEvent => ({ kind: 'card', side, footballerId: null, color, weight: 1 });

describe('tension of a match', () => {
  it('starts from the relation between the fanbases, and is lower with the away fans kept out', () => {
    const floors = (['friendly', 'neutral', 'rival', 'hatred'] as const).map((r) => initPanel(mday, 1, setup(r)).tension);
    expect(floors).toEqual([...floors].sort((a, b) => a - b));
    expect(floors[3]).toBeGreaterThan(mday.panel.stand.heat.warm);
    expect(tensionFloor(mday, setup('hatred', { alone: true }))).toBeLessThan(floors[3] as number);
    // A match saved before this has no relation in its setup.
    expect(tensionFloor(mday, setup())).toBe(floors[1]);
  });

  it('goes back to the floor from above and from below, never past it', () => {
    const { floor } = mday.panel.rivalry.hatred;
    expect(minuteAfter('hatred', floor + 10)).toBe(floor + 10 - mday.panel.tensionDecay);
    expect(minuteAfter('hatred', floor + 0.2)).toBe(floor);
    expect(minuteAfter('hatred', floor - 10)).toBe(floor - 10 + mday.panel.tensionDecay);
  });

  it('feels goals, cards and penalties once, and more in a hostile match', () => {
    const { facts, rivalry } = mday.panel;
    const rise = (r: RivalryType, ...e: NewEvent[]) => minuteAfter(r, rivalry[r].floor, ...e) - rivalry[r].floor;
    expect(rise('hatred', goal('away'))).toBeCloseTo(facts.conceded * rivalry.hatred.facts);
    expect(rise('hatred', goal('home'))).toBeCloseTo(facts.scored * rivalry.hatred.facts);
    expect(rise('rival', card('home', 'red'), card('away', 'red'))).toBeCloseTo((facts.ownRed + facts.rivalRed) * rivalry.rival.facts);
    expect(rise('rival', { kind: 'penaltyAwarded', side: 'away', weight: 3 })).toBeCloseTo(facts.penaltyAgainst * rivalry.rival.facts);
    expect(rise('neutral', goal('away'))).toBeLessThan(rise('hatred', goal('away')));
  });

  it('a derby has more incidents than a match between friends, the same minute by minute on the pitch', () => {
    const count = (r: RivalryType) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const i = played(setup(r), seed).panel!.summary.incidents;
        n += (i.tension ?? 0) + (i.objects ?? 0) + (i.rivalChant ?? 0);
      }
      return n;
    };
    expect(count('hatred')).toBeGreaterThan(count('neutral') * 1.1);
    expect(count('neutral')).toBeGreaterThan(count('friendly'));
    expect(played(setup('hatred'), 5)).toEqual(played(setup('hatred'), 5));
  });
});
