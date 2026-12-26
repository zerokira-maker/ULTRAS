/**
 * Event engine state (sez. 24), stored in world.events.
 * Effects stored here are copies of the JSON definitions (they survive content changes).
 */
import type { GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';
import type { Effect } from '@/data/schemas/events';
import type { HqLevel } from '@/data/schemas/hqBalance';
import type { PartnerPerson } from '@/sim/members/types';

type ID = string;

/** Fanbases the texts name: {opponent} and {friend}. */
export interface ScopeClubs {
  opponent?: ID;
  friend?: ID;
}

/** Groups of our curva the texts name: {otherGroup} (its leader {otherLeader}) and {thirdGroup}. */
export interface ScopeGroups {
  other?: ID;
  third?: ID;
}

/** The two people the protagonist has just met: {woman} and {man}. */
export interface ScopeStrangers {
  woman: PartnerPerson;
  man: PartnerPerson;
}

/** Who/what an effect list refers to: bound actors (name -> member id) and text params. */
export interface EffectScope {
  actors: Record<string, ID>;
  params: TextParams;
  /** Clubs behind {opponent} and {friend}: an answer given days later hits the same fanbase. */
  clubs?: ScopeClubs;
  /** Groups behind {otherGroup} and {thirdGroup}, kept the same way. */
  groups?: ScopeGroups;
  /** People behind {woman} and {man}, kept until the story ends. */
  strangers?: ScopeStrangers;
  /** Place offered to our group (condition hq, `offer`): the one the texts name. */
  place?: HqLevel | 'none';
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
