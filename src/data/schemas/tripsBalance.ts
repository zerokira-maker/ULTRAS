import { z } from 'zod';

/**
 * Schema of src/data/balance/trips.json: away trips (sez. 17). Used by src/sim/trips.
 * Every draw of the trips system is a pure lot keyed by (seed, match, ...): see sim/trips/journey.ts.
 *
 * transports   cost = units * (baseCost + costPerKm * km); units = ceil(people / capacity) for
 *              'unit' pricing (vehicles), 1 per person for 'person' pricing (train, plane tickets).
 *              places: chance of a risky stop (station / serviceArea) on each leg.
 * guestSector  seats of the guest sector by home club tier and their ticket price.
 * prescriptions  chance = clamp((base + perHostility * hostility + heatWeight * heat/100) * severity, 0, max).
 */

const prob = z.number().min(0).max(1);
const money = z.number().min(0);

export const TRANSPORT_KINDS = ['coach', 'minivan', 'car', 'train', 'plane'] as const;

const transportSchema = z.object({
  pricing: z.enum(['unit', 'person']),
  capacity: z.number().int().min(1),
  /** Most vehicles the group can field (unit pricing). */
  maxUnits: z.number().int().min(1),
  baseCost: money,
  costPerKm: money,
  minKm: z.number().min(0),
  maxKm: z.number().min(0),
  /** Usable to cross the sea (islands <-> mainland); the others cannot. */
  overSea: z.boolean(),
  places: z.object({ station: prob, serviceArea: prob }),
  breakdown: prob,
  delay: prob,
  check: prob,
  /** Points of morale lost every 100 km. */
  tiring: z.number().min(0),
  /** Points of cohesion on arrival in a clash; a small part of it stays once home (journey.mood.bondHome). */
  bond: z.number(),
  /** Share of the travellers who get there at the same time. */
  together: prob,
});

const prescriptionRule = z.object({
  base: prob,
  perHostility: prob,
  heatWeight: prob,
  max: prob,
});

export const tripsBalanceSchema = z.object({
  transports: z.object({
    coach: transportSchema,
    minivan: transportSchema,
    car: transportSchema,
    train: transportSchema,
    plane: transportSchema,
  }),
  /** Away tickets: guest sector seats and price by tier of the home club (index 0 = tier 1). */
  guestSector: z.object({
    capacityByTier: z.array(z.number().int().min(1)).min(1),
    ticketPriceByTier: z.array(money).min(1),
  }),
  plan: z.object({
    /** Days before the match from which the group organises the trip (default plan created). */
    horizonDays: z.number().int().min(1),
    /** Default turnout: share of the group at 0 km, falling with distance down to minDistanceFactor. */
    baseTurnout: prob,
    turnoutFalloffKm: z.number().min(1),
    minDistanceFactor: prob,
    /** Share of the transport cost paid by the group treasury; members pay the rest. */
    groupShare: prob,
    /** The treasury never pays more than this share of itself for one trip. */
    maxTreasuryShare: prob,
  }),
  prescriptions: z.object({
    /** Days before the match when the questura decides (the plan keeps the result). */
    decideDays: z.number().int().min(0),
    /** hostility of the rivalry type with the host fanbase, 0-1. */
    hostility: z.object({ twinned: prob, friendly: prob, neutral: prob, rival: prob, hatred: prob }),
    totalBan: prescriptionRule,
    residentsBan: prescriptionRule,
    escort: prescriptionRule,
    mandatoryRoute: prescriptionRule,
    schedule: prescriptionRule,
    /** Residents ban: share of the participants still allowed. */
    residentsFactor: prob,
  }),
  journey: z.object({
    /** Encounter chance factors of the prescriptions. */
    escortFactor: prob,
    routeFactor: prob,
    scheduleFactor: prob,
    /** Encounter chance at the stadium on arrival, by plan.arrival. */
    prematch: z.object({ base: prob, early: z.number().min(0), normal: z.number().min(0), late: z.number().min(0) }),
    /** Escorted march from the station to the stadium (escort or mandatory route). */
    march: prob,
    outflow: z.object({ base: prob, tensionFactor: z.number().min(1) }),
    /** Return leg chances = outbound x this. */
    returnFactor: prob,
    /** Hostility scales encounter chances at the stadium: 1 + hostility * this. */
    hostilityWeight: z.number().min(0),
    /** Road meeting: weights of the candidates (host fanbase, twinned). */
    road: z.object({ opponentWeight: z.number().min(0), twinnedWeight: z.number().min(0) }),
    /** Police check: chance x (1 + heat/100 * heatWeight) x questore severity; search factor for carried items. */
    check: z.object({ heatWeight: z.number().min(0), searchFactor: z.number().min(0) }),
    /** Clashes opened by one trip at most; the pezza travels from this many participants. */
    maxClashes: z.number().int().min(0),
    pezzaMinParticipants: z.number().int().min(0),
    /** On the road: chance x (base + weight * hostility of the hosts). */
    roadHostility: z.object({ base: z.number().min(0), weight: z.number().min(0) }),
    /** Character of the trip (sim/trips/character.ts): distances in km, tiredness and result in points of morale. */
    mood: z.object({
      near: z.number().min(0),
      far: z.number().positive(),
      maxReach: z.number().min(1),
      worn: z.number().min(0),
      spent: z.number().min(0),
      maxTired: z.number().min(0),
      won: z.number(),
      drawn: z.number(),
      lost: z.number(),
      bondHome: z.number().min(0),
    }),
    breakdownMorale: z.number(),
    delayMorale: z.number(),
    /** Friends met on the way or waiting at the stadium. arrival: chance that the hosts wait for us, by type. */
    hospitality: z.object({
      respect: z.number(),
      morale: z.number(),
      rivalryScale: z.number().min(0),
      arrival: z.object({ twinned: prob, friendly: prob }),
    }),
  }),
  away: z.object({
    /** National reputation per away presence x (1 + km * distanceBonusPerKm), capped per trip. */
    reputationPerPresence: z.number().min(0),
    distanceBonusPerKm: z.number().min(0),
    reputationCap: z.number().min(0),
    respectPerTrip: z.number().min(0),
  }),
  maxHistory: z.number().int().min(1),
});

export type TripsBalance = z.infer<typeof tripsBalanceSchema>;
