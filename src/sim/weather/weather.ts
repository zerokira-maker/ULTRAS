/**
 * Weather of a city on a day (sez. 22.1). Pure: it comes from the seed of the game, the city, the
 * date and the hour, so nothing is saved, the RNG stream is never touched and asking twice gives the
 * same answer. Numbers in balance/weather.json.
 *
 *   noise(kind) = area front of the day + the one of the day before + the city, standard normal
 *   rain        = noise in the top `climate.rain[month]` share; heavy = the top `heavyShare` of those
 *   temp        = month mean (interpolated) + noise * tempDeviation + hour - rainCooling if it rains
 *   wind        = area typical * exp(noise * windDeviation), partly tied to the rain
 *
 * A match has the weather of the city of its home club. Its forecast (matchWeather) is known from
 * exactDays + noise.length days before, and is exact in the last exactDays.
 */
import { addDays, dayOfMonth, diffDays, month } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { WeatherBalance, WeatherTrait } from '@/data/schemas/weatherBalance';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';

export type Sky = 'clear' | 'cloudy' | 'rain' | 'heavyRain';

export interface Weather {
  sky: Sky;
  /** Whole degrees. */
  temp: number;
  /** km/h. */
  wind: number;
}

type Seeded = Pick<World, 'seed'>;
type Kind = 'rain' | 'temp' | 'wind';

/** Standard normal from a uniform (Tukey lambda, error below 0.01 in the range used). */
const normal = (u: number): number => {
  const v = clamp(u, 1e-4, 1 - 1e-4);
  return (v ** 0.135 - (1 - v) ** 0.135) / 0.1975;
};

/** Chance that a standard normal is above z. */
const above = (z: number): number => 1 / (1 + Math.exp(0.07056 * z ** 3 + 1.5976 * z));

interface Spot {
  area: string;
  city: string;
}

function noise(world: Seeded, cfg: WeatherBalance, kind: Kind, at: Spot, date: string): number {
  const draw = (where: string, day: string) => normal(lot(world.seed, day, lotKey('weather', kind), where));
  const { today, yesterday, city } = cfg.noise;
  const sum = today * draw(at.area, date) + yesterday * draw(at.area, addDays(date, -1)) + city * draw(at.city, date);
  return sum / Math.hypot(today, yesterday, city);
}

/** Mean of the day between the middles of two months. */
function monthly(table: readonly number[], date: string): number {
  const at = month(date) - 1 + (dayOfMonth(date) - 15) / 30;
  const low = Math.floor(at);
  const value = (i: number) => table[(i + 12) % 12] as number;
  return value(low) + (value(low + 1) - value(low)) * (at - low);
}

function hourShift(cfg: WeatherBalance, time: string): number {
  return cfg.hours.findLast((h) => h.from <= time)?.temp ?? 0;
}

/** The weather in the city of a club. `error` (0-1) is the share of it a forecast `ahead` days before gets wrong. */
export function weatherAt(
  world: Seeded,
  data: GameData,
  clubId: string,
  date: string,
  time: string = data.balance.weather.dayTime,
  forecast: { ahead: number; error: number } = { ahead: 0, error: 0 },
): Weather {
  const cfg = data.balance.weather;
  const club = clubDef(data, clubId);
  const climate = cfg.climate[club.area];
  const { ahead, error } = forecast;
  const z = (kind: Kind): number => {
    const real = noise(world, cfg, kind, club, date);
    if (error <= 0) return real;
    const wrong = normal(lot(world.seed, date, lotKey('weather', 'forecast'), kind, club.city, ahead));
    return real * Math.sqrt(1 - error ** 2) + wrong * error;
  };
  const wet = z('rain');
  const u = above(wet);
  const pRain = climate.rain[month(date) - 1] as number;
  const raining = u < pRain;
  const sky: Sky = u < pRain * cfg.heavyShare ? 'heavyRain' : raining ? 'rain' : u < pRain + cfg.cloudShare ? 'cloudy' : 'clear';
  const mild = monthly(climate.temp, date) + z('temp') * cfg.tempDeviation + hourShift(cfg, time);
  const temp = Math.round(raining ? Math.max(cfg.minTempWithRain, mild - cfg.rainCooling) : mild);
  const tied = cfg.windWithRain;
  const gusts = wet * tied + z('wind') * Math.sqrt(1 - tied ** 2);
  // -0 is not a temperature.
  return { sky, temp: temp === 0 ? 0 : temp, wind: Math.round(climate.wind * Math.exp(gusts * cfg.windDeviation)) };
}

export function hasTrait(data: GameData, w: Weather, trait: WeatherTrait): boolean {
  const cfg = data.balance.weather.traits;
  switch (trait) {
    case 'rain':
      return w.sky === 'rain' || w.sky === 'heavyRain';
    case 'dry':
      return w.sky === 'clear' || w.sky === 'cloudy';
    case 'heavyRain':
    case 'clear':
      return w.sky === trait;
    case 'cold':
      return w.temp <= cfg.coldMax;
    case 'cool':
      return w.temp <= cfg.coolMax;
    case 'heat':
      return w.temp >= cfg.heatMin;
    case 'wind':
      return w.wind >= cfg.windMin;
  }
}

export type Played = Pick<Match, 'home' | 'date' | 'kickoff'>;

/** What the weather of a match is, whatever the day it is asked. */
export function realWeather(world: Seeded, data: GameData, m: Played): Weather {
  return weatherAt(world, data, m.home, m.date, m.kickoff);
}

/** The weather of a match as far as it is known today: null while there is no forecast yet. */
export function matchWeather(
  world: Pick<World, 'seed' | 'date'>,
  data: GameData,
  m: Played,
): (Weather & { certain: boolean }) | null {
  const { exactDays, noise: errors } = data.balance.weather.forecast;
  const ahead = diffDays(world.date, m.date);
  if (ahead <= exactDays) return { ...realWeather(world, data, m), certain: true };
  const error = errors[ahead - exactDays - 1];
  if (error === undefined) return null;
  return { ...weatherAt(world, data, m.home, m.date, m.kickoff, { ahead, error }), certain: false };
}
