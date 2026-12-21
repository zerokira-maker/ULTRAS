import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schema of src/data/balance/rivals.json (relations between fanbases, sez. 14) and of
 * the seed file src/data/world/rivalries.json. Used by src/sim/rivals.
 *
 * value -100..100 -> type by thresholds (value >= twinned -> 'twinned', >= friendly ->
 * 'friendly', > rival -> 'neutral', > hatred -> 'rival', else 'hatred').
 * Pairs not in world.rivalries are read from the baseline (never stored until touched):
 *   baseline = ideology term + geography term, clamped to +-baselineCap
 *   ideology  = ideologyWeight * (1 - distance/2) * Ia*Ib/10^4     (distance 0..4, symmetric)
 *   geography = sameCity (same city) or nearValue * max(0, 1 - km / nearKm)
 * Stored pairs drift monthly towards their `base`: value += (base - value) * driftRate.
 * An event moves value by `value` and base by `base` (memory: old wounds stay).
 */

const RIVALRY_TYPE_VALUES = ['twinned', 'friendly', 'neutral', 'rival', 'hatred'] as const;

export const RIVALRY_EVENT_KINDS = [
  /** Our side won / lost / drew a clash against them (scaled by severity 0-1). */
  'clashWon',
  'clashLost',
  'clashDraw',
  /** A pezza (historic banner) was taken by one side from the other. */
  'bannerStolen',
  /** Help, hospitality, reinforcements given (positive). */
  'favour',
  /** Solidarity (mourning, disasters): positive. */
  'solidarity',
  /** Offensive banner or chant aimed at them. */
  'insult',
  /** A clash avoided by talking. */
  'truce',
] as const;
export type RivalryEventKind = (typeof RIVALRY_EVENT_KINDS)[number];

const eventEffect = z.object({ value: z.number(), base: z.number() });

export const rivalsBalanceSchema = z.object({
  thresholds: z.object({
    twinned: z.number(),
    friendly: z.number(),
    rival: z.number(),
    hatred: z.number(),
  }),
  /** Seed entries given only by type get this value. */
  typeValues: z.object({
    twinned: z.number(),
    friendly: z.number(),
    neutral: z.number(),
    rival: z.number(),
    hatred: z.number(),
  }),
  baseline: z.object({
    ideologyWeight: z.number().min(0),
    sameCity: z.number(),
    nearValue: z.number(),
    nearKm: z.number().positive(),
    cap: z.number().min(0).max(100),
  }),
  driftRate: z.number().min(0).max(1),
  events: z.record(z.enum(RIVALRY_EVENT_KINDS), eventEffect),
  /** History entries kept per pair. */
  maxHistory: z.number().int().min(1),
  /** Reinforcements from a twinned fanbase: share of its numbers that comes (clashes). */
  reinforcementShare: z.number().min(0).max(1),
});

export type RivalsBalance = z.infer<typeof rivalsBalanceSchema>;

/** Seed of src/data/world/rivalries.json (content agent fills it): club id pairs. */
export const rivalrySeedSchema = z.object({
  a: idSchema,
  b: idSchema,
  type: z.enum(RIVALRY_TYPE_VALUES),
  /** -100..100; default balance rivals.typeValues[type]. */
  value: z.number().min(-100).max(100).optional(),
});

export const rivalriesFileSchema = z.object({ rivalries: z.array(rivalrySeedSchema) });
export type RivalriesFile = z.infer<typeof rivalriesFileSchema>;
export type RivalrySeed = z.infer<typeof rivalrySeedSchema>;
