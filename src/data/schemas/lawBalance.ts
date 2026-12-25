import { z } from 'zod';

/**
 * Schema of src/data/balance/law.json: law enforcement and justice (sez. 19). Used by src/sim/law.
 * Heat 0-100 on every member (status.heat) and group (stats.heat).
 * Draws of the law system are pure lots keyed by (seed, date, ...): the main RNG
 * stream is never consumed by routine checks (see sim/law/system.ts).
 */

const prob = z.number().min(0).max(1);
const heat = z.number().min(0).max(100);

export const lawBalanceSchema = z.object({
  /** The group treasury never pays more than this share of itself for one legal cost. */
  maxTreasuryShare: prob,
  heat: z.object({
    /** Points a member loses every week (onWeekEnd). */
    weeklyDecayMember: z.number().min(0),
    /** A group loses a share of its heat every week, never below 0: heat -= max(min, heat * rate). */
    weeklyDecayGroup: z.object({ rate: prob, min: z.number().min(0) }),
  }),
  thresholds: z.object({
    /** Group heat from which stadium checks are stricter (flag law.strictChecks; gate factors). */
    strictChecks: heat,
    /** Protagonist heat from which the questura may summon him. */
    convocation: heat,
    /** Group heat from which searches of the stored material can happen. */
    search: heat,
  }),
  convocation: z.object({
    /** Weekly chance at heat 100 (linear from the threshold). */
    weeklyChance: prob,
    minDaysBetween: z.number().int().min(1),
  }),
  search: z.object({
    /** Weekly chance at group heat 100 (linear from the threshold), x questore severity factor. */
    weeklyChance: prob,
    minDaysBetween: z.number().int().min(1),
    /** Group heat per illegal unit found; legal fund cost per stack found. */
    heatPerUnit: z.number().min(0),
    costPerStack: z.number().min(0),
    /** Chance the search hits the hq (when the group has one) rather than members' homes. */
    hqShare: prob,
  }),
  daspo: z.object({
    /** months = minMonths + (maxMonths - minMonths) * (severityShare * severity + (1 - severityShare) * gravity). */
    minMonths: z.number().int().min(1),
    maxMonths: z.number().int().min(1),
    severityShare: prob,
    /** Repeat offenders (protagonist with an earlier DASPO): months x this, capped at capMonths. */
    repeatFactor: z.number().min(1),
    capMonths: z.number().int().min(1),
    /** Chance of the obbligo di firma = reportingBase + reportingPerGravity * gravity. */
    reportingBase: prob,
    reportingPerGravity: prob,
  }),
  /** A member stopped (fermo, identification) or arrested. */
  stop: z.object({ heat: z.number().min(0), daspoChance: prob, legalCost: z.number().min(0), gravity: prob }),
  arrest: z.object({ heat: z.number().min(0), daspoChance: prob, legalCost: z.number().min(0), gravity: prob }),
  questore: z.object({
    initial: heat,
    min: heat,
    max: heat,
    mean: heat,
    /** Monthly: s += (mean - s) * reversion + noise * (2u - 1) + incidents pressure. */
    reversion: prob,
    noise: z.number().min(0),
    /** Severity added by a serious incident of gravity 1 (clash with police, arrests). */
    perIncident: z.number().min(0),
    /** Police chance and DASPO length factor at severity 100 vs 0: 1 + (s - 50)/50 * effect. */
    effect: prob,
  }),
  /**
   * Public image of the group whose business it is, on top of the questore: his factor is multiplied by
   * 1 + (media.neutralImage - image) / 50 * effect. A group people like is treated better.
   */
  image: z.object({ effect: prob }),
});

export type LawBalance = z.infer<typeof lawBalanceSchema>;
