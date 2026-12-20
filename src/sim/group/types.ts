/**
 * Group (sez. 12), stored in world.groups. Only the followed club's curva has
 * detailed groups (with Member records, decision A); the other clubs' groups
 * are AggregateGroup entries of their Fanbase (sim/curva/types.ts).
 *
 * Derived, not stored: leader (roles['group-leader'][0]) and board (members with
 * a level >= 4 role); use sim/group/queries.ts helpers.
 *
 * Create groups ONLY with createGroup() (sim/group/create.ts): it fills every field.
 * Still to come (later phases): sections, inventory, pezza (M5/M8), hq functions (M8).
 */
import type { GameDate } from '@/core/date';
import type { Ideology } from '@/data/schemas/people';

type ID = string;

export interface GroupStats {
  respect: number;
  reputation: number;
  publicImage: number;
  cohesion: number;
  heat: number;
}

export interface Headquarters {
  level: 'garage' | 'small' | 'full';
}

/** Last computed cohesion terms, 0-100 each (balance group.cohesion), for the UI. */
export interface CohesionTerms {
  relations: number;
  results: number;
  morale: number;
  factions: number;
  ideology: number;
  target: number;
}

/** Leader's push on the group line (sim/ideology/group.ts pushGroupIdeology); decays monthly. */
export interface IdeologyPush {
  position: number;
  intensity: number;
  lastOn: GameDate | null;
}

export interface Group {
  id: ID;
  clubId: ID;
  name: string;
  founded: number;
  colors: [string, string];
  memberIds: ID[];
  /** roleId -> holders (member ids). Maintained by sim/career/roles.ts assignRole/removeRole. */
  roles: Record<string, ID[]>;
  stats: GroupStats;
  hq: Headquarters | null;
  /** Card holders without a Member record (decision A). Total size = memberIds.length + baseMembers. */
  baseMembers: number;
  /** Cassa del gruppo (euro, sez. 21). */
  treasury: number;
  /** Cassa legale (euro, sez. 21). */
  legalFund: number;
  /** sez. 14.1: derived monthly from influential members and history (sim/ideology/group.ts). */
  ideology: Ideology;
  /** Continuous position -2..2 behind ideology.axis (symmetric rounding). */
  ideologyPosition: number;
  ideologyPush: IdeologyPush;
  /** world.factions ids of this group, strongest first (sim/group/factions.ts). */
  factionIds: ID[];
  /** Max pairwise faction tension, 0-100. */
  factionTension: number;
  cohesionTerms: CohesionTerms | null;
  /** Group this one split from (null = original group). */
  splitFrom: ID | null;
  lastSplitOn: GameDate | null;
  /** Last June assembly. */
  lastAssemblyOn: GameDate | null;
  /** Set when the group dissolves (no members left); dissolved groups are skipped by every system. */
  dissolvedOn: GameDate | null;
}

/** Labels: faction.kind.<kind>. */
export const FACTION_KINDS = ['oldGuard', 'youth', 'ideological', 'circle'] as const;
export type FactionKind = (typeof FACTION_KINDS)[number];

/** Emergent faction (sez. 11), stored in world.factions. Recomputed monthly, never daily. */
export interface Faction {
  id: ID;
  groupId: ID;
  kind: FactionKind;
  /** Most influential member. */
  leaderId: ID;
  memberIds: ID[];
  /** Share of the group's influence held by the faction, 0-1. */
  strength: number;
  meanAge: number;
  /** Intensity-weighted mean position (-2..2) and mean intensity of the members. */
  ideologyPosition: number;
  ideologyIntensity: number;
  /** Mean relation between members of the faction. */
  internalRelation: number;
  formedOn: GameDate;
}
