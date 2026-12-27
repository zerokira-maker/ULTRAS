/** What events see of the measures of the government (conditions `measure` and `guests`). */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import { nextMatch, todaysMatch } from '@/sim/events/context';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { guestsOut, measuresFor, tripForbidden } from './measures';

type PoliticsCondition = Extract<Condition, { type: 'measure' | 'guests' }>;

function matchOf(world: World, data: GameData, which: 'today' | 'next', home?: boolean): Match | undefined {
  const ref = which === 'next' ? nextMatch(world, data, 0, home) : todaysMatch(world, data);
  return ref && (home === undefined || ref.home === home) ? findMatch(world, ref.matchId)?.match : undefined;
}

export function politicsCondition({ world, data }: Pick<SimContext, 'world' | 'data'>, c: PoliticsCondition): boolean {
  if (c.type === 'measure') {
    const match = c.match && matchOf(world, data, c.match);
    if (c.match && !match) return false;
    return (match ? measuresFor(world, data, match) : world.politics.measures).some((m) => (!c.kinds || c.kinds.includes(m.kind)) && (!c.started || m.from <= world.date));
  }
  const match = matchOf(world, data, c.match ?? 'today', c.home);
  return !!match && !guestsOut(world, data, match) === c.value;
}

/** Our match of today is away and nobody can go. */
export function tripBannedToday(world: World, data: GameData): boolean {
  const ref = todaysMatch(world, data);
  return !!ref && tripForbidden(world, data, ref.matchId);
}
