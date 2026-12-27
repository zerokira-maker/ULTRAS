/**
 * What the weather and the hour of a match do to a curva (sez. 22.1). Pure, numbers in
 * balance/weather.json `effects`. It reads matchWeather: the forecast while the match is far (so the
 * plan shows the risk as it is known today), the real weather in the last days and at kick-off.
 * Every effect is the product (shares) or the sum (points) of what holds that day; heavy rain
 * replaces rain.
 *
 *   presence    share of the usual crowd that comes; away fans feel only awayShare of the loss
 *   support     signed IT points
 *   energy      points of curva energy missing at kick-off
 *   flags       factor on the skill of the flag wavers
 *   wear        factor on the wear of flags, drums and megaphones (equipment.json weatherWear)
 *   severity    0-1 wind and rain, against the sensitivity of a choreography
 */
import { month, weekday } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { WeatherEffect } from '@/data/schemas/weatherBalance';
import { isEveningKickoff } from '@/sim/football/fixtures';
import { clamp } from '@/sim/football/math';
import { hasTrait, matchWeather, type Played } from './weather';

type Now = Pick<World, 'seed' | 'date'>;

/** The effects that hold at a match, as far as it is known today. */
export function effectsAt(world: Now, data: GameData, m: Played): WeatherEffect[] {
  const cfg = data.balance.weather.effects;
  const out: WeatherEffect[] = [];
  const w = matchWeather(world, data, m);
  if (w) {
    if (hasTrait(data, w, 'heavyRain')) out.push(cfg.heavyRain);
    else if (hasTrait(data, w, 'rain')) out.push(cfg.rain);
    for (const trait of ['cold', 'heat', 'wind'] as const) if (hasTrait(data, w, trait)) out.push(cfg[trait]);
  }
  if (cfg.winterMonths.includes(month(m.date)) && isEveningKickoff(data, m.kickoff)) out.push(cfg.winterEvening);
  if (![0, 6].includes(weekday(m.date))) out.push(cfg.midweek);
  return out;
}

const product = (list: WeatherEffect[], key: 'presence' | 'flags'): number => list.reduce((p, e) => p * e[key], 1);
const sum = (list: WeatherEffect[], key: 'support' | 'energy'): number => list.reduce((s, e) => s + e[key], 0);

export function weatherPresence(world: Now, data: GameData, m: Played, side: 'home' | 'away'): number {
  const cfg = data.balance.weather.effects;
  const share = Math.max(cfg.minPresence, product(effectsAt(world, data, m), 'presence'));
  return side === 'home' ? share : 1 - (1 - share) * cfg.awayShare;
}

export function weatherSupport(world: Now, data: GameData, m: Played): number {
  return Math.max(data.balance.weather.effects.minSupport, sum(effectsAt(world, data, m), 'support'));
}

export function weatherEnergy(world: Now, data: GameData, m: Played): number {
  return Math.max(data.balance.weather.effects.minEnergy, sum(effectsAt(world, data, m), 'energy'));
}

export function weatherFlags(world: Now, data: GameData, m: Played): number {
  return Math.max(data.balance.weather.effects.minFlags, product(effectsAt(world, data, m), 'flags'));
}

export function weatherWear(world: Now, data: GameData, m: Played): number {
  const cfg = data.balance.equipment.weatherWear;
  const w = matchWeather(world, data, m);
  if (!w) return 1;
  const rain = hasTrait(data, w, 'heavyRain') ? cfg.heavyRain : hasTrait(data, w, 'rain') ? cfg.rain : 1;
  return rain * (hasTrait(data, w, 'wind') ? cfg.wind : 1);
}

/** How bad wind and rain are for a choreography, 0-1. */
export function weatherSeverity(world: Now, data: GameData, m: Played): { wind: number; rain: number } {
  const w = matchWeather(world, data, m);
  if (!w) return { wind: 0, rain: 0 };
  const { rain, heavyRain, windFrom, windFull } = data.balance.weather.effects.severity;
  return {
    wind: clamp((w.wind - windFrom) / (windFull - windFrom), 0, 1),
    rain: w.sky === 'heavyRain' ? heavyRain : w.sky === 'rain' ? rain : 0,
  };
}

/** Whole numbers for the match plan. */
export interface WeatherImpact {
  /** Percent. */
  presence: number;
  /** Points. */
  energy: number;
  /** Percent. */
  flags: number;
}

export function weatherImpact(world: Now, data: GameData, m: Played, side: 'home' | 'away'): WeatherImpact {
  // `+ 0`: no minus zero.
  return {
    presence: Math.round((weatherPresence(world, data, m, side) - 1) * 100) + 0,
    energy: Math.round(weatherEnergy(world, data, m)) + 0,
    flags: Math.round((weatherFlags(world, data, m) - 1) * 100) + 0,
  };
}
