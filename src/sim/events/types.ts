/**
 * Event engine state (sez. 24), stored in world.events.
 * Effects stored here are copies of the JSON definitions (they survive content changes).
 */
import type { GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';
import type { Effect } from '@/data/schemas/events';

type ID = string;

/** Who/what an effect list refers to: bound actors (name -> member id) and text params. */
export interface EffectScope {
  actors: Record<string, ID>;
  params: TextParams;
  /** Source, for chained events and debugging. */
  eventId?: string;
  taskId?: string;
}

export interface PendingDecision {
  id: ID;
  eventId: string;
  messageId: ID;
  createdOn: GameDate;
  expiresOn: GameDate;
  scope: EffectScope;
}

export interface ScheduledEffects {
  id: ID;
  runOn: GameDate;
  effects: Effect[];
  scope: EffectScope;
}

export interface EventHistoryEntry {
  count: number;
  lastFired: GameDate;
}

export interface EventsState {
  history: Record<string, EventHistoryEntry>;
  pending: PendingDecision[];
  /** Sorted by runOn. */
  scheduled: ScheduledEffects[];
  /** Pace bookkeeping: random events fired on `day`. */
  randomToday: { day: GameDate | null; count: number };
}

export function emptyEventsState(): EventsState {
  return { history: {}, pending: [], scheduled: [], randomToday: { day: null, count: 0 } };
}
