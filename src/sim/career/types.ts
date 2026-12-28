/**
 * Career state of the protagonist (sez. 9), stored in Protagonist.career.
 * Levels 0-1 in M2; M3 adds votes (sim/career/votes.ts), NPC proposals
 * (sim/career/proposals.ts), demotions/expulsions (sim/career/discipline.ts)
 * and split offers (sim/group/split.ts).
 */
import type { GameDate } from '@/core/date';

type ID = string;

export interface RoleApplication {
  roleId: string;
  appliedOn: GameDate;
}

/** An NPC decider proposes the protagonist for a role (answer: command answerRoleProposal). */
export interface RoleProposal {
  id: ID;
  roleId: string;
  groupId: ID;
  proposedBy: ID | null;
  proposedOn: GameDate;
  expiresOn: GameDate;
  messageId: ID;
}

/** A dissident faction splits and invites the protagonist (answer: command answerSplitOffer). */
export interface SplitOffer {
  fromGroupId: ID;
  /** The new group; null while the split waits for the protagonist (asLeader). */
  toGroupId: ID | null;
  /** The dissident faction (asLeader: the split happens only if he accepts). */
  factionId: ID;
  /** The protagonist would lead the new group (he is the faction leader). */
  asLeader: boolean;
  expiresOn: GameDate;
  messageId: ID;
}

/** Last vote on a protagonist candidacy, for the UI (sim/career/votes.ts VoteResult summary). */
export interface VoteRecord {
  roleId: string;
  date: GameDate;
  body: 'supervisor' | 'board' | 'assembly' | 'curva';
  /** candidateId -> ballot weight received. */
  tally: Record<ID, number>;
  winnerId: ID | null;
}

export interface ActiveTask {
  id: ID;
  /** Task definition id (src/data/tasks). */
  taskId: string;
  /** Member who assigned it (null if nobody was available). */
  assignedBy: ID | null;
  assignedOn: GameDate;
  dueOn: GameDate;
  /** Chosen approach, null until the protagonist picks one. */
  approachId: string | null;
  agendaId: ID;
  messageId: ID;
}

export type TaskOutcome = 'success' | 'failure' | 'ignored' | 'declined';

export interface TaskRecord {
  id: ID;
  taskId: string;
  dueOn: GameDate;
  approachId: string | null;
  outcome: TaskOutcome;
}

export interface RoleSpell {
  roleId: string;
  from: GameDate;
  to: GameDate | null;
}

/** Last played match of the followed club (written by the career system on matchdays). */
export interface LastMatch {
  matchId: string;
  date: GameDate;
  home: boolean;
  /** Club id of the opponent ({opponent} of post-match events). */
  opponentId: string;
  outcome: 'win' | 'draw' | 'loss';
  /** The protagonist was at the stadium. */
  attended: boolean;
}

/** Vote of no confidence the protagonist has called against the leader of his group (sim/career/motion.ts). */
export interface Motion {
  groupId: ID;
  leaderId: ID;
  calledOn: GameDate;
  voteOn: GameDate;
  /** What the days before the vote have moved: added to what every voter thinks of him. */
  push: number;
}

/** One that has been voted. */
export interface MotionRecord {
  groupId: ID;
  leaderId: ID;
  /** Name of the leader that day: he may be gone. */
  leader: string;
  season: number;
  votedOn: GameDate;
  won: boolean;
  /** Weighted shares of the assembly, 0-100. */
  yes: number;
  no: number;
}

export interface CareerState {
  startedOn: GameDate;
  /** Group whose hub the protagonist frequents; his group once he is a member. */
  affiliatedGroupId: ID | null;
  /** Season (start year) covered by the season ticket, null = none. */
  seasonTicketSeason: number | null;
  /** Key of balance career.standPositions. */
  standPosition: string;
  /** matchId -> attend. Missing = default (home matches if season ticket holder). */
  matchPlan: Record<ID, boolean>;
  /** matchId -> already paid for a match to come (effect attendMatch), until it is played. */
  paidAhead: Record<ID, number>;
  curvaMatchesSeason: number;
  hubVisits: { season: number; career: number; lastOn: GameDate | null };
  applications: RoleApplication[];
  /** roleId -> date of the last rejected application (reapply cooldown). */
  rejections: Record<string, GameDate>;
  roleHistory: RoleSpell[];
  tasks: ActiveTask[];
  /** Newest last, capped at balance career.tasks.historyLimit. */
  taskHistory: TaskRecord[];
  taskStats: { completed: number; failed: number };
  /** taskId -> date of the last assignment (task cooldownDays). */
  taskLastAssigned: Record<string, GameDate>;
  lastMatch: LastMatch | null;
  proposals: RoleProposal[];
  splitOffer: SplitOffer | null;
  /** Newest last, capped at 10. */
  votes: VoteRecord[];
  /** Waiting for its day, null: none. */
  motion: Motion | null;
  /** Newest last, capped at 10. */
  motions: MotionRecord[];
}
