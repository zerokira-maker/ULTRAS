/**
 * People of the curva (sez. 10, 27). Plain JSON stored in the World:
 *   world.members: Record<ID, Member>   every member and the protagonist
 *   world.protagonistId: ID             the protagonist's entry in world.members
 *
 * The protagonist uses the same model as members (sez. 10) plus private life
 * and career state (Protagonist). Read it with getProtagonist() (sim/members/people.ts).
 *
 * M3: relations moved to the sparse world.relations map (sim/members/relations.ts),
 * ideology + ideologyDrift on every member (sim/ideology), attachment to the group,
 * NPC life state (sim/members/life.ts), historic figures, former members (leftOn),
 * the protagonist's knowledge of hidden attributes (sim/members/knowledge.ts).
 */
import type { TextParams } from '@/core/world';
import type { GameDate } from '@/core/date';
import type { TrialOutcome } from '@/data/schemas/justiceBalance';
import type { AnyAttributeKey, AttributeKey, Gender, HiddenKey, Ideology } from '@/data/schemas/people';
import type { CareerState } from '@/sim/career/types';
import type { Purse } from '@/sim/economy/purse';
import type { LeaveReason } from '@/sim/group/membership';
import type { HiddenAttributeView } from './knowledge';

type ID = string;

export interface Daspo {
  from: GameDate;
  until: GameDate;
  /** Obbligo di firma during matches. */
  reporting: boolean;
}

/** How an injury came about. Text: profile.injuryCause.<key>. */
export interface InjuryCause {
  on: GameDate;
  key: string;
  params?: TextParams;
}

export interface MemberStatus {
  /** Respect in the curva, 0-100. */
  respect: number;
  morale: number;
  /** General availability 0-100 (job, family); per-match availability: career/job.ts. */
  availability: number;
  /** Law enforcement attention, 0-100 (M5). */
  heat: number;
  /** Physical condition 0-100. */
  condition: number;
  injuryUntil: GameDate | null;
  /** Protagonist only: the cause of the injury that ends on injuryUntil. Missing in older saves. */
  injuryCause?: InjuryCause;
  daspo: Daspo | null;
  /**
   * Attachment to the group ("fedeltà", sez. 14.1), 0-100. Low values make the
   * member quit or follow a split (balance members.attachment).
   */
  attachment: number;
}

/** NPC private life (sez. 10 "eventi di vita"); the protagonist uses PersonalLife instead. */
export interface MemberLife {
  married: boolean;
  children: number;
  /** Works away from the city: much lower availability. */
  workAway: boolean;
  /** Unavailable for illness until this date (inclusive). */
  illUntil: GameDate | null;
}

export interface Attendance {
  home: number;
  away: number;
  career: number;
  /** Current season, reset at season end. */
  season: { home: number; away: number };
}

export interface Residence {
  city: string;
  /** Free text chosen at new game; null = not specified. */
  neighbourhood: string | null;
}

export interface Member {
  id: ID;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  residence: Residence;
  attributes: Record<AttributeKey, number>;
  hidden: Record<HiddenKey, number>;
  /** Fractional xp towards the next point of each attribute (sim/members/growth.ts). */
  progress: Partial<Record<AnyAttributeKey, number>>;
  status: MemberStatus;
  groupId: ID | null;
  /** [primary, secondary?] role ids (sez. 9: max one secondary). */
  roles: string[];
  joinedOn: GameDate | null;
  yearsInGroup: number;
  attendance: Attendance;
  /** Faction of the member's group (world.factions), recomputed monthly by sim/group/factions.ts. */
  factionId: ID | null;
  /** sez. 14.1. Change it only through sim/ideology/shift.ts (slow drift). */
  ideology: Ideology;
  /** Accumulated shift (negative = left); one axis step per balance ideology.axisShiftThreshold. */
  ideologyDrift: number;
  life: MemberLife;
  /** Retired from active roles, still in the group with extra vote weight (sez. 10 "figure storiche"). */
  historic: boolean;
  /** Date the member left the group for good (null = still active). Former members have groupId null. */
  leftOn: GameDate | null;
}

/** A member who left the protagonist's group, frozen on that day (sim/group/former.ts). */
export interface FormerMember {
  memberId: ID;
  /** The group they left. */
  groupId: ID;
  /** The group they moved to (split), null when they left the curva. */
  toGroupId: ID | null;
  leftOn: GameDate;
  reason: LeaveReason;
  name: string;
  gender: Gender;
  age: number;
  roles: string[];
  historic: boolean;
  yearsInGroup: number;
  respect: number;
  relation: number;
  morale: number;
  attachment: number;
  availability: number;
  condition: number;
  ideology: Ideology;
  attributes: Record<AttributeKey, number>;
  hidden: Record<HiddenKey, HiddenAttributeView>;
}

export interface Job {
  /** Occupation id (balance/career.json occupations). */
  kind: string;
  monthlySalary: number;
  /** Employer/school satisfaction 0-100; below occupation.firedBelow the job is lost. */
  standing: number;
  /** Matches attended while they overlapped work/study (this season). */
  absences: number;
  /** Date of the latest one (absent: none yet, or a save older than this field). */
  lastAbsenceOn?: string;
  /** Leave for the matches (career/work.ts): the answers by match, and how many were a yes this season. Absent: never asked. */
  leave?: { asked: Record<ID, boolean>; granted: number };
}

/** Who the protagonist is with: somebody from outside the curva, never a Member. */
export interface PartnerPerson {
  firstName: string;
  lastName: string;
  gender: Gender;
}

export interface PersonalLife {
  partner: 'none' | 'partner' | 'married';
  /** Null exactly when partner is 'none'. */
  person: PartnerPerson | null;
  /** First day of the present situation: together, married, or alone again. Null: single since the career started. */
  since: GameDate | null;
  /** 0-100, partner's tolerance of the ultras life (sim/career/partner.ts). Means nothing when single. */
  partnerSatisfaction: number;
  /** 0-100, family pressure to quit. */
  familyPressure: number;
  children: number;
}

/** Labels: law.case.<kind>. */
export const LEGAL_CASE_KINDS = ['stop', 'arrest', 'daspo', 'search', 'convocation'] as const;
export type LegalCaseKind = (typeof LEGAL_CASE_KINDS)[number];

/** Entry of the protagonist's legal record (sim/law). Open: DASPO in force, or a trial still to close it. */
export interface LegalCase {
  id: ID;
  kind: LegalCaseKind | string;
  openedOn: GameDate;
  status: 'open' | 'closed';
  /** DASPO cases and convictions: months and obbligo di firma. */
  months?: number;
  reporting?: boolean;
  /** How the trial ended, euro of the fine. */
  outcome?: TrialOutcome;
  fine?: number;
}

export interface Protagonist extends Member {
  job: Job;
  personalMoney: number;
  /** Where that money has come from and gone, and the last odd jobs (sim/economy/purse.ts). */
  purse: Purse;
  personalLife: PersonalLife;
  legalRecord: LegalCase[];
  /** memberId -> 0-100 knowledge of that member's hidden attributes (sim/members/knowledge.ts). */
  knowledge: Record<ID, number>;
  career: CareerState;
}
