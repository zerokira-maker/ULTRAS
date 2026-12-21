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
}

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
