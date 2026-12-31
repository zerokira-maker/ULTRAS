import { z } from 'zod';
import { percentSchema } from './common';

/**
 * balance/group.json (M3): group life (sim/group) and the curva (sim/curva).
 * Every formula is documented here and in the header of the module that uses it.
 */

const minMax = z
  .object({ min: z.number(), max: z.number() })
  .refine((r) => r.max >= r.min, { message: 'max must be >= min' });

const groupStatsSchema = z.object({
  respect: percentSchema,
  reputation: percentSchema,
  publicImage: percentSchema,
  cohesion: percentSchema,
  heat: percentSchema,
});


const intRange = minMax.refine((r) => Number.isInteger(r.min) && Number.isInteger(r.max), {
  message: 'integer range',
});

/** Generation of the followed curva and of the aggregate fanbases (sim/curva/generate.ts). */
const generationSchema = z.object({
  followed: z.object({
    /** Total groups of the followed curva (historic groups of the club count first, up to max). */
    groupCount: intRange,
    /** Detailed members of the hegemon group (the protagonist's) and of the other groups. */
    hegemonMembers: intRange,
    otherMembers: intRange,
    /** Card holders without a Member record. */
    hegemonBaseMembers: intRange,
    otherBaseMembers: intRange,
    foundedYearsAgo: intRange,
    hegemonRespect: minMax,
    otherRespect: minMax,
    reputation: minMax,
    publicImage: minMax,
    cohesion: minMax,
    heat: minMax,
    /** Treasury of the non-hegemon groups (the hegemon starts with economy.startingTreasury). */
    otherTreasury: minMax,
    /** Share of the role capacity filled at generation, by role level (index = level, 0 unused). */
    roleFill: z.array(z.number().min(0).max(1)).length(6),
    /** Share of the non-role members that are active members (rest: card holders). */
    activeMemberShare: z.number().min(0).max(1),
    /** Headquarters weights: none / garage / small / full for the hegemon and the others. */
    hqWeights: z.object({
      hegemon: z.array(z.number().min(0)).length(4),
      other: z.array(z.number().min(0)).length(4),
    }),
    /** Max groups of the followed curva, whatever the dice or the historic groups say. */
    maxGroups: z.number().int().min(1),
    /** Chance that a non-hegemon group wears the club colours in the club order (else swapped). */
    normalColorsChance: z.number().min(0).max(1),
    /**
     * Seniority of a role holder: years = U(level * a, level * b + c), capped by the group age;
     * joined on = years * 365 days ago minus U(0, joinJitterDays).
     */
    seniority: z.object({
      perLevelMin: z.number(),
      perLevelMax: z.number(),
      extra: z.number(),
      joinJitterDays: z.number().int().min(0),
    }),
  }),
  /**
   * Political lean of a generated group: position -2..2 drawn from `positionWeights`
   * (index 0 = far_left ... 4 = far_right; MUST be a palindrome: no side is favoured, sez. 14.1),
   * intensity ~ N(mean, stdev) clamped to 0-100, independent of the side.
   */
  ideology: z
    .object({
      positionWeights: z.array(z.number().min(0)).length(5),
      intensityMean: z.number(),
      intensityStdev: z.number().min(0),
    })
    .refine((o) => o.positionWeights.every((w, i) => w === o.positionWeights[4 - i]), {
      message: 'positionWeights must be symmetric',
    }),
  /**
   * Initial relations between members of a detailed group: each member gets `perMember`
   * edges with random group mates, value ~ N(mean, stdev); the board members (level >= 4)
   * form a clique with mean boardMean.
   */
  relations: z.object({
    perMember: z.number().min(0),
    mean: z.number(),
    stdev: z.number().min(0),
    boardMean: z.number(),
    boardStdev: z.number().min(0),
  }),
  /** Non-followed clubs: 2-6 aggregate groups, size scaled by club strength (0-100). */
  aggregate: z.object({
    groupCount: intRange,
    /** Total size of the whole curva = U(min, max) * (sizeStrengthBase + strength / 100). */
    curvaSize: intRange,
    sizeStrengthBase: z.number().min(0),
    /** Smallest detailed size of an aggregate group. */
    minGroupSize: z.number().int().min(1),
    /** Non-lead groups split the remainder with weights = weightFloor + U(0,1). */
    weightFloor: z.number().min(0),
    /** The largest group takes this share, the rest split the remainder with random weights. */
    leadShare: minMax,
    foundedYearsAgo: intRange,
    respect: minMax,
    reputation: minMax,
    publicImage: minMax,
    cohesion: minMax,
    heat: minMax,
    leadRespectBonus: z.number().min(0),
  }),
});

/**
 * Commands of the protagonist as leader (sez. 9.1): minimum role level per action.
 * Penalties are applied to the target member (discipline) or the group.
 */
const commandsSchema = z.object({
  /** Propose an appointment: level >= minLevel, target role level <= own level - 1 (and <= maxTargetLevel). */
  proposeAppointment: z.object({
    minLevel: z.number().int().min(0).max(5),
    maxTargetLevel: z.number().int().min(1).max(5),
    /** Days between two motions of the protagonist (the noisy vote cannot be brute-forced). */
    cooldownDays: z.number().int().min(0),
    /** Relation gain with the proposed member. */
    relationGain: z.number(),
  }),
  /** Direct assignment/removal without a vote. */
  directAppointment: z.object({
    minLevel: z.number().int().min(0).max(5),
    maxTargetLevel: z.number().int().min(1).max(5),
    /** Relation gain with the appointed member / loss with the removed one. */
    relationGain: z.number(),
    relationLoss: z.number(),
  }),
  /** Line of the group (pushGroupIdeology). */
  setLine: z.object({ minLevel: z.number().int().min(0).max(5) }),
  discipline: z.object({
    /** Min level per action; the target must have a lower level than the actor. */
    minLevel: z.object({
      warn: z.number().int(),
      suspend: z.number().int(),
      demote: z.number().int(),
      expel: z.number().int(),
    }),
    warn: z.object({ respect: z.number(), morale: z.number(), relation: z.number() }),
    suspend: z.object({
      days: z.number().int().min(1),
      respect: z.number(),
      morale: z.number(),
      attachment: z.number(),
      relation: z.number(),
    }),
    demote: z.object({ respect: z.number(), morale: z.number(), relation: z.number() }),
    expel: z.object({ misconduct: z.number().min(0), respectHit: z.number(), cohesionHit: z.number() }),
    /** Hit to the actor's respect when a disciplinary action is felt as unjust by the group. */
    unjustRelation: z.number(),
  }),
});

const demandKind = z.enum(['calm', 'bold', 'voice', 'funds']);
const demandSide = z.object({ faction: z.number(), leader: z.number(), push: z.number() });
/** share: how much of what was asked is given. others: mood of the other factions. */
const demandAnswer = z.object({ mood: z.number(), relation: z.number(), morale: z.number(), others: z.number(), share: z.number().min(0).max(1) });
const demandEffect = z.object({ respect: z.number(), heat: z.number(), publicImage: z.number(), cohesion: z.number() });

export const groupBalanceSchema = z.object({
  /** Decision A: only the followed curva has Member records, with these caps (extra recruits -> baseMembers). */
  /** Group bus messages: minimum role level / respect worth a message. */
  messages: z.object({
    notableLevel: z.number().int().min(0),
    notableRespect: z.number().min(0),
    /** Days a freed seat waits for the protagonist when the message offers it to him. */
    vacancyHoldDays: z.number().int().min(0),
  }),
  size: z.object({
    maxDetailedMembers: z.object({
      protagonistGroup: z.number().int().min(5),
      otherGroups: z.number().int().min(5),
    }),
  }),
  /** Defaults of createGroup() (new, split or founded groups). */
  newGroup: z.object({
    stats: groupStatsSchema,
    treasury: z.number().min(0),
    legalFund: z.number().min(0),
  }),
  /**
   * Influence of a member inside the group (factions, group ideology, ballots):
   *   (respect + 1) * (1 + levelWeight * level) * (historic ? historicFactor : 1)
   */
  influence: z.object({ levelWeight: z.number().min(0), historicFactor: z.number().min(0) }),
  /**
   * Factions (sez. 11), recomputed MONTHLY by deterministic label propagation over
   * the affinity graph of a group:
   *   affinity(a,b) = relation(a,b) * relationWeight
   *                 + ageWeight * max(0, 1 - |ageA - ageB| / ageScale)
   *                 + ideologyWeight * (1 - distance/4) * min(Ia, Ib) / 100
   * Edges with affinity >= edgeThreshold link members; clusters >= minSize become factions.
   * A faction keeps its id when it overlaps an old one by >= keepIdOverlap (Jaccard).
   */
  factions: z.object({
    minSize: z.number().int().min(2),
    edgeThreshold: z.number(),
    relationWeight: z.number().min(0),
    ageWeight: z.number().min(0),
    ageScale: z.number().positive(),
    ideologyWeight: z.number().min(0),
    iterations: z.number().int().min(1),
    keepIdOverlap: z.number().min(0).max(1),
    /** Kind (label faction.kind.<kind>): mean age >= oldGuardMinAge, <= youthMaxAge, ideology distance from group >= ideologicalMinDistance. */
    kinds: z.object({
      oldGuardMinAge: z.number(),
      youthMaxAge: z.number(),
      ideologicalMinDistance: z.number().min(0),
    }),
    /**
     * Tension between two factions (0-100):
     *   crossRelation * max(0, -meanCrossRelation) + ideology * distance/4 * Ia*Ib/10^4 * 100
     * scaled by balance = 1 - |strengthA - strengthB| / (strengthA + strengthB) as
     *   tension * ((1 - balanceWeight) + balanceWeight * balance).
     * Group tension = max pairwise tension.
     */
    tension: z.object({
      crossRelation: z.number().min(0),
      ideology: z.number().min(0),
      balanceWeight: z.number().min(0).max(1),
    }),
  }),
  /**
   * Cohesion (sez. 11), monthly. Terms 0-100:
   *   relations = 50 + meanInternalRelation * 50 / relationScale (clamped)
   *   results   = followed club points per game over the last resultsWindow league matches / 3 * 100 (50 if none)
   *   morale    = mean member morale
   *   factions  = 100 - faction tension
   *   ideology  = 100 - mean member friction * 100
   * target = sum(weight * term) / sum(weights); cohesion += (target - cohesion) * inertia.
   */
  cohesion: z.object({
    weights: z.object({
      relations: z.number().min(0),
      results: z.number().min(0),
      morale: z.number().min(0),
      factions: z.number().min(0),
      ideology: z.number().min(0),
    }),
    relationScale: z.number().positive(),
    resultsWindow: z.number().int().min(1),
    /** Value of a term with no data (no members, no league matches yet). */
    neutral: percentSchema,
    inertia: z.number().min(0).max(1),
  }),
  /**
   * Splits (sez. 9.2, 11, 13). Monthly per group: the strongest faction without the
   * leader may split when strength >= minFactionStrength, cohesion <= maxCohesion,
   * tension >= minTension, group size >= minGroupSize and no split in cooldownDays.
   * p = baseChance * (1 + (maxCohesion - cohesion) / maxCohesion).
   * Each faction member follows unless relation(member, leader) > relation(member, factionLeader) + followMargin.
   */
  /** What the factions ask of who leads the group, and how they take the answer (sim/group/demands.ts). */
  demands: z.object({
    minStrength: z.number().min(0).max(1),
    chancePerMonth: z.number().min(0).max(1),
    cooldownDays: z.number().int().min(0),
    answerDays: z.number().int().min(1),
    minTreasury: z.number().min(0),
    funds: z.object({ share: z.number().min(0).max(1), max: z.number().min(0) }),
    kindsOf: z.object({
      oldGuard: z.array(demandKind).min(1),
      youth: z.array(demandKind).min(1),
      ideological: z.array(demandKind).min(1),
      circle: z.array(demandKind).min(1),
    }),
    /** Mood (-3..3) from which a faction is unhappy, and at war with the leader. */
    moods: z.object({ bad: z.number().max(0), worst: z.number().max(0) }),
    /** Per point of mood, every month; fade: how much it goes back. */
    monthly: z.object({ morale: z.number(), relation: z.number(), fade: z.number().min(0) }),
    side: z.object({ back: demandSide, stay: demandSide, against: demandSide }),
    leader: z.object({ base: z.number(), strength: z.number(), relation: z.number(), noise: z.number().min(0), accept: z.number(), half: z.number() }),
    answers: z.object({ accept: demandAnswer, half: demandAnswer, refuse: demandAnswer }),
    effects: z.object({ calm: demandEffect, bold: demandEffect, voice: demandEffect, funds: demandEffect }),
    clash: z.object({ won: z.number(), backedOff: z.number(), arrests: z.number().int().min(1), arrested: z.number() }),
    /** Chance of a split x (1 + this) for every point of bad mood. */
    splitWeight: z.number().min(0),
  }),
  split: z.object({
    minFactionStrength: z.number().min(0).max(1),
    maxCohesion: percentSchema,
    minTension: percentSchema,
    minGroupSize: z.number().int().min(2),
    baseChance: z.number().min(0).max(1),
    cooldownDays: z.number().int().min(0),
    followMargin: z.number(),
    /** Share of the parent's respect / reputation the new group starts with. */
    respectShare: z.number().min(0).max(1),
    /** Share of the group (founder included) that walks out in a split announced by an event. */
    followerShare: z.object({ min: z.number().min(0).max(1), max: z.number().min(0).max(1) }),
    /** Days the protagonist has to answer a split offer. */
    offerExpiryDays: z.number().int().min(1),
  }),
  /**
   * July membership campaign (sez. 8.2), at the end of `month`:
   *   candidates = round(base + respect * respectFactor + reputation * reputationFactor
   *                + publicImage * imageFactor + U(-noise, noise))
   * Each candidate (ideology drawn around the group) joins with
   *   p = 1 - ideologyReject * friction(candidate, group); detailed if below the cap,
   *   otherwise baseMembers += 1. baseMembers also changes by baseMembersDrift * (respect - 50) / 50.
   */
  recruitment: z.object({
    month: z.number().int().min(1).max(12),
    base: z.number(),
    respectFactor: z.number().min(0),
    reputationFactor: z.number().min(0),
    imageFactor: z.number().min(0),
    noise: z.number().min(0),
    ideologyReject: z.number().min(0).max(1),
    baseMembersDrift: z.number().min(0),
    /** Recruits' age range and the share drawn "more extreme" than the group (else towards the centre). */
    age: minMax,
    extremeShare: z.number().min(0).max(1),
  }),
  /**
   * June assembly (sez. 8.2): leader confirmation and renewal of offices.
   * approval = 50 + mean relation(member, leader) / 2, influence-weighted.
   * approval < reviewBelow -> the best challenger runs against the leader (assembly vote).
   * Then vacancies are filled top-down (levels 5 -> 1) by NPC candidacies decided by the role's body.
   */
  assembly: z.object({
    reviewBelow: percentSchema,
    /** Approval when no member (other than the leader) has influence. */
    neutralApproval: percentSchema,
    /** Max vacancies filled per group and assembly (keeps the work bounded). */
    maxFills: z.number().int().min(0),
    /** Monthly fill of levels 1-2 vacancies outside the assembly. */
    monthlyFills: z.number().int().min(0),
  }),
  /**
   * Monthly drift of the group standing towards normality (sim/group/standing.ts):
   *   publicImage, clubRelation   value += (target - value) * rate; the club has a better or worse
   *                               opinion of a group with its public image (perImage)
   *   respect, reputation         only when value > above: value -= (value - above) * rate
   *   respectFloor                only when respect < below: respect += (below - respect) * rate
   * One decimal; a step is never smaller than 0.1, so rounding cannot stop a value on the way
   * (rate 0 = no drift).
   */
  drift: z.object({
    publicImage: z.object({ target: percentSchema, rate: z.number().min(0).max(1) }),
    /** Relation of the club with the group, -100..100; a relation never started is left alone. */
    clubRelation: z.object({
      target: z.number().min(-100).max(100),
      rate: z.number().min(0).max(1),
      /** The target moves by (public image - media.neutralImage) * perImage. */
      perImage: z.number().min(0),
    }),
    respect: z.object({ above: percentSchema, rate: z.number().min(0).max(1) }),
    reputation: z.object({ above: percentSchema, rate: z.number().min(0).max(1) }),
    respectFloor: z.object({ below: percentSchema, rate: z.number().min(0).max(1) }),
  }).refine((d) => d.respectFloor.below <= d.respect.above, 'respectFloor.below over respect.above'),
  generation: generationSchema,
  commands: commandsSchema,
  /** sez. 13: hegemony and relations between groups of the same curva (sim/curva). */
  curva: z.object({
    /** A challenger replaces the hegemon only with respect > hegemon respect + hegemonyMargin. */
    hegemonyMargin: z.number().min(0),
    /** Weight of a group leader in the curva vote = group respect / voteRespectDivisor. */
    voteRespectDivisor: z.number().positive(),
    /**
     * Relation value (-100..100) between two groups of a curva, monthly:
     *   target = base - ideology * distance/4 * Ia*Ib/10^4 * 100 - rivalry * closeness
     *   closeness = max(0, 1 - |respectA - respectB| / 30) * min(respectA, respectB) / 100
     *   value += (target - value) * rate
     * type: >= alliance -> alliance, >= coexistence -> coexistence, >= tension -> tension, else conflict.
     */
    relations: z.object({
      base: z.number(),
      ideology: z.number().min(0),
      rivalry: z.number().min(0),
      rate: z.number().min(0).max(1),
      /** Respect gap beyond which two groups are not rivals for the same space (closeness 0). */
      closenessRange: z.number().positive(),
      thresholds: z.object({ alliance: z.number(), coexistence: z.number(), tension: z.number() }),
      /**
       * Relation between a group and the one born from its split. With rivalryChance it
       * starts at `value` with a `grudge` that lowers the monthly target and fades by
       * grudgeDecay a month; otherwise it starts at calmValue.
       */
      afterSplit: z.object({
        rivalryChance: z.number().min(0).max(1),
        value: z.number().min(-100).max(100),
        grudge: z.number().min(0),
        grudgeDecay: z.number().positive(),
        calmValue: z.number().min(-100).max(100),
      }),
    }),
  }),
});

export type GroupBalance = z.infer<typeof groupBalanceSchema>;
