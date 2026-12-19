import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schemas for src/data/world/*.json (static world seed data).
 * Names are proper nouns and configurable here (sez. 4): they are data, not i18n.
 * M1 extends leagueSchema (promotion/relegation slots, playoff rules...).
 */

/** A "girone" of a league split in pools. */
export const leaguePoolSchema = z.object({
  id: idSchema,
  /** Short label shown through i18n, e.g. 'A' -> "Girone A" / "Group A". */
  label: z.string().min(1).max(4),
  teamCount: z.number().int().min(2),
});

export const leagueSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1),
    tier: z.number().int().min(1),
    teamCount: z.number().int().min(2),
    /** Empty for single-table leagues. */
    pools: z.array(leaguePoolSchema),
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
    }
  });

export const leaguesFileSchema = z
  .object({
    leagues: z.array(leagueSchema).min(1),
    cup: z.object({ id: idSchema, name: z.string().min(1) }),
  })
  .superRefine((f, ctx) => {
    const ids = f.leagues.flatMap((l) => [l.id, ...l.pools.map((p) => p.id)]);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['leagues'], message: 'Duplicate league or pool id' });
    }
    const tiers = f.leagues.map((l) => l.tier).sort((a, b) => a - b);
    if (tiers.some((t, i) => t !== i + 1)) {
      ctx.addIssue({ code: 'custom', path: ['leagues'], message: 'Tiers must be 1..n without gaps' });
    }
  });

export type LeaguePool = z.infer<typeof leaguePoolSchema>;
export type League = z.infer<typeof leagueSchema>;
export type LeaguesFile = z.infer<typeof leaguesFileSchema>;
