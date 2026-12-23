import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schemas for src/data/world/*.json and src/data/names/*.json (static seed data).
 * Names are proper nouns and configurable here (sez. 4): they are data, not i18n.
 * Cross-file checks (clubs per league, cup size...) live in src/data/loader.ts.
 */

/* ----------------------------------------------------------- neighbourhoods */

const names = z.array(z.string().min(1).max(40)).min(1);
export const neighbourhoodsFileSchema = z.object({
  generic: names,
  cities: z.record(z.string().min(1), names),
});
export type NeighbourhoodsFile = z.infer<typeof neighbourhoodsFileSchema>;

/* ------------------------------------------------------------------ leagues */

/** A "girone" of a league split in pools. */
export const leaguePoolSchema = z.object({
  id: idSchema,
  /** Short label shown through i18n, e.g. 'A' -> "Girone A" / "Group A". */
  label: z.string().min(1).max(4),
  teamCount: z.number().int().min(2),
});

/**
 * Promotion playoff: positions [fromPosition, toPosition] of every pool (or of
 * the single table) play a single-leg knockout with byes for the best seeds;
 * `winners` clubs go up. The higher seed hosts; on a draw `drawRule` decides.
 */
export const playoffRuleSchema = z
  .object({
    fromPosition: z.number().int().min(1),
    toPosition: z.number().int().min(2),
    winners: z.number().int().min(1),
    /** higherSeed: a draw after 90' sends the higher seed through (Serie B style). */
    drawRule: z.enum(['higherSeed', 'extraTimePenalties']),
  })
  .refine((p) => p.toPosition > p.fromPosition, { message: 'toPosition must be > fromPosition' });

export const leagueRulesSchema = z.object({
  promotion: z.object({
    /** Direct promotions per pool (per table if the league has no pools). */
    directPerPool: z.number().int().min(0),
    playoff: playoffRuleSchema.nullable(),
  }),
  relegation: z.object({
    /** Direct relegations (single-table leagues only). 0 = closed league. */
    direct: z.number().int().min(0),
  }),
  /** Pools are recomposed every season by geography (area, then latitude/longitude). */
  regroupPoolsByArea: z.boolean(),
});

export const leagueSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1),
    /** Short label for dense tables, e.g. "AH". */
    shortName: z.string().min(1).max(6),
    tier: z.number().int().min(1),
    teamCount: z.number().int().min(2),
    /** Empty for single-table leagues. */
    pools: z.array(leaguePoolSchema),
    rules: leagueRulesSchema,
  })
  .superRefine((l, ctx) => {
    if (l.pools.length > 0) {
      const sum = l.pools.reduce((acc, p) => acc + p.teamCount, 0);
      if (sum !== l.teamCount) {
        ctx.addIssue({
          code: 'custom',
          path: ['pools'],
          message: `pools sum ${sum} != teamCount ${l.teamCount}`,
        });
      }
      if (l.rules.relegation.direct > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['rules', 'relegation'],
          message: 'Relegation from pooled leagues is not supported',
        });
      }
    }
    const tableSize = l.pools.length > 0 ? Math.min(...l.pools.map((p) => p.teamCount)) : l.teamCount;
    const po = l.rules.promotion.playoff;
    if (po && po.toPosition > tableSize) {
      ctx.addIssue({
        code: 'custom',
        path: ['rules', 'promotion', 'playoff'],
        message: 'Playoff beyond table size',
      });
    }
    if (po && po.fromPosition <= l.rules.promotion.directPerPool) {
      ctx.addIssue({
        code: 'custom',
        path: ['rules', 'promotion', 'playoff'],
        message: 'Playoff overlaps direct promotion places',
      });
    }
  });

/** Clubs promoted per season from a league (direct per pool + playoff winners). */
export function promotedCount(l: Pick<League, 'pools' | 'rules'>): number {
  const tables = Math.max(1, l.pools.length);
  return l.rules.promotion.directPerPool * tables + (l.rules.promotion.playoff?.winners ?? 0);
}

export const leaguesFileSchema = z
  .object({
    leagues: z.array(leagueSchema).min(1),
    cup: z.object({ id: idSchema, name: z.string().min(1), shortName: z.string().min(1).max(6) }),
  })
  .superRefine((f, ctx) => {
    const ids = f.leagues.flatMap((l) => [l.id, ...l.pools.map((p) => p.id)]);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['leagues'], message: 'Duplicate league or pool id' });
    }
    const tiers = f.leagues.map((l) => l.tier).sort((a, b) => a - b);
    if (tiers.some((t, i) => t !== i + 1)) {
      ctx.addIssue({ code: 'custom', path: ['leagues'], message: 'Tiers must be 1..n without gaps' });
      return;
    }
    // Clubs going down from tier n must equal clubs coming up from tier n+1.
    const byTier = [...f.leagues].sort((a, b) => a.tier - b.tier);
    byTier.forEach((upper, i) => {
      const lower = byTier[i + 1];
      const down = upper.rules.relegation.direct;
      const up = lower ? promotedCount(lower) : 0;
      if (down !== up) {
        ctx.addIssue({
          code: 'custom',
          path: ['leagues'],
          message: `${upper.id} relegates ${down} but ${lower?.id ?? '(none)'} promotes ${up}`,
        });
      }
    });
    const top = byTier[0];
    if (top && promotedCount(top) > 0) {
      ctx.addIssue({ code: 'custom', path: ['leagues'], message: 'Top tier cannot promote' });
    }
  });

export type LeaguePool = z.infer<typeof leaguePoolSchema>;
export type PlayoffRule = z.infer<typeof playoffRuleSchema>;
export type League = z.infer<typeof leagueSchema>;
export type LeaguesFile = z.infer<typeof leaguesFileSchema>;

/* -------------------------------------------------------------------- clubs */

/** Geographic macro-area as written in the data files (sez. 22.1). Drives weather and CH pools. */
export const AREAS = ['Nord', 'Centro', 'Sud', 'Isole'] as const;
export const areaSchema = z.enum(AREAS);
export type Area = z.infer<typeof areaSchema>;

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected #RRGGBB');

/**
 * One club of src/data/world/clubs.json (root: { "clubs": [...] }).
 * Altered name, real city and colors, no logos (sez. 4). Static data only:
 * the dynamic state (current league, strength, staff...) lives in the World
 * and starts from these values. Renaming a club = editing this file.
 *
 * Example:
 * { "id": "bolognia", "name": "US Bolognia", "city": "Bologna", "region": "Emilia-Romagna",
 *   "area": "Nord", "lat": 44.49, "lon": 11.34, "colors": ["#A21C26", "#1B3A6B"],
 *   "startLeagueId": "serie-ah", "strength": 76 }
 */
export const clubDefSchema = z.object({
  id: idSchema,
  name: z.string().min(2).max(40),
  /** 3-4 letters for dense tables; derived from the name if omitted. */
  shortName: z.string().min(2).max(4).optional(),
  city: z.string().min(1),
  region: z.string().min(1),
  area: areaSchema,
  lat: z.number().min(35).max(48),
  lon: z.number().min(6).max(19),
  /** [primary, secondary] as #RRGGBB. Primary is the UI accent color. */
  colors: z.tuple([hexColorSchema, hexColorSchema]),
  /**
   * League of the first season: a league id, or a pool id for pooled leagues
   * (e.g. "serie-ch-a"). From the second season pools are recomposed by geography.
   */
  startLeagueId: idSchema,
  /**
   * Squad strength on ONE absolute scale across all tiers (1-100), so cup
   * matches between tiers work: typical AH 60-94, BH 45-67, CH 30-55.
   */
  strength: z.number().int().min(1).max(100),
  /** Italian article the full name takes in running text ("l'AC ...", "la SS ..."). */
  article: z.enum(['il', 'lo', 'la', "l'"]),
  /** Optional proper-noun nickname (data, not i18n). */
  nickname: z.string().min(1).max(60).optional(),
});

export const clubsFileSchema = z.object({ clubs: z.array(clubDefSchema).min(2) }).superRefine((f, ctx) => {
  const ids = new Set<string>();
  const names = new Set<string>();
  f.clubs.forEach((c, i) => {
    if (ids.has(c.id))
      ctx.addIssue({ code: 'custom', path: ['clubs', i, 'id'], message: `Duplicate id ${c.id}` });
    if (names.has(c.name))
      ctx.addIssue({ code: 'custom', path: ['clubs', i, 'name'], message: `Duplicate name ${c.name}` });
    ids.add(c.id);
    names.add(c.name);
  });
});

export type ClubDef = z.infer<typeof clubDefSchema>;
export type ClubsFile = z.infer<typeof clubsFileSchema>;

/* -------------------------------------------------------------------- names */

/**
 * Name pool of one nationality (src/data/names/it.json, foreign.json): each
 * file is an array of pools.
 * Example: { "nationality": "IT", "weight": 100, "given": ["Marco", ...], "family": ["Rossi", ...] }
 * `nationality` is an uppercase ISO-like code (IT, FR, BR...). `weight` is the
 * relative frequency inside its file; the Italian/foreign split is set in
 * balance/football.json (names.foreignShare).
 */
export const namePoolSchema = z.object({
  nationality: z.string().regex(/^[A-Z]{2,3}$/, 'Expected an uppercase nationality code'),
  weight: z.number().positive(),
  given: z.array(z.string().min(1)).min(10),
  family: z.array(z.string().min(1)).min(10),
  /** Female given names (M2: members and protagonist). Pools without it fall back to the IT pool. */
  givenFemale: z.array(z.string().min(1)).min(10).optional(),
});

export const namesFileSchema = z.array(namePoolSchema).min(1);

export type NamePool = z.infer<typeof namePoolSchema>;
