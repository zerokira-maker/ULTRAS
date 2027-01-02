import { z } from 'zod';

/**
 * Schema of src/data/balance/matchday.json: the match plan, the pre-match checks,
 * the curva panel and the post-match consequences (sez. 16.1-16.3, 20). Used by
 * src/sim/support (plan, choreography, banners, panel, matchday).
 */

const prob = z.number().min(0).max(1);
const num = z.number();

export const PROTEST_TYPES = ['silence', 'strike', 'walkout'] as const;
export type ProtestType = (typeof PROTEST_TYPES)[number];

export const BANNER_TOPICS = ['support', 'club', 'rival', 'tribute', 'political'] as const;
export type BannerTopic = (typeof BANNER_TOPICS)[number];

export const PANEL_ACTIONS = [
  'chant',
  'choreography',
  'flags',
  'clap',
  'silence',
  'protest',
  'answer',
  'pyro',
  'banner',
] as const;
export type PanelAction = (typeof PANEL_ACTIONS)[number];

export const PANEL_INCIDENTS = ['tension', 'objects', 'steward', 'malaise', 'rivalChant'] as const;
export type PanelIncident = (typeof PANEL_INCIDENTS)[number];

/** Effects of a banner of a topic that gets displayed. Deltas on 0-100 scales. */
const bannerTopicSchema = z.object({
  /** Club relation with the group (-100..100). */
  clubRelation: num,
  respect: num,
  reputation: num,
  publicImage: num,
  heat: num,
  /** 0-1: chance of a club sanction (summed as independent risks). */
  sanctionRisk: prob,
  /** 0-1: chance the gate confiscates it (before the heat and relation modifiers). */
  confiscationRisk: prob,
});

const protestSchema = z.object({
  /** Match minutes the protest lasts from the kick-off (planned) or from the action (live). */
  minutes: z.number().int().min(1).max(90),
  /** Barometer points per minute while it lasts. */
  levelPerMinute: num,
  clubRelation: num,
  respect: num,
  reputation: num,
  publicImage: num,
  heat: num,
  sanctionRisk: prob,
});

/** What the stand can do together, and what it can be living (sim/support/stand.ts). */
export const STAND_KINDS = [
  'support', 'against', 'historic', 'memory', 'protest', 'answer', 'drum', 'clap', 'flags', 'choreography', 'pyro', 'banner',
] as const;
export type StandKind = (typeof STAND_KINDS)[number];
export const STAND_MOMENTS = ['conceded', 'scored', 'finale', 'under', 'pushing', 'calm'] as const;
export type StandMoment = (typeof STAND_MOMENTS)[number];
export const PACES = ['push', 'save'] as const;
export type Pace = (typeof PACES)[number];
const againSchema = z.object({ minutes: z.number().int().min(1), loss: z.number().min(0).max(1) });
const paceSchema = z.object({
  /** On the points of an action, and on its energy. */
  gain: z.number().positive(),
  cost: z.number().positive(),
  /** Every minute, on top of the rest. */
  energy: z.number(),
  level: z.number(),
});
const standSchema = z.object({
  /** Bounds of the whole factor; from which factor an action is said to have gone well or badly. */
  min: z.number().positive(),
  max: z.number().positive(),
  good: z.number().positive(),
  poor: z.number().positive(),
  /** A cause is told from this distance from 1, and never more than `reasons` of them. */
  worthSaying: z.number().positive(),
  reasons: z.number().int().min(1),
  /** Skill of the curva on a chant (0-1): from here it knows it well, under here it does not follow. */
  skill: z.object({ high: z.number(), low: z.number() }),
  /** Skill of the flag wavers (0-1) under which the display is said to be thin. */
  fewFlags: z.number(),
  /** The same thing again within `minutes`: `loss` right away, nothing at the end. */
  again: z.object({ chant: againSchema, other: againSchema, min: z.number().positive() }),
  moment: z.object({
    goalMinutes: z.number().int().min(1),
    finaleFrom: z.number().int().min(1),
    /** Inertia of the match from which the stand feels it. */
    flow: z.number().positive(),
    fits: z.record(z.enum(STAND_MOMENTS), z.partialRecord(z.enum(STAND_KINDS), z.number().positive())),
  }),
  together: z.object({ minutes: z.number().int().min(1), perPart: z.number().min(0) }),
  breath: z.object({
    tired: z.number(),
    spent: z.number(),
    tiredFactor: z.number().positive(),
    spentFactor: z.number().positive(),
    keptFactor: z.number().positive(),
  }),
  heat: z.object({ warm: z.number(), hot: z.number(), warmFactor: z.number().positive(), hotFactor: z.number().positive() }),
  pace: z.object({ push: paceSchema, save: paceSchema, pushDownTo: z.number().min(0) }),
});

const actionSchema = z.object({
  /** Barometer points at full skill (chant: scaled by chants.maxLevelBoost). */
  delta: num,
  /** Energy cost (negative = gives energy back). The chant uses its own cost. */
  energy: num,
  /** Match minutes before the same action can be repeated. */
  cooldown: z.number().int().min(0),
  tension: num,
  heat: num,
  sanctionRisk: prob,
  /** Protest credit gathered (feeds club relation / respect at the end). */
  protestPoints: num,
});

const incidentSchema = z.object({
  /** Probability per minute before modifiers. */
  rate: prob,
  level: num,
  energy: num,
  tension: num,
  heat: num,
  sanctionRisk: prob,
});

const rivalrySchema = z.object({
  floor: z.number().min(0).max(100),
  rate: z.number().min(0),
  facts: z.number().min(0),
});

export const matchdayBalanceSchema = z.object({
  plan: z.object({
    /** Plans can be edited for matches within this many days. */
    horizonDays: z.number().int().min(1),
    maxSetlist: z.number().int().min(1),
    maxBanners: z.number().int().min(1),
    maxMessageBanners: z.number().int().min(0),
    bannerMaxLength: z.number().int().min(10),
    /** Max members per assignment slot. */
    assignmentLimits: z.object({
      flagWavers: z.number().int().min(0),
      drummers: z.number().int().min(0),
      stewards: z.number().int().min(0),
    }),
    /** Assigned people needed for the full effect of the slot. */
    assignmentNeeded: z.object({
      flagWavers: z.number().int().min(1),
      stewards: z.number().int().min(1),
    }),
    /** What is not up to the protagonist, done by the others: days before the match, chants, how much they change. */
    byOthers: z.object({
      days: z.number().int().min(0),
      setlist: z.number().int().min(1),
      variety: z.number().min(0).max(1),
    }),
  }),
  choreography: z.object({
    baseSuccess: prob,
    maxSuccess: prob,
    /** Success chance penalty at zero staff / preparation / materials. */
    staffWeight: z.number().min(0),
    prepWeight: z.number().min(0),
    materialsWeight: z.number().min(0),
    /** Weather severity (0-1, M8) times the choreography sensitivity times this. */
    weatherWeight: z.number().min(0),
    /** Share of the remaining chance that becomes a partial result. */
    partialBand: prob,
    /** Quality multiplier of each outcome. */
    resultFactor: z.object({ success: prob, partial: prob, failed: prob }),
    /** Quality = def.quality * (1 - lossFromStaff * (1 - staff)) * (1 - lossFromPrep * (1 - readiness)). */
    lossFromStaff: prob,
    lossFromPrep: prob,
    /** Club authorization: p = clamp(clubBase + relation * clubPerRelation, min, 1). */
    authorization: z.object({
      clubBase: prob,
      clubPerRelation: z.number().min(0),
      questuraBase: prob,
      questuraPerHeat: z.number().min(0),
      min: prob,
    }),
    /** Gate: chance an illegal choreography is stopped. */
    illegalConfiscation: prob,
    /** Illegal choreography when it goes ahead: sanction risk and heat. */
    illegalSanctionRisk: prob,
    illegalHeat: num,
    /** Morale of the present members on success / failure (points). */
    moraleSuccess: num,
    moraleFailed: num,
    /** Barometer boost of the live "launch" action = launchBoost * strength. */
    launchBoost: num,
    /** Barometer change when a failed choreography is unveiled anyway. */
    failedLaunchDelta: num,
    /** Risk hint thresholds on the failure chance. */
    hintMedium: prob,
    hintHigh: prob,
  }),
  chants: z.object({
    /** Knowledge (0-100) gained by each chant of the setlist at every match, and by each live use. */
    learnPerMatch: num,
    learnPerUse: num,
    maxKnowledge: z.number().min(1).max(100),
    /** Share of the skill that does not depend on knowledge (a chant never known still works a bit). */
    knowledgeFloor: prob,
    /** Barometer boost of a chant with itEffect 1, full skill. */
    maxLevelBoost: num,
    /** Coordination bonus (0-1) of a full set of assigned drummers at Rhythm 20. */
    drummerBonus: z.number().min(0),
    /** Setlist bonus on the coordination term (0-1) at full knowledge and itEffect. */
    setlistBonus: z.number().min(0),
    /** Skill = floor + (1 - floor) * knowledge * fit; fit = 1 - difficultyWeight * max(0, difficulty - skill level) / 20. */
    difficultyWeight: z.number().min(0),
  }),
  banners: z.object({
    topics: z.object({
      support: bannerTopicSchema,
      club: bannerTopicSchema,
      rival: bannerTopicSchema,
      tribute: bannerTopicSchema,
      political: bannerTopicSchema,
    }),
    /** Gate: confiscation = base * (1 + heat/100 * heatWeight) * (1 - relation/200 * relationWeight) * arrival. */
    /** Risk hint of a topic: high from hintHigh, medium from hintMedium (on the larger of sanction / confiscation risk). */
    hintMedium: prob,
    hintHigh: prob,
    heatWeight: z.number().min(0),
    relationWeight: z.number().min(0),
    maxConfiscation: prob,
    /** Extra sanction risk for each banner shown whose topic is 'political' at group political intensity 100. */
    politicalIntensityRisk: prob,
    /** A live (improvised) banner is stopped by stewards with this chance. */
    liveStopChance: prob,
  }),
  gate: z.object({
    arrival: z.object({ early: z.number().min(0), normal: z.number().min(0), late: z.number().min(0) }),
    /** Group heat added when the gate went sour (flag mday.gate.heated). */
    heatedGateHeat: num,
    /** Chance of delays at the gate (arrival early lowers it). */
    delayChance: prob,
    /** IT points lost on a delayed entrance (a part of the curva misses the start). */
    delayPenalty: num,
  }),
  protests: z.object({
    silence: protestSchema,
    strike: protestSchema,
    walkout: protestSchema,
  }),
  panel: z.object({
    stand: standSchema,
    actions: z.object({
      chant: actionSchema,
      choreography: actionSchema,
      flags: actionSchema,
      clap: actionSchema,
      silence: actionSchema,
      protest: actionSchema,
      answer: actionSchema,
      pyro: actionSchema,
      banner: actionSchema,
    }),
    incidents: z.object({
      tension: incidentSchema,
      objects: incidentSchema,
      steward: incidentSchema,
      malaise: incidentSchema,
      rivalChant: incidentSchema,
    }),
    /** Not his to order: from which minute the curva unveils the choreography, how long it takes to answer. */
    byOthers: z.object({
      choreographyMinute: z.number().int().min(1),
      answerAfter: z.number().int().min(1),
    }),
    /** Effect of each protest point (silence / protest actions) on the club and the group at the end. */
    protestPoint: z.object({ clubRelation: num, respect: num, reputation: num }),
    /** Share of the flag display boost without assigned flag wavers (the rest scales with their skill). */
    flagBaseShare: prob,
    /** Risk hint shown on each action. */
    actionRisk: z.record(z.enum(PANEL_ACTIONS), z.enum(['low', 'medium', 'high'])),
    /**
     * By relation with the other fanbase. floor: where the tension starts and where it goes back to;
     * rate: factor on the incidents with the other side (tension, objects, rival chant); facts: factor on `facts`.
     */
    rivalry: z.object({ twinned: rivalrySchema, friendly: rivalrySchema, neutral: rivalrySchema, rival: rivalrySchema, hatred: rivalrySchema }),
    /** Factor on the floor when the away fans are kept out. */
    aloneFloor: prob,
    /** Tension points of what happens on the pitch, seen from the followed side. */
    facts: z.object({
      conceded: num,
      scored: num,
      ownYellow: num,
      rivalYellow: num,
      ownRed: num,
      rivalRed: num,
      penaltyAgainst: num,
      penaltyFor: num,
    }),
    /** Tension 0-100: points per minute back to the floor; rate multiplier = 1 + points over the floor / tensionScale. */
    tensionDecay: num,
    tensionScale: z.number().positive(),
    /** Rates of tension / steward incidents x this when the followed side is losing. */
    losingFactor: z.number().min(0),
    /** Malaise rate x (1 + (100 - energy) / 100 * this). */
    lowEnergyFactor: z.number().min(0),
    /** An unanswered rival chant costs this barometer points per minute for rivalChantMinutes. */
    rivalChantMinutes: z.number().int().min(1),
    rivalChantPenalty: num,
    /** Barometer bonus of a rival chant that is answered in time (on top of the action delta). */
    answerBonus: num,
    /** Probability that a pyro use is stopped right away (steward incident). The item (balance items.json,
     *  use 'pyro') must have been carried and passed the gate: impact and heatOnUse come from it. */
    pyroStewardChance: prob,
  }),
  sanctions: z.object({
    /** Club fine = fineBase + fineStep * risk points over the threshold (rounded to 100). */
    fineBase: z.number().int().min(0),
    fineStep: z.number().int().min(0),
    /** Accumulated risk above which a sector closure is possible instead of a fine. */
    closureRisk: prob,
    closureMatches: z.number().int().min(1),
    /** Above closureRisk: chance the sanction is a sector closure instead of a fine. */
    closureChance: prob,
    /** Repeat offenders: after `fines` fines in the last `days` days (and since the last closure) a sanction is a closure with this chance. */
    repeat: z.object({ days: z.number().int().min(1), fines: z.number().int().min(1), chance: prob }),
    /** Fines are rounded to this many euro. */
    fineRounding: z.number().int().min(1),
    /** Club relation with the group after a sanction. */
    relationPenalty: num,
    /** Group respect / public image after a sanction. */
    publicImagePenalty: num,
  }),
  post: z.object({
    morale: z.object({ win: num, draw: num, loss: num, sanction: num }),
    /** Group heat from the match itself (only the plan / panel actions add it). */
    heatDecayOnClean: num,
    /** Club relation change (absolute) from which the club reacts with a message. */
    reactionThreshold: z.number().min(0),
    /** Settled plans are kept this many days. */
    keepPlanDays: z.number().int().min(1),
    /** Questura message when the group heat after the match is at least this. */
    questuraHeat: z.number().min(0).max(100),
    /** Outflow flag: a match with tension >= this makes the outflow event more likely. */
    outflowTension: z.number().min(0).max(100),
  }),
});

export type MatchdayBalance = z.infer<typeof matchdayBalanceSchema>;
export type BannerTopicEffects = z.infer<typeof bannerTopicSchema>;
export type ProtestEffects = z.infer<typeof protestSchema>;
export type PanelActionCfg = z.infer<typeof actionSchema>;
export type PanelIncidentCfg = z.infer<typeof incidentSchema>;
