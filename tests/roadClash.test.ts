import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { ClashPlace } from '@/data/schemas/clashesBalance';
import { openClash } from '@/sim/clashes/open';
import { conditionsHold } from '@/sim/events/conditions';
import { findMatch } from '@/sim/football/state';
import { protagonistGroupId } from '@/sim/group/queries';
import { answerPending, realData, testContext } from './helpers';

const CLUB = 'bolognia';

/** Every clash on an away trip over one season, as [fanbase met, host of that match]. */
function tripClashes(seed: number): [string, string][] {
  const engine = GameEngine.newGame(seed, realData(), {}, { followedClubId: CLUB });
  const seen = new Map<string, [string, string]>();
  for (let guard = 0; engine.world.date < '2027-07-01' && guard < 900; guard++) {
    answerPending(engine);
    engine.continue();
    for (const clash of engine.world.clashes.history) {
      if (seen.has(clash.id) || !clash.context.matchId) continue;
      const match = findMatch(engine.world, clash.context.matchId)?.match;
      if (match && match.away === CLUB) seen.set(clash.id, [clash.context.opponentClubId, match.home]);
    }
  }
  return [...seen.values()];
}

describe('clashes on away trips (P11)', () => {
  it.each([1, 2, 3])('only ever involve the fanbase we are going to play, seed %i', (seed) => {
    const clashes = tripClashes(seed);
    expect(clashes.length).toBeGreaterThan(0);
    expect(clashes.filter(([met, host]) => met !== host)).toEqual([]);
  });
}, 120_000);

/** Could this story run on the day of a fight at `place`? */
function storyAfterFight(id: string, place: ClashPlace): boolean {
  const ctx = testContext(realData(), 8, { followedClubId: CLUB });
  openClash(ctx, {
    place,
    opponentClubId: 'modenese',
    groupId: protagonistGroupId(ctx.world)!,
    ownNumbers: 60,
    protagonistPresent: false,
    ambushed: true,
  });
  expect(ctx.world.flags['clash.today']).toBe(1);
  const def = ctx.data.events.find((e) => e.id === id)!;
  return conditionsHold(ctx, def.conditions, {} as Parameters<typeof conditionsHold>[2]);
}

describe('"after the match" stories (P11)', () => {
  it.each(['news-clash-city-night', 'news-clash-police-charge'])('%s runs only for a fight at the outflow', (id) => {
    expect(storyAfterFight(id, 'outflow')).toBe(true);
    for (const place of ['serviceArea', 'station', 'march', 'prematch', 'city'] as const)
      expect(storyAfterFight(id, place), place).toBe(false);
  });
});
