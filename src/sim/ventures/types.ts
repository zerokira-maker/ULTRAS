/** «Imprese»: the long stories he lives in his free evenings. Schema of a story: src/data/schemas/ventures.ts. */
import type { GameDate } from '@/core/date';
import type { ReplyHit, VentureId, VentureOutcome } from '@/data/schemas/ventures';

type ID = string;

/** A line of the notebook: venture.<id>.<key>. */
export interface VentureLine {
  on: GameDate;
  /** move: his. plan: what the adversary did. */
  kind: 'move' | 'plan' | 'twist' | 'legacy' | 'sacrifice';
  key: string;
  good: boolean;
  /** A move that failed once more: which of the texts for it, from 1. */
  again?: number;
}

/** An exchange of the finale: what he did, what came back. */
export interface FinaleLine {
  moveId: ID;
  how: 'ok' | 'ko' | 'wrong';
  /** Made before in this finale. */
  again?: true;
  reply: ID | null;
  hit: ReplyHit | null;
  /** Card lost to the reply. */
  lost: ID | null;
}

export interface FinaleRun {
  turn: number;
  minutes: number;
  /** 0-100 both. */
  progress: number;
  threat: number;
  /** Moves made, one entry each time. */
  used: ID[];
  log: FinaleLine[];
}

export interface VentureRun {
  id: VentureId;
  truth: ID;
  stage: 'offer' | 'running' | 'sacrifice' | 'finale';
  offeredOn: GameDate;
  /** Last day to say yes. */
  offerUntil: GameDate;
  startedOn: GameDate | null;
  /** Day of the finale. */
  endsOn: GameDate;
  /** The match it ends with, and the other fanbase. */
  matchId: ID | null;
  rivalId: ID | null;
  /** Name of the group that led it when the story came. */
  rivalGroup?: string;
  /** First day of this week of his, and its evenings. */
  weekOf: GameDate | null;
  evenings: { total: number; left: number };
  /** Moves made, by id: the last time and how it went. One that failed can be tried again. */
  moves: Record<ID, { on: GameDate; ok: boolean; tries: number }>;
  /** Cards, by id. lost: burned or given up. */
  cards: Record<ID, { on: GameDate; lost?: true }>;
  met: ID[];
  /** Steps of the plan that have come true. */
  plan: ID[];
  twisted: boolean;
  /** 0-100: how much the adversary is on his guard. */
  alarm: number;
  /** With a counter. goal: fixed when it starts. */
  count: number;
  goal: number;
  log: VentureLine[];
  sacrifice: ID | null;
  finale: FinaleRun | null;
}

export interface VentureRecord {
  id: VentureId;
  on: GameDate;
  /** refused, dropped: he would not, or stopped half way. */
  outcome: VentureOutcome | 'refused' | 'dropped';
  truth: ID | null;
  /** The other fanbase, where there was one. */
  rivalId: ID | null;
  rivalGroup?: string;
  /** What had to be gathered, where there was a counter. */
  goal?: number;
}

/** world.ventures. Absent until the system first looks at the game. */
export interface VenturesState {
  since: GameDate;
  active: VentureRun | null;
  /** Oldest first. */
  done: VentureRecord[];
  /** More people at the door of his group (sim/group/recruitment.ts), for good. */
  pull?: number;
  /** What the pull has gained in this season: it has a ceiling. */
  pullSeason?: { season: number; gained: number };
  /** Stories that wait for a match against an enemy, since when. */
  waiting?: Partial<Record<VentureId, GameDate>>;
  /** Campo Nord is gone since. */
  lostGround?: GameDate;
  /** Away match of «In casa loro»: the people he brings, read by the plan of the trip. */
  crowd?: { matchId: ID; people: number };
}
