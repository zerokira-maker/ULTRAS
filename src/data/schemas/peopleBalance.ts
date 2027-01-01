import { z } from 'zod';
import { idSchema, percentSchema } from './common';
import { attributeKeySchema, HIDDEN_KEYS, ideologySchema, LIFE_EVENT_KINDS, MATCH_SLOTS } from './people';

/**
 * Balance schemas for M2 (protagonist, members, career, events, texts, ideology).
 * Files: src/data/balance/{career,members,events,text,ideology}.json.
 */

const minMax = z
  .object({ min: z.number(), max: z.number() })
  .refine((r) => r.max >= r.min, { message: 'max must be >= min' });
const meanStdev = z.object({ mean: z.number(), stdev: z.number().min(0) });
const practiceMap = z.partialRecord(attributeKeySchema, z.number().min(0));
const byLevel = <T extends z.ZodType>(item: T) => z.array(item).length(6);

/* ------------------------------------------------------------------- career */

const hourSchema = z.number().min(0).max(24);
const weekdaySchema = z.number().int().min(0).max(6);
const workHoursSchema = z.discriminatedUnion('kind', [
  /** The same days and hours every week; months: only in these. */
  z.strictObject({
    kind: z.literal('fixed'),
    days: z.array(weekdaySchema),
    from: hourSchema,
    to: hourSchema,
    months: z.array(z.number().int().min(1).max(12)).optional(),
  }),
  /** Days of the week and shift drawn every month. */
  z.strictObject({
    kind: z.literal('monthly'),
    daysPerWeek: z.number().int().min(1).max(7),
    shifts: z.array(z.strictObject({ from: hourSchema, to: hourSchema })).min(1),
  }),
  /** Every day its own draw: chance by weekday from Sunday, start and length in whole hours. */
  z.strictObject({
    kind: z.literal('scattered'),
    chance: z.array(z.number().min(0).max(1)).length(7),
    start: minMax,
    length: minMax,
  }),
]);

export const occupationSchema = z.object({
  /** Monthly net income (euro), drawn once at hire. */
  salary: minMax,
  /** Living costs taken from personal money at month end. */
  monthlyExpenses: z.number().min(0),
  /** % chance of being free for a match in each slot (sez. 9.3). */
  availability: z.record(z.enum(MATCH_SLOTS), percentSchema),
  /** When he works or studies (sim/career/work.ts); null: never. Hours of the day, days 0 = Sunday. */
  hours: workHoursSchema.nullable(),
  /** What a match on those hours asks for: a leave, the earnings of the hours, a small drop in the studies. */
  clash: z
    .discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('leave') }),
      /** monthlyHours: what his monthly income is earned in. */
      z.strictObject({ kind: z.literal('pay'), monthlyHours: z.number().positive() }),
      z.strictObject({ kind: z.literal('study') }),
    ])
    .nullable(),
  startingStanding: percentSchema,
  /** jobStanding lost when a match overlaps work/study and the protagonist goes anyway. */
  absencePenalty: z.number().min(0),
  standingRecoveryPerMonth: z.number().min(0),
  /** Job lost when jobStanding drops below this (0 = never). */
  firedBelow: percentSchema,
  /** Occupation after being fired/expelled (null = keep). */
  afterFired: idSchema.nullable(),
  ageRange: minMax,
});

export const standPositionSchema = z.object({
  inCurva: z.boolean(),
  /** Per attended match. */
  respect: z.number(),
  relation: z.number(),
  heat: z.number(),
  practice: practiceMap,
});

/** relationAgainst: with everyone who voted for the other. */
const motionOutcomeSchema = z.strictObject({ respect: z.number(), morale: z.number(), relationLeader: z.number(), relationAgainst: z.number() });

export const careerBalanceSchema = z.object({
  protagonist: z.object({
    defaultAge: z.number().int(),
    age: minMax,
    startingMoney: z.number().int().min(0),
    startingRespect: percentSchema,
    startingMorale: percentSchema,
    startingCondition: percentSchema,
    attributes: meanStdev,
    hidden: meanStdev,
    defaultOccupation: idSchema,
    defaultIdeology: ideologySchema,
    personalLife: z.object({ partnerSatisfaction: percentSchema, familyPressure: percentSchema }),
  }),
  /** Points of physical condition that come back every day, up to 100 (not during an injury). */
  conditionPerDay: z.number().min(0),
  /** Condition an injury takes: `perDay` for every day out, never less than `min` (sim/career/condition.ts). */
  injuryCondition: z.object({ perDay: z.number().min(0), min: percentSchema }),
  /** Availability for a match slot = occupation.availability[slot] - familyPressure * factor. */
  familyPressureAvailabilityFactor: z.number().min(0),
  /**
   * Partner of the protagonist (sez. 9.3, sim/career/partner.ts). Satisfaction 0-100 is how much the partner
   * puts up with the curva; nothing below applies to a single protagonist.
   *   each match of the followed club: match.home / match.away when he goes, match.free when he does not
   *     (nothing with the obbligo di firma: that day is taken all the same)
   *   trouble: strain.arrest, strain.daspo, strain.jobLost, strain[outcome of his trial]; a conviction brings
   *     its DASPO too, so both count
   *   week end:  += (normal - satisfaction) * weeklyReturn
   *   month end: from support.from up, morale += support.morale while it is below support.upTo;
   *     under burden.below, morale += burden.morale
   * Meeting somebody, the crisis, the breakup and the wedding are events (data/events/partner-life.json).
   */
  partner: z.object({
    /** Youngest age for a partner, in the new game form and in the events. */
    minAge: z.number().int().min(18),
    /** A couple chosen in the new game form has been together this long. */
    togetherDays: z.number().int().min(0),
    /** Satisfaction of a couple born during the career; at the start of one: protagonist.personalLife. */
    newSatisfaction: percentSchema,
    /** Added on the wedding day. */
    weddingSatisfaction: z.number(),
    normal: percentSchema,
    weeklyReturn: z.number().min(0).max(1),
    match: z.object({ home: z.number(), away: z.number(), free: z.number() }),
    strain: z.object({
      arrest: z.number(),
      daspo: z.number(),
      jobLost: z.number(),
      dismissed: z.number(),
      acquitted: z.number(),
      fined: z.number(),
      convicted: z.number(),
    }),
    support: z.object({ from: percentSchema, morale: z.number(), upTo: percentSchema }),
    burden: z.object({ below: percentSchema, morale: z.number() }),
  }),
  occupations: z.record(idSchema, occupationSchema),
  /** Matches against the working week (sim/career/work.ts). */
  work: z.strictObject({
    /** Hours: busy before kick-off, at home too, from kick-off to leaving the ground, at most on the way; km/h as the crow flies. */
    match: z.strictObject({ arriveBefore: z.number().int().min(0), lasts: z.number().int().min(0), maxJourney: z.number().int().min(0), speedKmh: z.number().positive() }),
    /**
     * P(yes) = clamp(base + standing * standing/100 - perGranted * leaves of the season, min, max).
     * aheadDays: how long before he can ask. deniedFactor: on absencePenalty when he goes after a no.
     */
    leave: z.strictObject({
      base: z.number(),
      standing: z.number(),
      perGranted: z.number().min(0),
      min: z.number().min(0).max(1),
      max: z.number().min(0).max(1),
      aheadDays: z.number().int().min(1),
      deniedFactor: z.number().min(1),
    }),
  }),
  /** sez. 9.2: score = sum(weight_i * term_i), every term normalized to 0-100. */
  candidacy: z.object({
    weights: z.object({
      respect: z.number().min(0),
      attributes: z.number().min(0),
      seniority: z.number().min(0),
      relation: z.number().min(0),
      attendance: z.number().min(0),
    }),
    seniorityCapYears: z.number().positive(),
    attendanceCap: z.number().positive(),
    /** Minimum score per role level 0-5. */
    thresholdByLevel: byLevel(z.number()),
    /** +/- uniform noise of the decider's judgement. */
    noise: z.number().min(0),
    /** Applications are evaluated at the first week end after this many days. */
    evaluationDelayDays: z.number().int().min(0),
    /** A term of the score under this is among what he lacks (sim/career/verdict.ts). */
    weakBelow: z.number().min(0).max(100),
    reapplyCooldownDays: z.number().int().min(0),
    /** Highest role level the protagonist can apply for (M2: 1, M3: 5). */
    maxApplicableLevel: z.number().int().min(0).max(5),
  }),
  /**
   * sez. 9.2 votes (sim/career/votes.ts). Who decides a role of level L:
   * bodyByLevel[L] = 'supervisor' (single NPC decider), 'board' (direttivo) or
   * 'assembly' (every member). Curva roles (role scope 'curva') are voted by the
   * leaders of the curva's groups.
   * Voter utility for candidate c (each term ~0-1):
   *   score * candidacyScore/100 + relation * rel(voter,c)/100 + faction * factionTerm
   *   - ideology * friction(voter, c) + U(-noise, noise)
   * factionTerm: +1 same faction, -1 c belongs to another faction, 0 otherwise.
   * Single candidate: yes if utility >= singleCandidateBar.
   */
  votes: z.object({
    bodyByLevel: byLevel(z.enum(['supervisor', 'board', 'assembly'])),
    weights: z.object({
      score: z.number().min(0),
      relation: z.number().min(0),
      faction: z.number().min(0),
      ideology: z.number().min(0),
      /** Trust earned with the tasks (protagonist only). */
      trust: z.number().min(0),
    }),
    noise: z.number().min(0),
    /** Ballot weights: the leader's vote, historic figures (sez. 10 "figure storiche"). */
    leaderWeight: z.number().min(0),
    historicWeight: z.number().min(0),
    /** NPC competitors added to a protagonist candidacy decided by vote. */
    competitors: z.number().int().min(0),
    singleCandidateBar: z.number(),
    /** Share of the cast weight needed to win (plurality among several candidates if none reaches it). */
    majority: z.number().min(0).max(1),
  }),
  /** M10: vote of no confidence called by the protagonist (sim/career/motion.ts). */
  motion: z.strictObject({
    minLevel: z.number().int().min(1),
    /** Days from the call to the event of the week before, and to the vote. */
    weekAfterDays: z.number().int().min(1),
    voteAfterDays: z.number().int().min(2),
    /** Taken off what every voter thinks of him: with two alike, they keep the leader they have. */
    incumbent: z.number().min(0),
    /** Expected share of the assembly from which it is a medium, or a high chance. */
    chances: z.strictObject({ medium: z.number().min(0).max(1), high: z.number().min(0).max(1) }),
    /** From this chance on, a voter is shown as with him (and, below its opposite, against him); how many are shown. */
    sure: z.number().min(0.5).max(1),
    shown: z.number().int().min(1),
    /** At once, with the leader. */
    called: z.strictObject({ relation: z.number().max(0) }),
    won: motionOutcomeSchema,
    lost: motionOutcomeSchema,
  }),
  /** NPC deciders propose the protagonist for a vacant role (sim/career/proposals.ts). */
  proposals: z.object({
    chancePerMonth: z.number().min(0).max(1),
    /** Score must exceed the role threshold by this margin. */
    scoreMargin: z.number(),
    expiryDays: z.number().int().min(1),
    /** Highest level an NPC can propose the protagonist for (higher levels: own candidacy). */
    maxLevel: z.number().int().min(1).max(5),
  }),
  /** Demotions and expulsions (sim/career/discipline.ts). */
  discipline: z.object({
    /** world.flags[MISCONDUCT_FLAG] decays by this much at month end. */
    misconductDecayPerMonth: z.number().min(0),
    demotion: z.object({
      chancePerMonth: z.number().min(0).max(1),
      /** Respect below role.requires.minRespect - respectMargin is a strike. */
      respectMargin: z.number().min(0),
      /** Failed + ignored tasks in the recent history that count as a strike. */
      failedTasks: z.number().int().min(1),
      /** Relation with the role's supervisor below this is a strike. */
      supervisorRelationBelow: z.number(),
      /** Strikes needed to risk a demotion. */
      minStrikes: z.number().int().min(1),
    }),
    expulsion: z.object({
      /** Misconduct level that opens an expulsion vote. */
      misconductAt: z.number().positive(),
      /** Or: relation with the leader below this... */
      leaderRelationBelow: z.number(),
      /** ...together with respect below this. */
      respectBelow: z.number(),
      /** Utility of "expel" for a voter: misconduct * m/misconductAt - relation * rel/100 + noise >= bar. */
      weights: z.object({ misconduct: z.number().min(0), relation: z.number().min(0) }),
      bar: z.number(),
    }),
  }),
  level0: z.object({
    curvaFanMinCurvaMatches: z.number().int().min(0),
    sympathizerMinHubVisits: z.number().int().min(0),
    sympathizerMinContactRelation: z.number(),
  }),
  seasonTicket: z.object({
    priceByTier: z.array(z.number().min(0)).min(1),
    months: z.array(z.number().int()),
  }),
  matchTicket: z.object({
    homePriceByTier: z.array(z.number().min(0)).min(1),
    awayBase: z.number().min(0),
    awayPerKm: z.number().min(0),
  }),
  standPositions: z.record(idSchema, standPositionSchema),
  defaultStandPosition: idSchema,
  /** Every month the respect of the protagonist over `above` loses (respect - above) * rate; under it nothing fades. */
  respectDrift: z.object({ above: z.number().min(0).max(100), rate: z.number().min(0).max(1) }),
  attendance: z.object({
    awayRespectBonus: z.number(),
    membersMet: minMax,
    morale: z.object({ win: z.number(), draw: z.number(), loss: z.number() }),
    absentMorale: z.object({ win: z.number(), draw: z.number(), loss: z.number() }),
  }),
  hub: z.object({
    cost: z.number().min(0),
    membersMet: minMax,
    relationGain: minMax,
    practice: practiceMap,
  }),
  tasks: z.object({
    assignChancePerDay: z.number().min(0).max(1),
    maxActive: z.number().int().min(0),
    ignoredPenalty: z.object({ respect: z.number(), relation: z.number() }),
    declinePenalty: z.object({ respect: z.number(), relation: z.number() }),
    historyLimit: z.number().int().min(0),
    /** How much who gives the tasks counts on him, 0-100 (sim/career/trust.ts). candidacy: points of score at full trust. */
    trust: z.object({
      start: z.number().min(0).max(100),
      success: z.number(),
      failure: z.number(),
      ignored: z.number(),
      declined: z.number(),
      levels: z.object({ none: z.number(), some: z.number(), full: z.number() }),
      candidacy: z.number().min(0),
    }),
    /** An important assignment: who gets it, and how much more its respect and relations weigh. */
    stakes: z.object({ minTrust: z.number(), minStreak: z.number().int().min(0), factor: z.number().min(1) }),
    /** Weight of the tasks marked important at full trust, and how often who has no trust is asked. */
    assign: z.object({ important: z.number().min(0), distrust: z.number().min(0).max(1) }),
  }),
  growth: z.object({
    /** xp needed for +1 = base + perPoint * current value. */
    xpPerPoint: z.object({ base: z.number().positive(), perPoint: z.number().min(0) }),
    /** First entry whose maxAge >= age applies; the last one should have a high maxAge. */
    ageFactors: z.array(z.object({ maxAge: z.number(), factor: z.number().min(0) })).min(1),
    /** Weekly xp to each key attribute of the primary role. */
    dutyPracticePerWeek: z.number().min(0),
  }),
});

/* ------------------------------------------------------------------ members */

export const membersBalanceSchema = z.object({
  attributes: z.object({
    mean: z.number(),
    stdev: z.number().min(0),
    /** Added to the key attributes of the member's roles. */
    roleKeyBonus: z.number(),
    /** Added to every attribute per role level. */
    levelBonus: z.number(),
  }),
  hidden: meanStdev,
  ageByLevel: byLevel(minMax),
  respectByLevel: byLevel(percentSchema),
  respectNoise: z.number().min(0),
  /**
   * Respect earned with the years by an NPC (sim/members/system.ts), upwards only. Every month it covers
   * `monthlyRate` of the distance from respectByLevel[level] + perYear * min(maxYears, years in the group).
   * monthlyRate 0: off. The protagonist earns his with what he does. What discipline or a bad day takes away comes
   * back the same way, in months: a place in the group is not lost for one mistake.
   */
  seniority: z.object({
    perYear: z.number().min(0),
    maxYears: z.number().min(0),
    monthlyRate: z.number().min(0).max(1),
  }),
  femaleShare: z.number().min(0).max(1),
  /** Weekly, an NPC below baseline regains weeklyRecovery of the distance (sim/members/system.ts). */
  morale: z.object({ baseline: percentSchema, weeklyRecovery: z.number().min(0).max(1) }),
  /** Initial relation protagonist <-> each NPC. */
  startingRelation: meanStdev,
  startingMorale: percentSchema,
  /**
   * Sparse social graph (sim/members/relations.ts). Weekly, every edge moves
   * towards 0 by (decayPerWeek + decayRate * |value|) * factor (factor 1, labelled
   * edges labelledDecayFactor, grudges grudgeDecayFactor); unlabelled edges with
   * |value| < pruneBelow are removed. The proportional part gives an equilibrium:
   * pairs that meet often stay close, the others fade.
   */
  relations: z.object({
    decayPerWeek: z.number().min(0),
    decayRate: z.number().min(0).max(1),
    labelledDecayFactor: z.number().min(0),
    grudgeDecayFactor: z.number().min(0),
    pruneBelow: z.number().min(0),
    /** Monthly label refresh; a label is dropped when the value leaves its band by `hysteresis`. */
    labels: z.object({
      friendshipAt: z.number(),
      rivalryAt: z.number(),
      /** Grudges come from events/clashes (setRelationLabel) or very low relations. */
      grudgeAt: z.number(),
      mentorAt: z.number(),
      mentorMinAgeGap: z.number().min(0),
      mentorMinLevelGap: z.number().int().min(0),
      hysteresis: z.number().min(0),
    }),
    /**
     * Monthly social contact inside a group: each member meets perMember groupmates,
     * chosen with weight 1 + max(0, relation) / preference (friends meet more often).
     */
    interactions: z.object({
      perMember: z.number().int().min(0),
      preference: z.number().positive(),
      gain: minMax,
      /** p(conflict) = conflictBase + (aggressionA + aggressionB - 20) * conflictPerPoint. */
      conflictBase: z.number().min(0),
      conflictPerPoint: z.number().min(0),
      loss: minMax,
    }),
  }),
  /**
   * Attachment to the group (MemberStatus.attachment, "fedeltà" of sez. 14.1), 0-100.
   * Start: base + loyalty * fromLoyalty. Moves towards `target` by recoveryPerMonth;
   * below leaveBelow the member may quit (leaveChancePerMonth).
   */
  attachment: z.object({
    base: z.number(),
    fromLoyalty: z.number().min(0),
    target: percentSchema,
    recoveryPerMonth: z.number().min(0),
    leaveBelow: percentSchema,
    leaveChancePerMonth: z.number().min(0).max(1),
  }),
  /**
   * Aging (sez. 10): at season end, for each rule and each key, chance =
   * chance + chancePerYear * (age - fromAge) when fromAge <= age <= toAge; apply delta.
   */
  aging: z.object({
    rules: z.array(
      z.object({
        keys: z.array(attributeKeySchema).min(1),
        fromAge: z.number().int(),
        toAge: z.number().int(),
        chance: z.number().min(0).max(1),
        chancePerYear: z.number().min(0),
        delta: z.number().int(),
      }),
    ),
  }),
  /** NPC life events, monthly per member (sim/members/life.ts). */
  life: z.object({
    events: z.record(
      z.enum(LIFE_EVENT_KINDS),
      z.object({
        chancePerMonth: z.number().min(0).max(1),
        age: minMax,
        availability: z.number(),
        morale: z.number(),
        attachment: z.number(),
        /** Chance the event makes the member quit the group. */
        leaveChance: z.number().min(0).max(1),
        /** Only illness: days unavailable. */
        durationDays: minMax.optional(),
      }),
    ),
    availabilityRecoveryPerMonth: z.number().min(0),
  }),
  /**
   * Retirement (season end): chance = baseChance + chancePerYear * (age - fromAge).
   * Retiring members with respect >= historic.minRespect and yearsInGroup >=
   * historic.minYears become historic figures (no roles, extra vote weight).
   * Historic figures fade out (leave) from fadeFromAge with fadeChance per season.
   */
  retirement: z.object({
    fromAge: z.number().int(),
    baseChance: z.number().min(0).max(1),
    chancePerYear: z.number().min(0),
    historic: z.object({ minRespect: percentSchema, minYears: z.number().min(0) }),
    fadeFromAge: z.number().int(),
    fadeChance: z.number().min(0).max(1),
  }),
  /** Season-end abandonment (sez. 8.2 June): chance = base + lowMorale + lowAttachment terms. */
  abandonment: z.object({
    baseChance: z.number().min(0).max(1),
    lowMoraleBelow: percentSchema,
    lowMoraleChance: z.number().min(0).max(1),
    lowAttachmentBelow: percentSchema,
    lowAttachmentChance: z.number().min(0).max(1),
  }),
  /** Former members are purged from world.members after this many season ends (if not referenced). */
  formerMembersRetentionSeasons: z.number().int().min(0),
  /** Frozen cards kept of who left the protagonist's group (sim/group/former.ts). */
  formerMembersKept: z.number().int().min(0),
  /**
   * The protagonist's knowledge of each member's hidden attributes (sim/members/knowledge.ts),
   * 0-100, gained monthly: sameGroup + |relation| * relationFactor (+ supervisorBonus).
   * A hidden key is exact from revealAt[key]; before, a range of width
   * round(maxRangeWidth * (1 - knowledge / revealAt[key])).
   */
  knowledge: z.object({
    sameGroup: z.number().min(0),
    relationFactor: z.number().min(0),
    supervisorBonus: z.number().min(0),
    revealAt: z.record(z.enum(HIDDEN_KEYS), z.number().min(1).max(100)),
    maxRangeWidth: z.number().int().min(0),
  }),
  /** Monthly implicit growth of NPCs: xp to each key attribute of their primary role. */
  npcPracticePerMonth: z.number().min(0),
  minimalGroup: z.object({
    composition: z.array(z.object({ role: idSchema, count: z.number().int().min(1) })).min(1),
    stats: z.object({
      respect: percentSchema,
      reputation: percentSchema,
      publicImage: percentSchema,
      cohesion: percentSchema,
      heat: percentSchema,
    }),
    foundedYearsAgo: minMax,
    hasHq: z.boolean(),
  }),
});

/* ------------------------------------------------------------------- events */

export const eventsBalanceSchema = z.object({
  pace: z.object({
    /** Chance that a random (non-forced) event fires in the morning / evening pass. */
    morningChance: z.number().min(0).max(1),
    eveningChance: z.number().min(0).max(1),
    /** Added to both chances on the followed club's matchdays. */
    matchdayBonus: z.number().min(0).max(1),
    maxRandomPerDay: z.number().int().min(0),
    maxForcedPerPass: z.number().int().min(0),
  }),
  /**
   * The random draw prefers what has been seen less: weight / (1 + perTime * times it has come out in this career),
   * where more than `maxTimes` count as that many: what answers a fact (a fine, a summons) must still come out in
   * the twentieth season. perTime 0: only the weights count. Fired in the last `recentDays`: weight x `recentFactor`
   * on top (never 0: with nothing else to tell, it can come out again).
   */
  novelty: z.object({
    perTime: z.number().min(0),
    maxTimes: z.number().int().min(0),
    recentDays: z.number().int().min(0),
    recentFactor: z.number().positive().max(1),
    /** A decision drawn again within staleDays comes out only with this chance: otherwise nothing happens. */
    staleDays: z.number().int().min(0),
    staleChance: z.number().min(0).max(1),
  }),
  /**
   * Quiet start: during the first N days of a career (days since career.startedOn)
   * the morning/evening passes fire only events with `allowEarly: true`.
   * Chained events and events triggered from code are never held back.
   */
  noEventsDays: z.number().int().min(0),
  defaultCooldownDays: z.number().int().min(0),
  /** No new decision event while this many are pending. */
  maxPendingDecisions: z.number().int().min(1),
  decisionExpiryDays: z.number().int().min(1),
  /** Attribute checks: p = 1 / (1 + exp(-slope * (avg + modifier - difficulty))), clamped. */
  check: z.object({
    slope: z.number().positive(),
    minChance: z.number().min(0).max(1),
    maxChance: z.number().min(0).max(1),
    /** xp given to every attribute of a check. */
    practiceXp: z.number().min(0),
    /** UI hint of a check's success chance: >= high -> 'high', >= medium -> 'medium', else 'low'. */
    hintThresholds: z.object({ medium: z.number().min(0).max(1), high: z.number().min(0).max(1) }),
  }),
});

/* --------------------------------------------------------------------- text */

export const textBalanceSchema = z.object({
  /** Last N variants of a key that are not picked again (capped at variants - 1). */
  antiRepetitionMemory: z.number().int().min(0),
  maxNews: z.number().int().min(10),
});

/* ----------------------------------------------------------------- ideology */

/**
 * sez. 14.1 (sim/ideology). SYMMETRY: every number here applies to distance and
 * intensity only, never to a side of the axis. Positions: far_left -2 ... far_right +2.
 *   friction(member, group) = distance/4 * (groupIntensityWeight * Ig + memberIntensityWeight * Im) / 100
 */
export const ideologyBalanceSchema = z.object({
  /** Accumulated shift needed to move a member's axis by one step. */
  axisShiftThreshold: z.number().positive(),
  friction: z.object({ groupIntensityWeight: z.number().min(0), memberIntensityWeight: z.number().min(0) }),
  /** Monthly effects of friction (sim/ideology/effects.ts). */
  monthly: z.object({
    /** Morale lost per month at friction 1. */
    morale: z.number().min(0),
    /** Attachment lost per month at friction 1. */
    attachment: z.number().min(0),
    /**
     * Existing relations between two members of a group, per month:
     * dist >= minDistance: -distancePenalty * dist/4 * Ia*Ib/10^4; dist 0: +affinity * Ia*Ib/10^4.
     */
    distancePenalty: z.number().min(0),
    affinity: z.number().min(0),
    minDistance: z.number().int().min(1).max(4),
  }),
  /**
   * Group ideology (sim/ideology/group.ts): target = influence-weighted mean of the
   * members' positions (weighted also by intensity) and intensities; the stored value
   * moves towards it: new = old * historyWeight + target * (1 - historyWeight) + push.
   */
  derivation: z.object({ historyWeight: z.number().min(0).max(1) }),
  /** Social influence: members drift towards their group (drift points per month at full gap). */
  conformity: z.object({
    driftPerMonth: z.number().min(0),
    /** The protagonist changes more slowly (sez. 14.1: never with one click). */
    protagonistFactor: z.number().min(0),
    /** Share of the intensity gap closed per month. */
    intensityPull: z.number().min(0).max(1),
  }),
  /** The leader pushes the group's line (pushGroupIdeology). */
  push: z.object({
    /** Max |position| shift and |intensity| shift of one push. */
    maxStep: z.number().positive(),
    maxIntensityStep: z.number().positive(),
    /** Share of the push bias lost each month. */
    decayPerMonth: z.number().min(0).max(1),
    /** Immediate attachment/morale loss of members moved further away, at friction 1. */
    attachmentHit: z.number().min(0),
    moraleHit: z.number().min(0),
    cooldownDays: z.number().int().min(0),
  }),
  /** Ideology of generated/recruited members around a lean (generateNpcMember, recruitment). */
  members: z.object({
    positionStdev: z.number().min(0),
    intensityStdev: z.number().min(0),
    /** Default lean when none is given (apolitical position 0). */
    defaultIntensity: percentSchema,
  }),
});

export type CareerBalance = z.infer<typeof careerBalanceSchema>;
export type Occupation = z.infer<typeof occupationSchema>;
export type StandPosition = z.infer<typeof standPositionSchema>;
export type MembersBalance = z.infer<typeof membersBalanceSchema>;
export type EventsBalance = z.infer<typeof eventsBalanceSchema>;
export type TextBalance = z.infer<typeof textBalanceSchema>;
export type IdeologyBalance = z.infer<typeof ideologyBalanceSchema>;
