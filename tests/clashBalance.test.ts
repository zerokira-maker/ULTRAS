/**
 * Statistical balance of the clash engine (pillar 2: no choice is always right).
 * Equal headcounts, every detailed group of the followed curva against every other fanbase,
 * police off. Score share = (wins + draws / 2) / fights, wins = win + decisiveWin.
 * Targets (balance/clashes.json): neutral ~50%, home ~58-62%, away ~38-42%, and a 1.3 power
 * ratio still loses at least 10% of the time. Checked on fresh worlds and after two seasons
 * (the followed curva evolves, the opponents' profile must keep pace).
 */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { sidePowers } from '@/sim/clashes/power';
import { drawOutcome } from '@/sim/clashes/resolve';
import type { ClashContext, ClashGround } from '@/sim/clashes/types';
import { dataWith } from './helpers';

const data = dataWith((d) => {
  for (const p of Object.values(d.balance.clashes.places)) p.police = 0;
  d.balance.clashes.police.escort = 0;
  d.balance.clashes.police.heatWeight = 0;
});

const HEADCOUNT = 40;
const DRAWS = 8;

function contextFor(groupId: string, opponentClubId: string, ground: ClashGround): ClashContext {
  return {
    place: 'station',
    ground,
    opponentClubId,
    groupId,
    matchId: null,
    ownNumbers: HEADCOUNT,
    opponentNumbers: HEADCOUNT,
    escort: false,
    ambushed: false,
    canAmbush: false,
    pezzaPresent: false,
    protagonistPresent: false,
    items: {},
  };
}

/** Score share per ground at equal headcount. */
function scoreShares(world: World, d: GameData): Record<ClashGround, number> {
  const rng = Rng.fromSeed(7);
  const groups = (world.fanbases[world.followedClubId]?.groupIds ?? []).filter((id) => !world.groups[id]?.dissolvedOn);
  const opponents = Object.keys(world.fanbases)
    .filter((id) => id !== world.followedClubId && (world.fanbases[id]?.aggregate.numbers ?? 0) > 0)
    .sort();
  const out = { home: 0, away: 0, neutral: 0 };
  for (const ground of ['neutral', 'home', 'away'] as const) {
    let points = 0;
    let n = 0;
    for (const g of groups)
      for (const opp of opponents) {
        const c = contextFor(g, opp, ground);
        const p = sidePowers(world, d, c, 'confront');
        for (let i = 0; i < DRAWS; i++) {
          const o = drawOutcome(world, d, c, 'confront', p.own, p.opponent, rng);
          points += o === 'win' || o === 'decisiveWin' ? 1 : o === 'draw' ? 0.5 : 0;
          n += 1;
        }
      }
    out[ground] = points / n;
  }
  return out;
}

function expectBalanced(s: Record<ClashGround, number>, tol: number): void {
  expect(s.neutral).toBeGreaterThan(0.5 - tol);
  expect(s.neutral).toBeLessThan(0.5 + tol);
  expect(s.home).toBeGreaterThan(0.6 - tol);
  expect(s.home).toBeLessThan(0.6 + tol);
  expect(s.away).toBeGreaterThan(0.4 - tol);
  expect(s.away).toBeLessThan(0.4 + tol);
  expect(s.home - s.neutral).toBeGreaterThan(0.05);
  expect(s.neutral - s.away).toBeGreaterThan(0.05);
}

describe('clash balance (sez. 18, pillar 2)', () => {
  it('a 1.3 power ratio still ends in defeat or flight at least 10% of the time', () => {
    const engine = GameEngine.newGame(11, data);
    const world = engine.world as World;
    const groupId = world.fanbases[world.followedClubId]!.groupIds[0]!;
    const opp = Object.keys(world.fanbases).find((id) => id !== world.followedClubId)!;
    const c = contextFor(groupId, opp, 'neutral');
    const rng = Rng.fromSeed(3);
    let bad = 0;
    let good = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const o = drawOutcome(world, data, c, 'confront', 1.3, 1, rng);
      if (o === 'defeat' || o === 'flight') bad += 1;
      if (o === 'win' || o === 'decisiveWin') good += 1;
    }
    expect(bad / N).toBeGreaterThanOrEqual(0.1);
    expect(good).toBeGreaterThan(bad);
  });

  for (const seed of [11, 202])
    it(`fresh world (seed ${seed}): equal numbers are an even fight, terrain tilts it`, () => {
      const engine = GameEngine.newGame(seed, data);
      expectBalanced(scoreShares(engine.world as World, data), 0.07);
    });

  it('after two seasons the balance holds (no drift towards easy wins)', () => {
    // The mean of a few careers: in a single one the morale of the moment moves the share by 3-4 points.
    const careers = [11, 202, 303, 404].map((seed) => {
      const engine = GameEngine.newGame(seed, data);
      const world = engine.world as World;
      const end = `${world.football.season + 2}-07-01`;
      while (world.date < end) engine.advanceOneDay();
      return scoreShares(world, data);
    });
    const mean = (ground: ClashGround) => careers.reduce((sum, s) => sum + s[ground], 0) / careers.length;
    // Wider than on a fresh world: a group that has been winning has more morale and cohesion.
    expectBalanced({ home: mean('home'), away: mean('away'), neutral: mean('neutral') }, 0.1);
  }, 180000);
});
