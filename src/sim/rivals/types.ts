/**
 * Relations between fanbases (sez. 14), stored sparse in world.rivalries
 * (key = pairKey(clubA, clubB), see sim/members/relations.ts pairKey).
 * Pairs not stored are read from the baseline (sim/rivals/relations.ts): they are written
 * only when something happens between the two fanbases or the seed lists them.
 */
import type { GameDate } from '@/core/date';
import type { RivalryEventKind } from '@/data/schemas/rivalsBalance';

type ID = string;

export type { RivalryEventKind };

/** Labels: rivalry.type.<type>. */
export const RIVALRY_TYPES = ['twinned', 'friendly', 'neutral', 'rival', 'hatred'] as const;
export type RivalryType = (typeof RIVALRY_TYPES)[number];

/** Labels: rivalry.event.<kind>. */
export interface RivalryHistoryEntry {
  date: GameDate;
  kind: RivalryEventKind;
  /** Change of value applied. */
  delta: number;
  /** Set when the episode changed the type of the relation (absent in older saves). */
  change?: { from: RivalryType; to: RivalryType };
}

/** twin: friendly -> twinned, if they accept. break: one step down, no answer needed. */
export type TieAction = 'twin' | 'break';

/** A motion on a tie of the followed fanbase (sim/rivals/diplomacy.ts). At most one at a time. */
export interface TieMotion {
  action: TieAction;
  /** The other fanbase. */
  clubId: ID;
  /** Group of our curva that carries it, and who proposed it. */
  groupId: ID;
  proposerId: ID;
  /** vote: waiting for the protagonist's ballot (event decision). answer: waiting for the other fanbase. */
  stage: 'vote' | 'answer';
  /** vote: last day for the ballot; answer: day of the answer. */
  dueOn: GameDate;
}

/** world.diplomacy. Absent in older saves and until the first motion. */
export interface DiplomacyState {
  motion: TieMotion | null;
  /** No new motion before this day. */
  nextMotionOn: GameDate | null;
  /** Fanbase -> no motion about it before this day. */
  restUntil: Record<ID, GameDate>;
}

/** Shown moods and reasons: never the exact numbers (sez. 24). */
export type TieMood = 'low' | 'medium' | 'high';
export const TIE_FACTORS = ['bond', 'ideology', 'conflict', 'reputation', 'standing', 'negotiation', 'twins'] as const;
export type TieFactorKey = (typeof TIE_FACTORS)[number];

export interface Rivalry {
  /** Club ids, a < b. */
  a: ID;
  b: ID;
  /** -100..100 */
  value: number;
  /** Long-term anchor the value drifts back to (seed or baseline, moved by events). */
  base: number;
  /** Derived from value (balance rivals.thresholds). */
  type: RivalryType;
  /** Newest last, at most balance rivals.maxHistory. */
  history: RivalryHistoryEntry[];
}
