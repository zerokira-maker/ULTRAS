import { z } from 'zod';
import { idSchema } from './common';
import { attributeKeySchema } from './people';
import { PANEL_ACTIONS } from './matchdayBalance';

/**
 * Schema of src/data/balance/powers.json: what each role is good for (sez. 9). The only place that says
 * who does what: the rules (sim/career/powers.ts) and the explanations of the roles both read it.
 *
 *   deeds   what he does in person during the match, wherever he stands in the hierarchy
 *   direct  what he orders: it is done as he says
 *   ask     what he can only propose: whoever is in charge says yes or no
 */

const count = z.number().int().min(0);
const num = z.number();

/** Parts of the preparation of one match. The three assignments apart: who leads the stewards does not choose the drums. */
export const MATCH_PARTS = [
  'choreography',
  'setlist',
  'banners',
  'flagWavers',
  'drummers',
  'stewards',
  'protest',
  'arrival',
  'carried',
  'trip',
] as const;
export type MatchPart = (typeof MATCH_PARTS)[number];

/** What goes on in the group all year round. The leader always decides. */
export const GROUP_AREAS = [
  'page',
  'statements',
  'club',
  'trials',
  'legalFund',
  'accounts',
  'collection',
  'party',
  'merch',
  'equipment',
  'hq',
  'ties',
  'allies',
  'movement',
  'banned',
  'solidarity',
  'dealings',
] as const;
export type GroupArea = (typeof GROUP_AREAS)[number];

export const DEEDS = [
  'sing',
  'lead',
  'wave',
  'drum',
  'hold',
  'handOut',
  'film',
  'post',
  'round',
  'collect',
  'calm',
  'stewards',
] as const;
export type Deed = (typeof DEEDS)[number];

const powerSchema = z.object({
  direct: z.array(idSchema).default([]),
  ask: z.array(idSchema).default([]),
  /** Level from which anybody can ask (default: askFromLevel). */
  askLevel: count.optional(),
});
export type Power = z.infer<typeof powerSchema>;

/** Every effect is multiplied by the skill of who does it: 0.5 + attribute / 20. */
const deedSchema = z.object({
  roles: z.array(idSchema).default([]),
  /** Anybody from this level up. Missing: only the roles above. */
  level: count.optional(),
  attribute: attributeKeySchema,
  /** Match minutes before he can do it again. */
  cooldown: z.number().int().min(1),
  perMatch: z.number().int().min(1).nullable().default(null),
  /** Equipment that has to be in the stand. */
  needs: z.enum(['flag', 'drum']).optional(),
  /** At once: barometer, energy of the curva, tension, share of the last risk of a sanction that is taken away. */
  delta: num.default(0),
  energy: num.default(0),
  tension: num.default(0),
  riskCut: z.number().min(0).max(1).default(0),
  /** After the match: share of the followers, public image, morale of the group, euros for the cash box or the legal fund. */
  followers: num.default(0),
  image: num.default(0),
  morale: num.default(0),
  cash: num.default(0),
  legal: num.default(0),
});
export type DeedRule = z.infer<typeof deedSchema>;

export const powersBalanceSchema = z.object({
  /** Career level from which he directs every part of the match (the board). */
  boardLevel: count,
  /** Career level from which he can propose any of them. */
  askFromLevel: count,
  match: z.record(z.enum(MATCH_PARTS), powerSchema),
  panel: z.record(z.enum(PANEL_ACTIONS), powerSchema),
  areas: z.record(z.enum(GROUP_AREAS), powerSchema),
  /** Chance of a yes: base + relation/100 * relation + respect/100 * respect, within min and max. */
  ask: z.object({
    base: num,
    relation: num,
    respect: num,
    min: z.number().min(0).max(1),
    max: z.number().min(0).max(1),
    /** Match minutes before he can propose the same thing again after a no. */
    refusedCooldown: count,
  }),
  deeds: z.record(z.enum(DEEDS), deedSchema),
});
export type PowersBalance = z.infer<typeof powersBalanceSchema>;
