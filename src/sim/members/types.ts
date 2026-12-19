/**
 * People of the curva (sez. 10, 27). Plain JSON stored in the World:
 *   world.members: Record<ID, Member>   every member and the protagonist
 *   world.protagonistId: ID             the protagonist's entry in world.members
 *
 * The protagonist uses the same model as members (sez. 10) plus private life
 * and career state (Protagonist). Read it with getProtagonist() (sim/members/people.ts).
 *
 * M3 extends: ideology on every member (it lives on Protagonist only for now),
 * hidden-attribute knowledge, relation labels, factions, aging/decline.
 */
import type { GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';
import type { AnyAttributeKey, AttributeKey, Gender, HiddenKey, Ideology } from '@/data/schemas/people';
import type { CareerState } from '@/sim/career/types';

type ID = string;

export interface Daspo {
  from: GameDate;
  until: GameDate;
  /** Obbligo di firma during matches. */
  reporting: boolean;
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
  daspo: Daspo | null;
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
  /** -100..100. Always use sim/members/relations.ts, never write it directly. */
  relations: Record<ID, number>;
  factionId: ID | null;
}

export interface Job {
  /** Occupation id (balance/career.json occupations). */
  kind: string;
  monthlySalary: number;
  /** Employer/school satisfaction 0-100; below occupation.firedBelow the job is lost. */
  standing: number;
  /** Matches attended while they overlapped work/study (this season). */
  absences: number;
}

export interface PersonalLife {
  partner: 'none' | 'partner' | 'married';
  /** 0-100, partner's tolerance of the ultras life (sez. 9.3 events). */
  partnerSatisfaction: number;
  /** 0-100, family pressure to quit. */
  familyPressure: number;
  children: number;
}

/** Placeholder for M5 (processes, charges). */
export interface LegalCase {
  id: ID;
  kind: string;
  openedOn: GameDate;
  status: 'open' | 'closed';
}

/** Placeholder: personal goals (sez. 8.4), generated from M3. */
export interface Goal {
  id: ID;
  key: string;
  params: TextParams;
  deadline: GameDate | null;
  done: boolean;
}

export interface Protagonist extends Member {
  job: Job;
  personalMoney: number;
  personalLife: PersonalLife;
  legalRecord: LegalCase[];
  goals: Goal[];
  ideology: Ideology;
  /** Accumulated ideology shift (negative = left); one axis step per balance ideology.axisShiftThreshold. */
  ideologyDrift: number;
  career: CareerState;
}
