import { z } from 'zod';

/**
 * Schema of src/data/balance/solidarity.json: a group that helps people who have nothing to do with the curva
 * (sim/group/solidarity.ts). Occasions come from the events: one a season, or two (`twice`: chance of the second), at least
 * gapDays apart. An occasion is used also by who says no; a group that never had one is not touched by any of this.
 *
 * MEANS: what the city (image) and the club (club: relation) think of it, and the morale of its people.
 *   show        done to be seen: image and morale times these, no honour. Else the honour `solidarity` (honour.json)
 *   returns     everything is worth `factor` times less for each thing done in the last `days`: below honourFrom no honour
 *   least       what it is worth at least when there was less in the cash box than what had been said
 *   remember    last things done it keeps
 * NPC leaders, monthly, one a season at most: chance = base + care * (sociability - 10) / 10. `cost` from the cash box, only with
 *   cashTimes as much beyond the rent: otherwise only people. Worth `scale`; to be seen with chance `show`.
 */
/** Labels: solidarityUi.kind.<kind>, news.solidarity.<kind>. */
export const SOLIDARITY_KINDS = ['calamity', 'family', 'hospital', 'neighbourhood'] as const;
export type SolidarityKind = (typeof SOLIDARITY_KINDS)[number];

/** Labels: solidarityUi.means.<means>. */
export const SOLIDARITY_MEANS = ['money', 'material', 'volunteers'] as const;
export type SolidarityMeans = (typeof SOLIDARITY_MEANS)[number];

const gain = z.number().min(0);
const share = z.number().min(0).max(1);
const days = z.number().int().min(1);

export const solidarityBalanceSchema = z.object({
  twice: share,
  gapDays: days,
  remember: z.number().int().min(1),
  means: z.record(z.enum(SOLIDARITY_MEANS), z.object({ image: gain, club: gain, morale: gain })),
  show: z.object({ image: gain, morale: gain }),
  returns: z.object({ days, factor: share, honourFrom: share }),
  least: share,
  npc: z.object({ base: z.number(), care: z.number(), cost: gain, cashTimes: z.number().min(1), scale: share, show: share }),
});
export type SolidarityBalance = z.infer<typeof solidarityBalanceSchema>;
