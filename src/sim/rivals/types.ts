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
  /** Set when the episode changed the type of the relation. */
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

/** A friendly fanbase asks our people for help (sim/rivals/allyCall.ts). */
export interface AllyCall {
  /** Who asks, and the rival of theirs it is about. */
  friend: ID;
  opponent: ID;
  /** Group of our curva it was asked to. */
  groupId: ID;
  /** When they have to be there, how many of ours, what the trip costs the cash. */
  day: GameDate;
  numbers: number;
  cost: number;
  /** asked: no answer yet. promised: we said we would come. there: the fight is on. */
  stage: 'asked' | 'promised' | 'there';
  /** What the protagonist has been asked last: to decide, to advise the leader, to leave on the morning. */
  asked: 'leader' | 'advice' | 'day' | null;
  /** -1, 0 or 1: what he told the leader. */
  advice: number;
  /** He goes too (who decides always does). */
  joins: boolean;
}

/** world.diplomacy. Absent until the first motion or call. */
export interface DiplomacyState {
  motion: TieMotion | null;
  /** No new motion before this day. */
  nextMotionOn: GameDate | null;
  /** Fanbase -> no motion about it before this day. */
  restUntil: Record<ID, GameDate>;
  /** The call for help that is open. Absent in the older saves. */
  call?: AllyCall | null;
}

/** Our fanbase and a hostile one leave each other alone until a day (sim/rivals/truces.ts). */
export interface Truce {
  clubId: ID;
  /** Group of our curva that gave its word. */
  groupId: ID;
  since: GameDate;
  /** Last day. */
  until: GameDate;
  /** The leader has already been tempted. */
  tempted: boolean;
}

/** One waiting for an answer: ours (they asked) or theirs (we did). */
export interface TruceAsk {
  by: 'them' | 'us';
  clubId: ID;
  groupId: ID;
  askedOn: GameDate;
  /** us: day of their answer. */
  dueOn: GameDate;
  until: GameDate;
}

/** world.truces. Absent until the first one is asked. */
export interface TrucesState {
  active: Truce | null;
  ask: TruceAsk | null;
  /** brokenBy null: it came to its last day. */
  last: { clubId: ID; until: GameDate; endedOn: GameDate; brokenBy: 'us' | 'them' | null } | null;
  /** Start of the campaign during which they asked: once each. */
  askedIn: GameDate | null;
}

/** Shown moods and reasons: never the exact numbers (sez. 24). */
export type TieMood = 'low' | 'medium' | 'high';
export const TIE_FACTORS = ['bond', 'ideology', 'conflict', 'reputation', 'standing', 'negotiation', 'twins', 'honour'] as const;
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
