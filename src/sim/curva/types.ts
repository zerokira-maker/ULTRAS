/**
 * Curva and fanbases (sez. 13, 14), stored in world.fanbases (key = club id).
 *
 * Decision A (M3): the followed club's fanbase lists detailed groups (world.groups,
 * with Member records) in `groupIds`; every other club's fanbase holds AggregateGroup
 * entries only (no Member records) in `aggregateGroups`. Both kinds share id space
 * and are read uniformly through curvaGroups() (sim/curva/queries.ts).
 *
 * Generation (Sonnet, M3): sim/curva/generate.ts creates the followed curva (2-6
 * detailed groups) and the aggregate fanbases of the other clubs.
 */
import type { Ideology } from '@/data/schemas/people';
import type { GroupStats } from '@/sim/group/types';

type ID = string;

/** A group without Member records (curvas of non-followed clubs). Ids: `agg-<n>` via newId. */
export interface AggregateGroup {
  id: ID;
  name: string;
  founded: number;
  colors: [string, string];
  /** Number of members (no records). */
  size: number;
  stats: GroupStats;
  ideology: Ideology;
  ideologyPosition: number;
  /** M5: false once its pezza was taken (sim/clashes). */
  bannerHeld: boolean;
}

/** Labels: curva.relation.<type>. Derived from value by balance group.curva.relations.thresholds. */
export const CURVA_RELATION_TYPES = ['alliance', 'coexistence', 'tension', 'conflict'] as const;
export type CurvaRelationType = (typeof CURVA_RELATION_TYPES)[number];

export interface CurvaRelation {
  /** -100..100 */
  value: number;
  type: CurvaRelationType;
  /** Bitterness left by a split: lowers the monthly target until it fades. */
  grudge?: number;
}

export interface Fanbase {
  clubId: ID;
  /** Detailed groups (world.groups). Non-empty only for the followed club. */
  groupIds: ID[];
  /** Groups without members (every other club). */
  aggregateGroups: AggregateGroup[];
  /** Group with the most respect (sim/curva/hegemony.ts); null = empty curva. */
  hegemonGroupId: ID | null;
  /** pairKey(groupA, groupB) -> relation (sim/curva/relations.ts). */
  groupRelations: Record<string, CurvaRelation>;
  /** Aggregates for rivals (sez. 14), refreshed monthly by the curva system. */
  aggregate: {
    /** Members of every group (detailed: records + baseMembers). */
    numbers: number;
    /** Size-weighted mean group respect. */
    respect: number;
    ideology: Ideology;
    ideologyPosition: number;
  };
}
