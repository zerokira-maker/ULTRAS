/** A national campaign against modern football. Rules and numbers: src/data/schemas/movementBalance.ts. */
import type { GameDate } from '@/core/date';
import type { MovementCause, MovementOutcome } from '@/data/schemas/movementBalance';

type ID = string;

/** How it ended. withdrawn: we stopped it ourselves. */
export type MovementEnd = MovementOutcome | 'withdrawn';

export interface Movement {
  cause: MovementCause;
  /** card, guests: the measure of the government it is against. */
  measureId: ID | null;
  /** Our group that carries it, and who wanted it. */
  groupId: ID;
  proposerId: ID;
  /** idea: the protagonist has been asked whether to start it. vote: the board waits for his ballot. on: under way. */
  stage: 'idea' | 'vote' | 'on';
  since: GameDate;
  /** vote: last day for the ballot. on: the day it ends. */
  dueOn: GameDate;
  /** 0-100: share of the other fanbases, by people, that have joined. */
  support: number;
  /** 0-100: how much it is heard, how tired our people are. */
  pressure: number;
  wear: number;
  /** Clubs of the fanbases that have joined, oldest first. */
  joined: ID[];
  /** Other groups of our curva that are in it. */
  groups: ID[];
}

/** What a campaign that won something leaves, until a day. */
export interface MovementRelief {
  cause: MovementCause;
  outcome: 'won' | 'partial';
  until: GameDate;
}

/** world.movement. Absent until the first one. */
export interface MovementState {
  campaign: Movement | null;
  /** Season of the last one started or voted down: one a season. */
  usedSeason: number | null;
  /** Season in which the protagonist, or the board of an NPC, was last asked about one. */
  askedSeason: number | null;
  last: { cause: MovementCause; outcome: MovementEnd; on: GameDate } | null;
  relief: MovementRelief | null;
}
