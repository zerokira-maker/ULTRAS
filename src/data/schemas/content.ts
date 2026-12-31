import { z } from 'zod';
import { idSchema } from './common';
import { anyAttributeKeySchema, ideologySchema } from './people';

/**
 * Content schemas that are not events/tasks:
 *   src/data/content/roles.json   the 36 career roles (sez. 9)
 *   src/data/world/groups.json    group names (historic groups + generated name patterns)
 *
 * Role texts are i18n: role.<id>.name, role.<id>.description.
 */

/* -------------------------------------------------------------------- roles */

export const ROLE_AREAS = ['voice', 'colour', 'word', 'house', 'road', 'guard'] as const;

/**
 * Example:
 * { "id": "flag-waver", "order": 7, "level": 1, "keyAttributes": ["flagWaving", "stamina"],
 *   "supervisors": ["choreo-head", "vice-leader"], "requires": { "anyRole": ["card-holder", "active-member"] },
 *   "capacity": { "base": 2, "perMembers": 15 } }
 */
export const roleDefSchema = z.object({
  id: idSchema,
  /** Position in the sez. 9 table (1-36), for sorting. */
  order: z.number().int().min(1),
  /** 0 outside the group, 1 base ... 5 top (sez. 9). */
  level: z.number().int().min(0).max(5),
  /** Branch of the career tree (offices of levels 1-3); the board and the top are for all of them. */
  area: z.enum(ROLE_AREAS).nullable().default(null),
  /**
   * Status role (level 0 ladder, card-holder, active-member): replaced by any
   * specialization and never kept as a secondary role.
   */
  base: z.boolean().default(false),
  /** Level 0 roles are granted by career rules (balance career.level0), not by candidacy. */
  auto: z.boolean().default(false),
  /** Averaged in the candidacy score (sez. 9.2) and practiced weekly by holders. */
  keyAttributes: z.array(anyAttributeKeySchema).min(1).max(5),
  /** Who assigns tasks to holders and decides candidacies, in priority order (fallback: leader). */
  supervisors: z.array(idSchema).default([]),
  requires: z
    .object({
      /** Must currently hold one of these roles (empty = none needed). */
      anyRole: z.array(idSchema).default([]),
      minRespect: z.number().min(0).max(100).default(0),
      minDaysInGroup: z.number().int().min(0).default(0),
    })
    .default({ anyRole: [], minRespect: 0, minDaysInGroup: 0 }),
  /** Max holders = base + floor(groupMembers / perMembers). null = unlimited. */
  capacity: z
    .object({ base: z.number().int().min(0), perMembers: z.number().int().min(1).nullable() })
    .nullable()
    .default(null),
  /**
   * 'group': held inside a group (capacity per group). 'curva': held across the whole
   * curva (portavoce, capo ultras, sez. 13), voted by the leaders of the curva's groups.
   */
  scope: z.enum(['group', 'curva']).default('group'),
  /** One-off cost paid by the protagonist when granted (e.g. membership card). */
  fee: z.number().int().min(0).default(0),
  /** Months in which applications are accepted (empty = always). */
  applicationMonths: z.array(z.number().int().min(1).max(12)).default([]),
});

export const rolesFileSchema = z.object({ roles: z.array(roleDefSchema).min(1) }).superRefine((f, ctx) => {
  const ids = new Set(f.roles.map((r) => r.id));
  if (ids.size !== f.roles.length)
    ctx.addIssue({ code: 'custom', path: ['roles'], message: 'Duplicate role id' });
  f.roles.forEach((r, i) => {
    for (const ref of [...r.supervisors, ...r.requires.anyRole]) {
      if (!ids.has(ref))
        ctx.addIssue({ code: 'custom', path: ['roles', i], message: `${r.id}: unknown role ${ref}` });
    }
  });
});

export type RoleDef = z.infer<typeof roleDefSchema>;
export type RolesFile = z.infer<typeof rolesFileSchema>;

/* ------------------------------------------------------------------- groups */

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

/**
 * groups.json. `historic`: groups inspired by real ones, with altered names (sez. 4),
 * filled by content in M3. `namePatterns`: generated names, {city} = club city.
 * M2 generates ONE minimal group for the followed club: the first historic group
 * of that club if any, otherwise a generated one.
 */
export const groupsFileSchema = z.object({
  historic: z
    .array(
      z.object({
        id: idSchema,
        clubId: idSchema,
        name: z.string().min(2).max(40),
        founded: z.number().int().min(1950).max(2026),
        /** Defaults to the club colors. */
        colors: z.tuple([hexColorSchema, hexColorSchema]).optional(),
        /** Starting orientation of the group (sez. 14.1): axis + intensity 0-100. Mechanic only. */
        ideology: ideologySchema.optional(),
      }),
    )
    .default([]),
  namePatterns: z.array(z.string().min(2).max(40)).min(1),
});

export type GroupsFile = z.infer<typeof groupsFileSchema>;

/**
 * Role ids the code relies on (career ladder, group structure). roles.json must
 * define them (checked by the loader). Every other role is pure data.
 */
export const ROLE = {
  occasionalFan: 'occasional-fan',
  seasonTicketHolder: 'season-ticket-holder',
  curvaFan: 'curva-fan',
  sympathizer: 'sympathizer',
  cardHolder: 'card-holder',
  materialsKeeper: 'materials-keeper',
  merchandising: 'merchandising',
  hqManager: 'hq-manager',
  socialMediaManager: 'social-media-manager',
  externalRelationsHead: 'external-relations-head',
  institutionalRelationsHead: 'institutional-relations-head',
  communicationsHead: 'communications-head',
  treasurer: 'treasurer',
  legalHead: 'legal-head',
  choreoHead: 'choreo-head',
  boardMember: 'board-member',
  viceLeader: 'vice-leader',
  groupLeader: 'group-leader',
  curvaSpokesperson: 'curva-spokesperson',
  capoUltras: 'capo-ultras',
} as const;
export const REQUIRED_ROLE_IDS: readonly string[] = Object.values(ROLE);
