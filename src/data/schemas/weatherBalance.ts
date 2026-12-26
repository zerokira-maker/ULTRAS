import { z } from 'zod';
import { AREAS } from './world';

/**
 * Schema of src/data/balance/weather.json (sez. 22.1, src/sim/weather). The weather of a city on a
 * day comes from the seed of the game and these tables: nothing about it is saved.
 */
export const WEATHER_TRAITS = ['rain', 'heavyRain', 'dry', 'clear', 'cold', 'cool', 'heat', 'wind'] as const;
export type WeatherTrait = (typeof WEATHER_TRAITS)[number];
/** Whose weather a condition of the events is about (schemas/events.ts). */
export const WEATHER_PLACES = ['match', 'next', 'last', 'home'] as const;

const prob = z.number().min(0).max(1);
const byMonth = <T extends z.ZodType>(item: T) => z.array(item).length(12);
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');

/** What one kind of weather (or hour) does to a curva. */
const effectSchema = z.object({
  /** Share of the usual crowd that comes. */
  presence: prob,
  /** Points of the support index. */
  support: z.number().max(0),
  /** Points of energy at kick-off. */
  energy: z.number().max(0),
  /** Factor on the skill of the flag wavers. */
  flags: prob,
});
export type WeatherEffect = z.infer<typeof effectSchema>;

const climateSchema = z.object({
  /** Mean afternoon temperature (degrees) in the middle of each month, January first. */
  temp: byMonth(z.number().min(-20).max(45)),
  /** Chance that it rains at a match, by month. */
  rain: byMonth(prob),
  /** Typical wind, km/h. */
  wind: z.number().positive(),
});

export const weatherBalanceSchema = z.object({
  climate: z.record(z.enum(AREAS), climateSchema),
  /** Weights of what makes the day of a city: the front over its area, the one of the day before, the city itself. */
  noise: z.object({ today: z.number().min(0), yesterday: z.number().min(0), city: z.number().positive() }),
  /** Standard deviation of the temperature (degrees). */
  tempDeviation: z.number().min(0),
  /** Spread of the wind (log scale) and how much of it comes with the rain (0-1). */
  windDeviation: z.number().min(0),
  windWithRain: prob,
  /** Degrees less when it rains; never below minTempWithRain (there is no snow). */
  rainCooling: z.number().min(0),
  minTempWithRain: z.number(),
  /** Share of the rains that are heavy. */
  heavyShare: prob,
  /** Chance of a cloudy sky on top of the chance of rain. */
  cloudShare: prob,
  /** Hour of the weather of a day without a match. */
  dayTime: hour,
  /** Degrees added from this hour on (ascending). */
  hours: z.array(z.object({ from: hour, temp: z.number() })).min(1),
  /** What counts as cold, cool, hot (degrees) and windy (km/h). */
  traits: z.object({ coldMax: z.number(), coolMax: z.number(), heatMin: z.number(), windMin: z.number().positive() }),
  forecast: z.object({
    /** Up to this many days before, the forecast is what will happen. */
    exactDays: z.number().int().min(0),
    /** Share of error of the forecasts of the days before those: nothing is known earlier. */
    noise: z.array(prob),
  }),
  /** Effects on the curve (sim/weather/effects.ts). They add up; heavyRain replaces rain. */
  effects: z.object({
    rain: effectSchema,
    heavyRain: effectSchema,
    cold: effectSchema,
    heat: effectSchema,
    wind: effectSchema,
    /** Evening kick-off in one of winterMonths. */
    winterEvening: effectSchema,
    winterMonths: z.array(z.number().int().min(1).max(12)),
    /** Any day but Saturday and Sunday. */
    midweek: effectSchema,
    /** Share of the lost crowd that an away sector feels. */
    awayShare: prob,
    /** Floors of the four effects together. */
    minPresence: prob,
    minSupport: z.number().max(0),
    minEnergy: z.number().max(0),
    minFlags: prob,
    /** How bad rain and wind are for a choreography (0-1); the wind grows from windFrom to windFull km/h. */
    severity: z
      .object({ rain: prob, heavyRain: prob, windFrom: z.number().min(0), windFull: z.number().positive() })
      .refine((s) => s.windFull > s.windFrom, 'windFull must be above windFrom'),
    /** Severity x sensitivity from which the match plan warns about a choreography. */
    warn: z.object({ medium: prob, high: prob }),
  }),
});

export type WeatherBalance = z.infer<typeof weatherBalanceSchema>;
