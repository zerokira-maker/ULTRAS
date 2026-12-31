import { z } from 'zod';

/**
 * Schema of src/data/balance/clashes.json: the clash engine (sez. 18). Used by src/sim/clashes.
 *
 * POWER (sez. 18.3, power.ts):
 *   power = N_eff * (wPhys*Physicality + wCour*Courage + wCoh*Cohesion + wOrg*Organization) / 20
 *           * morale * terrain * surprise * items
 *   N_eff = n ^ power.exponent; Cohesion (0-100) enters on the 1-20 scale (/5).
 * OUTCOME (resolve.ts): police first (chance from place, escort, heat, questore), then
 *   the fight in three phases (phases.ts) gives a score worth slope * ln(P_own / P_opp) + noise: q = logistic(score)
 *   q >= bands.decisiveWin -> decisiveWin, >= win -> win, >= draw -> draw, >= defeat -> defeat, else flight.
 * CONSEQUENCES (consequences.ts): one row of `outcomes` per resolution, stance multipliers
 * for the protagonist, loot, own material and pezza losses.
 */

const prob = z.number().min(0).max(1);
const num = z.number();

export const CLASH_PLACES = ['station', 'serviceArea', 'march', 'prematch', 'outflow', 'city'] as const;
export type ClashPlace = (typeof CLASH_PLACES)[number];

export const CLASH_GROUP_CHOICES = ['confront', 'avoid', 'withdraw', 'negotiate', 'reinforcements', 'ambush', 'letPass'] as const;
export type ClashGroupChoice = (typeof CLASH_GROUP_CHOICES)[number];

export const CLASH_STANCES = ['front', 'rear', 'protect', 'flee'] as const;
export type ClashStance = (typeof CLASH_STANCES)[number];

/** Fight outcomes, from our side. */
export const CLASH_OUTCOMES = ['decisiveWin', 'win', 'draw', 'defeat', 'flight', 'police'] as const;
export type ClashOutcome = (typeof CLASH_OUTCOMES)[number];

/** Every way a clash can end (fight outcomes + no fight). */
export const CLASH_RESOLUTIONS = [...CLASH_OUTCOMES, 'avoided', 'withdrawn', 'negotiated'] as const;
export type ClashResolution = (typeof CLASH_RESOLUTIONS)[number];

/** The three moments of a fight, in order (sim/clashes/phases.ts). */
export const CLASH_PHASES = ['approach', 'contact', 'hold'] as const;
export type ClashPhase = (typeof CLASH_PHASES)[number];

/** What the power of a side is made of. */
export const CLASH_FACTORS = ['numbers', 'physique', 'courage', 'cohesion', 'organization', 'morale', 'terrain', 'surprise', 'items'] as const;
export type ClashFactor = (typeof CLASH_FACTORS)[number];

const phaseSchema = z.object({
  /** Share of each factor that counts in this phase: over the three phases they sum to 1. */
  weights: z.object(Object.fromEntries(CLASH_FACTORS.map((f) => [f, prob])) as Record<ClashFactor, typeof prob>),
  /** Standard deviation of what cannot be foreseen. */
  noise: z.number().min(0),
});

const rangeSchema = z.object({ min: z.number().positive(), max: z.number().positive() });

const placeSchema = z.object({
  /** Share of the group (our side) that is there. */
  turnout: prob,
  /** Share of the opponent fanbase that is there (before awayShare when they travel). */
  opponentTurnout: prob,
  /** Base chance the police intervene. */
  police: prob,
  /** Chance of avoiding the meeting when the group chooses 'avoid'. */
  avoid: prob,
});

/** Effects of a resolution. Deltas on 0-100 scales; rates are per participant. */
const outcomeSchema = z.object({
  respect: num,
  reputation: num,
  publicImage: num,
  cohesion: num,
  morale: num,
  /** Group heat; every detailed participant also gets memberHeat. */
  groupHeat: num,
  memberHeat: num,
  injury: prob,
  stop: prob,
  arrest: prob,
  /** Chance of taking loot (material, illegal items) from the other side. */
  loot: prob,
  /** Chance of losing carried material. */
  materialLoss: prob,
  /** Chance of losing the pezza when it is present. */
  pezzaLoss: prob,
  /** Chance of taking the other side's pezza. */
  pezzaCapture: prob,
  /** Rivalry severity 0-1 (scales the rivals event) and questore incident gravity 0-1. */
  rivalry: prob,
  incident: prob,
});

const stanceSchema = z.object({
  /** Multipliers of the outcome rates for the protagonist. */
  injury: z.number().min(0),
  arrest: z.number().min(0),
  /** Personal respect added (on top of the outcome respect). */
  respect: num,
  /** Relation change with the group members present (protect: with the companion x protectBonus). */
  relation: num,
});

export const clashesBalanceSchema = z.object({
  power: z.object({
    weights: z.object({ physicality: num, courage: num, cohesion: num, organization: num }),
    exponent: z.number().positive(),
    /** Morale modifier = min + (max - min) * morale/100. */
    morale: z.object({ min: z.number().positive(), max: z.number().positive() }),
    terrain: z.object({ home: z.number().positive(), away: z.number().positive(), neutral: z.number().positive() }),
    /** Surprise modifier of the side that ambushes; caughtOff for a side caught unready (failed avoid). */
    surprise: z.object({ ambush: z.number().positive(), caughtOff: z.number().positive() }),
    /** Items modifier = 1 + min(cap, perImpact * sum(impact * qty) / N_eff). Opponent: constant. */
    items: z.object({ perImpact: z.number().min(0), cap: z.number().min(0), opponent: z.number().positive() }),
    /** Attribute assumed for members without a record (baseMembers). */
    baseAttribute: z.number().min(1).max(20),
    /**
     * Which records show up (power.ts pickParticipants): a share `byScore` of them are the most
     * aggressive + brave, the rest a deterministic lot (seed, date, member) — a pure top-N would
     * inflate the attributes of small turnouts.
     */
    selection: z.object({ byScore: prob }),
  }),
  resolution: z.object({
    slope: z.number().positive(),
    bands: z.object({ decisiveWin: prob, win: prob, draw: prob, defeat: prob }),
  }),
  phases: z
    .object({
      approach: phaseSchema,
      contact: phaseSchema,
      hold: phaseSchema,
      /** Share of the score so far that weighs on the next phase. */
      carry: prob,
      /** A side this far ahead before the last phase has already won. */
      broken: z.number().positive(),
      /** Under this value a phase belongs to nobody. */
      even: z.number().min(0),
      /** Least weight of a factor that can be named as the reason. */
      explains: z.number().min(0),
      /** Points of morale lost on the way from which the reason is the journey. */
      tired: z.number().min(0),
      /** When the police come: share of the cases in the approach and in the contact (the rest later). */
      policeAt: z.tuple([prob, prob]),
    })
    .refine((p) => CLASH_FACTORS.every((f) => Math.abs(p.approach.weights[f] + p.contact.weights[f] + p.hold.weights[f] - 1) < 1e-6), {
      message: 'the shares of every factor sum to 1 over the phases',
    }),
  police: z.object({
    escort: z.number().min(0),
    /** Added at group heat 100. */
    heatWeight: z.number().min(0),
    /** Added by an ambush (planned fights draw less police). Can be negative. */
    ambush: num,
    max: prob,
  }),
  places: z.object({
    station: placeSchema,
    serviceArea: placeSchema,
    march: placeSchema,
    prematch: placeSchema,
    outflow: placeSchema,
    city: placeSchema,
  }),
  opponent: z.object({
    /** Share of their turnout when they are the travelling side. */
    awayShare: prob,
    /** Our turnout multiplier when we travel. */
    ownAwayShare: prob,
    /** Numbers when the fanbase has no groups. */
    fallbackNumbers: z.number().int().min(1),
    /**
     * Opponent attributes (power.ts opponentProfile), clamped to 1-20:
     *   min + (max - min) * (reputation + respect) / 200        their groups, size-weighted
     *   + (club strength - mean club strength) * strengthWeight  bigger clubs, harder curvas
     *   + trackShare * (followed curva mean - baseAttribute)     the rest of the ultras world
     *     grows as our records do (keeps long careers from drifting into easy wins)
     */
    attrMin: z.number().min(1).max(20),
    attrMax: z.number().min(1).max(20),
    strengthWeight: z.number().min(0),
    trackShare: prob,
    morale: z.number().positive(),
    /**
     * Away from home we do not run into the whole fanbase: they are min..max times our numbers
     * (deterministic lot), never more than their turnout. `road`: station, service area, city;
     * `stadium`: march, pre-match, outflow.
     */
    contingent: z.object({ road: rangeSchema, stadium: rangeSchema }),
  }),
  /** Home match days: the chance to ambush the visitors (sim/trips/visitors.ts). */
  homeAmbush: z.object({
    chance: z.object({ twinned: prob, friendly: prob, neutral: prob, rival: prob, hatred: prob }),
  }),
  choices: z.object({
    /** Escort makes avoiding easier. */
    avoidEscortBonus: prob,
    /** Negotiation: p = logistic((Negotiation - difficulty) * slope + rivalry value * rivalryWeight). */
    negotiate: z.object({ difficulty: z.number().min(1).max(20), slope: z.number().positive(), rivalryWeight: z.number().min(0) }),
    /** Reinforcements from the other groups of the curva: share of their size. */
    curvaShare: prob,
    /** Minimum curva relation value of a group that sends reinforcements. */
    curvaMinRelation: num,
    /** Other fanbases that come to help (sim/clashes/allies.ts). */
    allies: z.object({
      /** Each brings our numbers x [min, max]; all together never more than x max. */
      share: rangeSchema,
      /** How far they travel to the place of the clash; farther against their own enemy. */
      maxKm: z.number().positive(),
      enemyKm: z.number().positive(),
    }),
    ambushHeat: z.number().min(0),
  }),
  /** Leader AI (group choice when the protagonist does not decide). Ratio = P_own / P_opp. */
  ai: z.object({
    confrontRatio: z.number().positive(),
    avoidRatio: z.number().positive(),
    /** Ratios x (1 - (aggression - 10) * aggressionWeight). */
    aggressionWeight: z.number().min(0),
    /** Chance of keeping illegal loot when the leader decides. */
    keepLoot: prob,
    /** In the middle band (neither confront nor avoid ratio): chance of negotiating, else confront. */
    negotiateChance: prob,
  }),
  decision: z.object({
    /** Protagonist level from which he takes the group choice. */
    groupLevel: z.number().int().min(0).max(5),
    /** Protagonist level from which he decides about illegal loot. */
    lootLevel: z.number().int().min(0).max(5),
    /** Days to answer (expired: default choice). */
    expiryDays: z.number().int().min(0),
    /** Risk hint thresholds on the chance of a bad outcome (defeat, flight, police). */
    hintMedium: prob,
    hintHigh: prob,
  }),
  /** Share of an outcome's morale loss felt by groupmates who were not there. */
  bystanderMoraleShare: prob,
  /** A fight entered with win odds below `odds`: respect, reputation and cohesion losses x lossFactor. */
  hopeless: z.object({ odds: prob, lossFactor: prob }),
  outcomes: z.object({
    decisiveWin: outcomeSchema,
    win: outcomeSchema,
    draw: outcomeSchema,
    defeat: outcomeSchema,
    flight: outcomeSchema,
    police: outcomeSchema,
    avoided: outcomeSchema,
    withdrawn: outcomeSchema,
    negotiated: outcomeSchema,
  }),
  stances: z.object({ front: stanceSchema, rear: stanceSchema, protect: stanceSchema, flee: stanceSchema }),
  /** Relation multiplier with the protected companion. */
  protectBonus: z.number().min(0),
  /** Added to the protagonist's own risks (hurt, stopped, arrested) for every point of condition under 100. */
  riskPerMissingCondition: z.number().min(0),
  injuryDays: z.object({ min: z.number().int().min(1), max: z.number().int().min(1) }),
  loot: z.object({ minQuantity: z.number().int().min(1), maxQuantity: z.number().int().min(1) }),
  pezza: z.object({
    /** Our pezza lost: group respect, reputation, cohesion, members' morale. */
    respect: num,
    reputation: num,
    cohesion: num,
    morale: num,
    /** Their pezza taken: group respect and reputation. */
    captureRespect: num,
    captureReputation: num,
  }),
  /** Clash records kept in world.clashes.history. */
  maxHistory: z.number().int().min(1),
});

export type ClashesBalance = z.infer<typeof clashesBalanceSchema>;
export type ClashOutcomeEffects = z.infer<typeof outcomeSchema>;
export type ClashPlaceCfg = z.infer<typeof placeSchema>;
export type ClashStanceCfg = z.infer<typeof stanceSchema>;
