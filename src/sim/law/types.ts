/**
 * Law enforcement state (sez. 19), stored in world.law. Heat lives on members
 * (status.heat) and groups (stats.heat); DASPO on members (status.daspo).
 * Trials, informer, checks and searches at home: rules in src/data/schemas/justiceBalance.ts.
 */
import type { GameDate } from '@/core/date';
import type { Clues, Lawyer, TrialCharge, TrialOutcome } from '@/data/schemas/justiceBalance';

type ID = string;

export interface QuestoreState {
  /** 0-100: how hard the questura comes down (police chance, DASPO length, searches). */
  severity: number;
  since: GameDate;
}

/** A case on the protagonist or on a member of our group. */
export interface Trial {
  id: ID;
  memberId: ID;
  /** Kept for the closed ones: the member may be gone. */
  name: string;
  charge: TrialCharge;
  openedOn: GameDate;
  stage: 'investigation' | 'hearing' | 'closed';
  /** Date of the next decision (closed: of the last one). */
  nextOn: GameDate;
  lawyer: Lawyer;
  /** Spent so far on lawyers, and the part paid by the legal fund (cap of the own trial). */
  paid: number;
  paidByFund: number;
  /** Chance of the defence gained or lost by events, within +-oddsCap. */
  odds: number;
  outcome: TrialOutcome | null;
  /** Euro of the fine, months of the DASPO of the sentence (0: none). */
  fine: number;
  months: number;
  /** The group could have paid a better lawyer and did not. */
  neglected: boolean;
  /** Protagonist: entry of his legalRecord that this trial closes. */
  recordId: ID | null;
}

/** Who talks to the questura. Never shown: the player only sees suspicion. */
export interface Informer {
  memberId: ID;
  since: GameDate;
}

/** A check inside the group in progress. */
export interface InnerCheck {
  byId: ID;
  startedOn: GameDate;
  dueOn: GameDate;
}

/** The name a check has given, waiting for a decision (event law-suspect-<clues>). */
export interface Suspect {
  memberId: ID;
  clues: Clues;
}

export interface InnerSecurity {
  /** Group it is about; everything starts again when our group changes. */
  groupId: ID | null;
  informer: Informer | null;
  /** End of the last informer (restDays). */
  lastInformerEnd: GameDate | null;
  /** 0-100. */
  suspicion: number;
  check: InnerCheck | null;
  lastCheckOn: GameDate | null;
  suspect: Suspect | null;
  /** Told what we want until then, whether he really talks or not. */
  fed: { memberId: ID; name: string; until: GameDate } | null;
  /** Expelled as informers: on `on` it comes out whether it was true. */
  expelled: { memberId: ID; name: string; guilty: boolean; on: GameDate }[];
}

export interface LawState {
  questore: QuestoreState;
  /** Last search of each group's material (group id -> date). */
  lastSearch: Record<ID, GameDate>;
  /** Last time the protagonist was summoned to the questura. */
  lastConvocation: GameDate | null;
  /** Last search at the protagonist's home. */
  lastHomeSearch: GameDate | null;
  /** Oldest first; closed ones are kept up to trials.kept. */
  trials: Trial[];
  security: InnerSecurity;
}

export function emptySecurity(): InnerSecurity {
  return {
    groupId: null,
    informer: null,
    lastInformerEnd: null,
    suspicion: 0,
    check: null,
    lastCheckOn: null,
    suspect: null,
    fed: null,
    expelled: [],
  };
}

export function emptyLawState(date: GameDate, severity: number): LawState {
  return {
    questore: { severity, since: date },
    lastSearch: {},
    lastConvocation: null,
    lastHomeSearch: null,
    trials: [],
    security: emptySecurity(),
  };
}
