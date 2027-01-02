/**
 * Curva and fanbases (sez. 13, 14), stored in world.fanbases (key = club id).
 *
 * Decision A (M3): the followed club's fanbase lists detailed groups (world.groups,
 * with Member records) in `groupIds`; every other club's fanbase holds AggregateGroup
 * entries only (no Member records) in `aggregateGroups`. Both kinds share id space
 * and are read uniformly through curvaGroups() (sim/curva/queries.ts).
 *
 * Generation (Sonnet, M3): sim/curva/generate.ts creates the followed curva (2-6
 * detailed groups) and the aggregate fanbases of the other clubs.
 */
import type { GameDate } from '@/core/date';
import type { CommonKind } from '@/data/schemas/curvaBalance';
import type { Ideology } from '@/data/schemas/people';
import type { HonourState } from '@/sim/group/honour';
import type { GroupStats } from '@/sim/group/types';

type ID = string;

/** A group without Member records (curvas of non-followed clubs). Ids: `agg-<n>` via newId. */
export interface AggregateGroup {
  id: ID;
  name: string;
  founded: number;
  colors: [string, string];
  /** Number of members (no records). */
  size: number;
  stats: GroupStats;
  ideology: Ideology;
  ideologyPosition: number;
  /** M5: false once its pezza was taken (sim/clashes). */
  bannerHeld: boolean;
  /** As for the detailed groups (sim/group/honour.ts). Missing = 50. */
  honour?: HonourState;
}

/** Labels: curva.relation.<type>. Derived from value by balance group.curva.relations.thresholds. */
export const CURVA_RELATION_TYPES = ['alliance', 'coexistence', 'tension', 'conflict'] as const;
export type CurvaRelationType = (typeof CURVA_RELATION_TYPES)[number];

export interface CurvaRelation {
  /** -100..100 */
  value: number;
  type: CurvaRelationType;
  /** Bitterness left by a split: lowers the monthly target until it fades. */
  grudge?: number;
  /** What the two groups did together (balance curva.bond): raises the monthly target until it fades. */
  bond?: number;
}

export interface Fanbase {
  clubId: ID;
  /** Detailed groups (world.groups). Non-empty only for the followed club. */
  groupIds: ID[];
  /** Groups without members (every other club). */
  aggregateGroups: AggregateGroup[];
  /** Group with the most respect (sim/curva/hegemony.ts); null = empty curva. */
  hegemonGroupId: ID | null;
  /** pairKey(groupA, groupB) -> relation (sim/curva/relations.ts). */
  groupRelations: Record<string, CurvaRelation>;
  /** Aggregates for rivals (sez. 14), refreshed monthly by the curva system. */
  aggregate: {
    /** Members of every group (detailed: records + baseMembers). */
    numbers: number;
    /** Size-weighted mean group respect. */
    respect: number;
    ideology: Ideology;
    ideologyPosition: number;
  };
}

/* ------------------------------------------------ life of the followed curva (M7) */

export const PHASE_KINDS = ['rise', 'steady', 'fall'] as const;
export type PhaseKind = (typeof PHASE_KINDS)[number];

/** Why a group rises or falls, read from the facts. Labels: curva.cause.<cause>. */
export const RISE_CAUSES = ['captain', 'youth', 'unity'] as const;
export const FALL_CAUSES = ['weakLeader', 'aging', 'quarrels'] as const;
export type PhaseCause = (typeof RISE_CAUSES)[number] | (typeof FALL_CAUSES)[number];

/** Phase an NPC group of the followed curva is going through (balance curva.phases). */
export interface CurvaPhase {
  kind: PhaseKind;
  /** null: steady. */
  cause: PhaseCause | null;
  since: GameDate;
  until: GameDate;
}

/** Respect and size of a group at a month end. */
export interface CurvaPoint {
  date: GameDate;
  respect: number;
  size: number;
}

/** Story of the curva, shown in its screen. Labels: curva.episode.<kind>. */
export const CURVA_EPISODES = [
  'hegemony',
  'born',
  'split',
  'merged',
  'dissolved',
  'common',
  'commonRejected',
  'mediated',
  'mediationFailed',
] as const;
export type CurvaEpisodeKind = (typeof CURVA_EPISODES)[number];

export interface CurvaEpisode {
  date: GameDate;
  kind: CurvaEpisodeKind;
  /** Names as they were that day: a group may not exist any more. */
  group: string;
  other?: string;
  /** common, commonRejected. */
  common?: CommonKind;
}

/** Decision of the whole curva for one match (balance curva.common). */
export interface CommonDecision {
  matchId: ID;
  kind: CommonKind;
  /** Group that proposed it. */
  groupId: ID;
  /** Member who proposed it. */
  proposerId: ID;
  /** 'vote': waiting for the protagonist's ballot, until dueOn. */
  stage: 'vote' | 'approved' | 'rejected';
  dueOn: GameDate;
  /** Groups that take part, the proposer's included. Empty until approved. */
  joined: ID[];
  /** Its consequences after the match were applied. */
  settled: boolean;
}

/** world.curva. */
export interface CurvaState {
  /** Group -> phase: the NPC groups of the followed curva. */
  phases: Record<ID, CurvaPhase>;
  /** Group -> month ends, newest last (balance curva.keep.points). */
  points: Record<ID, CurvaPoint[]>;
  /** Newest last (balance curva.keep.episodes). */
  story: CurvaEpisode[];
  common: CommonDecision | null;
  /** No new common decision of ours before this day. */
  nextCommonOn: GameDate | null;
  /** No new mediation before this day. */
  nextMediationOn: GameDate | null;
  /** pairKey -> no mediation between them before this day. */
  restUntil: Record<string, GameDate>;
  /** A small group asks to merge with the protagonist's: his answer as leader is due by dueOn. */
  mergeOffer: { groupId: ID; dueOn: GameDate } | null;
}

/** What the protagonist is in the curva: his word weighs differently (sez. 9.1, 13). */
export const CURVA_VOICES = ['capo', 'spokesperson', 'hegemon'] as const;
export type CurvaVoice = (typeof CURVA_VOICES)[number];

/** Shown odds: never the numbers (sez. 24). */
export type CurvaMood = 'low' | 'medium' | 'high';
