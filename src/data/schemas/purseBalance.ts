import { z } from 'zod';
import { attributeKeySchema } from './people';

/**
 * Schema of src/data/balance/purse.json: the protagonist's own money (sez. 9.3, 21). Salary, living costs, tickets and
 * the rest keep their numbers where they were (career.json, trips.json...); who moves the money is sim/economy/purse.ts.
 *
 * GIVING to his group (sim/economy/giving.ts): `give.steps` euro at a time to the cash or to the legal fund, at most
 *   give.monthMax a calendar month. What he gives in an event counts for the month, but is never refused. 100 euro given
 *   are worth give.per100: his respect, and the relation with the leader when he is not the leader himself. Little on
 *   purpose: respect is earned elsewhere.
 * ODD JOBS (sim/economy/oddJobs.ts): something for who is short of money, not a second salary.
 *   Every Monday oddJobs.offers of the jobs are going, drawn by lot: the same for the whole week.
 *   He can take one with less than oddJobs.below euro in his pocket, fit, not on the day of a match of his club, once every
 *   oddJobs.restDays and at most oddJobs.perMonth[occupation] times a calendar month.
 *   It pays at once, pay.min .. pay.max by lot, and costs morale, the patience of a partner (if he has one) and the
 *   standing at work (if he works: he turns up tired). `needs`: an attribute at least that high.
 * EVENTS: the seat an event offers for an away match costs what the match really costs him ({fare}, career/attendance.ts).
 */
const euro = z.number().min(0);

/** Where what he gives to his group can go. */
export const GIVE_TO = ['treasury', 'legalFund'] as const;
export type GiveTo = (typeof GIVE_TO)[number];

export const oddJobSchema = z.object({
  /** Labels: purseUi.job.<id>.{name,text}. */
  id: z.string().min(1),
  pay: z.object({ min: euro, max: euro }).refine((p) => p.min <= p.max, 'min must not exceed max'),
  morale: z.number().max(0),
  partner: z.number().max(0),
  standing: z.number().max(0),
  needs: z.object({ key: attributeKeySchema, min: z.number().int().min(1).max(20) }).optional(),
  /** Experience points, as for any practice. */
  practice: z.partialRecord(attributeKeySchema, z.number().positive()).optional(),
});
export type OddJob = z.infer<typeof oddJobSchema>;

export const purseBalanceSchema = z.object({
  give: z.object({
    steps: z.array(z.number().positive()).min(1),
    monthMax: euro,
    per100: z.object({ respect: euro, leader: euro }),
  }),
  oddJobs: z.object({
    below: euro,
    offers: z.number().int().min(1),
    restDays: z.number().int().min(1),
    perMonth: z.record(z.string(), z.number().int().min(0)),
    jobs: z.array(oddJobSchema).min(1),
  }),
});
export type PurseBalance = z.infer<typeof purseBalanceSchema>;
