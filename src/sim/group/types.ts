/**
 * Group (sez. 12), stored in world.groups. M2 keeps it minimal: one group for
 * the followed club with a handful of NPC members (sim/group/generate.ts).
 * M3 expands: sections, inventory, pezza, ideology, treasury (world.treasury moves here),
 * several groups per curva (fanbases).
 *
 * Derived, not stored: leader (roles['group-leader'][0]) and board (members with
 * a level >= 4 role); use sim/group/queries.ts helpers.
 */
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
}
