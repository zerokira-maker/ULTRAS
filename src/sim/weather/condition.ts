/** The condition `weather` of events and tasks (data/schemas/events.ts). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import { nextMatch, todaysMatch, type FollowedMatchRef } from '@/sim/events/context';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { todaysWeather } from './views';
import { hasTrait, matchWeather, realWeather, type Weather } from './weather';

type WeatherCondition = Extract<Condition, { type: 'weather' }>;

const played = (m: FollowedMatchRef) => ({ home: m.hostId, date: m.date, kickoff: m.kickoff });

function weatherOf(world: World, data: GameData, at: WeatherCondition['at']): Weather | null {
  switch (at) {
    case 'match': {
      const m = todaysMatch(world, data);
      return m && realWeather(world, data, played(m));
    }
    case 'next': {
      const m = nextMatch(world, data);
      return m && matchWeather(world, data, played(m));
    }
    case 'last': {
      const last = getProtagonist(world).career.lastMatch;
      const m = last && findMatch(world, last.matchId)?.match;
      return m ? realWeather(world, data, m) : null;
    }
    case 'home':
      return todaysWeather(world, data);
  }
}

export function weatherCondition(world: World, data: GameData, c: WeatherCondition): boolean {
  const w = weatherOf(world, data, c.at);
  if (!w) return false;
  return (c.is?.some((x) => hasTrait(data, w, x)) ?? true) && !c.not?.some((x) => hasTrait(data, w, x));
}
