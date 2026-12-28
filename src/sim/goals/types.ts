/** Goals saved with the game (sim/goals). Definitions: src/data/goals/*.json, schemas/goals.ts. */
import type { GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';

type ID = string;

/** A goal with its number, its people and its texts already fixed. */
export interface OfferedGoal {
  id: ID;
  /** Definition id. */
  goalId: string;
  offeredOn: GameDate;
  target: number;
  /** The measure on that day. */
  baseline: number;
  actors: Record<string, ID>;
  /** Only measure role. */
  roleId: string | null;
  /** Group it is about, or he was in: leaving it voids the goal. Null: he was in none. */
  groupId: ID | null;
  params: TextParams;
}

export interface ActiveGoal extends OfferedGoal {
  startedOn: GameDate;
  dueOn: GameDate;
  /** Last reading of the measure ("since" ones: from the start). */
  value: number;
  /** What the measure counts by itself: matches in a row (`run`: the current one), missed ones, trouble, support. */
  count: number;
  run: number;
  /** It waits (DASPO, injury). */
  paused: 'daspo' | 'injured' | null;
  /** Days it has waited: too many, and time running out is nobody's fault (balance goals.json waitDays). */
  waited: number;
}

/** void: the group, the person, the job or the time is gone, nobody's fault. */
export type GoalOutcome = 'reached' | 'failed' | 'dropped' | 'void';

export interface ClosedGoal {
  goalId: string;
  outcome: GoalOutcome;
  /** Season it started in. */
  season: number;
  closedOn: GameDate;
  value: number;
  target: number;
  roleId: string | null;
  groupId: ID | null;
  params: TextParams;
}

/** The goals of a season of the protagonist's group. */
export interface GroupGoals {
  groupId: ID;
  season: number;
  /** Among which to choose, empty once chosen. */
  options: OfferedGoal[];
  decideOn: GameDate;
  /** Options the protagonist voted for (ids), null: he has not. */
  ballot: ID[] | null;
  active: ActiveGoal[];
}

export interface GoalsState {
  offered: OfferedGoal[];
  active: ActiveGoal[];
  /** First step under way, null: done, or already in a group. */
  first: ActiveGoal | null;
  /** Oldest first. */
  history: ClosedGoal[];
  group: GroupGoals | null;
  /** Closed goals of the groups he has been in, oldest first. */
  groupHistory: ClosedGoal[];
}

export const emptyGoalsState = (): GoalsState => ({ offered: [], active: [], first: null, history: [], group: null, groupHistory: [] });
