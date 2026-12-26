/** What the screens show of the weather (read-only). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDef } from '@/sim/football/defs';
import { todaysMatch } from '@/sim/events/context';
import { hasTrait, matchWeather, weatherAt, type Played, type Sky, type Weather } from './weather';

export interface WeatherView {
  sky: Sky;
  temp: number;
  windy: boolean;
  /** False: a forecast that can still change. */
  certain: boolean;
  city: string;
}

const view = (data: GameData, clubId: string, w: Weather, certain: boolean): WeatherView => ({
  sky: w.sky,
  temp: w.temp,
  windy: hasTrait(data, w, 'wind'),
  certain,
  city: clubDef(data, clubId).city,
});

/** Null: too early for a forecast. */
export function matchWeatherView(world: World, data: GameData, m: Played): WeatherView | null {
  const w = matchWeather(world, data, m);
  return w && view(data, m.home, w, w.certain);
}

/** Our city today, at the hour of the match when we play at home. */
export function todaysWeather(world: World, data: GameData): Weather {
  const us = world.followedClubId;
  const match = todaysMatch(world, data);
  return weatherAt(world, data, us, world.date, match?.hostId === us ? match.kickoff : undefined);
}

export const todaysWeatherView = (world: World, data: GameData): WeatherView =>
  view(data, world.followedClubId, todaysWeather(world, data), true);
