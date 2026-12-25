import { z } from 'zod';

/**
 * Schema of src/data/balance/justice.json (sez. 19): trials and lawyers, informers, searches at home.
 * Stops, arrests, DASPO, questore and heat stay in law.json (schemas/lawBalance.ts). "Our group" is
 * clubGroup() of sim/club/who.ts. Every draw is a lot: the engine RNG only picks text variants.
 *
 * TRIALS. An arrest, a charged stop (chance `chargedStop`) or illegal material found (charge 'search') opens
 *   one, on the protagonist or on a member of our group. Two dates (never on a weekend), one decision each:
 *   investigation   ends after investigationDays:
 *     dismissed = dismissal[charge] + defence - climate - prior          else a hearing after hearingDays
 *   hearing
 *     guilty    = guilt.base + guilt.perGravity * gravity[charge] - defence + climate + prior
 *     not guilty: acquitted. Guilty: convicted with conviction.base + conviction.perGravity * gravity, else fined.
 *   Both chances stay within min..max.
 *   defence = lawyers[lawyer].skill + trial.odds (events only, within +-oddsCap)
 *   climate = weight `climate` * (severityFactor(world, data, group) - 1): questore and public image
 *   prior   = `prior` * earlier fines and convictions, at most maxPriors of them (0 for who has none)
 *   fined      fine.min + (fine.max - fine.min) * gravity, paid like every legal cost (payLegalCost)
 *   convicted  DASPO with obbligo di firma for `convictionDaspo` months (by gravity) from the end of the one he
 *              has, or from today; never beyond law.daspo.capMonths from today. Never prison: nobody is out of the game.
 *   effects[outcome]: on the member (morale, heat, respect), on his group (groupHeat, cohesion), on the
 *     protagonist's life when it is his (job, family).
 *
 * LAWYERS. appointed is free and is what everybody starts with. A better one can be hired as long as there are
 *   prepareDays to the next date: the difference is paid, at once and in full, or he cannot be hired.
 *   Own trial: the legal fund up to ownFundCap for the whole trial, the rest from his pocket.
 *   Trial of a member: who judges for the group decides (legal-head, vice-leader, leader): legal fund, then the
 *     treasury up to law.maxTreasuryShare. An NPC does it npc.days after the opening: renowned from npc.gravity on if
 *     the fund alone pays, else trusted if fund and treasury can, else appointed.
 *   care: what the member thinks of it. renowned: relation with who judges += care.renowned; at the hearing still
 *     appointed although trusted could be paid: relation, cohesion and attachment go down (`neglected`).
 *
 * INFORMER, at most one, in our group. Month end, none now and restDays since the last one:
 *   chance = monthlyChance * group heat / 100 * severityFactor
 *   candidates: members but the protagonist and the leader, hidden.informantRisk >= minRisk;
 *   weight = (risk - minRisk + 1) * the `pressure` factors that hold (open trial, DASPO, morale below lowMorale,
 *     neglected at his trial). He stops by himself after lifeDays.
 *   While he talks: group searches x searchFactor, finds x findFactor, police in our fights += police (police +
 *     ambush for an ambush), group heat += weeklyHeat a week.
 *   Suspicion 0-100, the only thing the player sees (level: `levels`), not proof that somebody talks:
 *     search with finds += bySearch, police in a fight += byPolice, whoever talks += weekly a week; without an
 *     informer the first two count `coincidence`. Month end: -= decay.
 *   Used (`feed`): for feedDays he is told what we want: the bonuses above change sign (searchFactor and
 *     findFactor become 1 / x), then he is gone from the questura's books: he stops talking.
 *
 * CHECK inside the group (who judges; NPC when suspicion >= npcAt): answer after `days`, one every pauseDays, costs
 *   cohesion and morale at once. right = base + perSuspicion * suspicion / 100 + skill * (leadership + composure - 20) / 20
 *   (0 if nobody talks). If it fails, `wrong`: the name of an innocent, else nothing.
 *     The innocent is drawn, more often the less who judges likes him.
 *   The clues are strong with chance strong.right or strong.wrong: that is all the player is told.
 *   A name comes as a decision (events law-suspect-strong / law-suspect-weak), effect `informer`:
 *     expel     leader and vice-leader at once; the legal head asks the board (misconduct[clues], career.discipline).
 *               At once loss, whoever he was. After truthDays the truth comes out: gain, or truth if he was innocent.
 *     confront  right: he admits it with chance confront.base + confront.skill * (composure + charisma - 20) / 20 of
 *               who asks and leaves by himself. If not, or if it is not him: relation -= confront.wrong, and nobody knows more.
 *     feed      see above; an innocent changes nothing. After feedDays it is clear whether it was him.
 *     drop      suspicion -= dropped.
 *   The messages never tell a right name from a wrong one before the truth does. An NPC that finds the right one
 *   expels him (proved at once: gain); a wrong name he lets go.
 *
 * SEARCH AT HOME of the protagonist (event lw-home-search, decided in the inbox). Week end, at most one every
 *   minDaysBetween days: chance = severityFactor * (own + case + group)
 *     own   = ramp(his heat, ownFrom) * weekly        case  = weeklyCase while his trial is in the investigation
 *     group = ramp(group heat, groupFrom) * weekly * (1 if he keeps the material or has level >= 3, else bystander)
 *   The keeper of the material stored 'home' is the materials-keeper, else the leader. If that is the protagonist,
 *   the search finds the real stacks (searchStorage, x the factor of the choice, x the informer); whoever is not has
 *   nothing. Finds open a trial ('search') on the keeper; finds at the hub on the hq-manager, else the leader, with
 *   chance hqCharge. A search of the weekly law system at 'home' goes to the keeper: if he is the protagonist, it
 *   is this event.
 */

const num = z.number();
const prob = z.number().min(0).max(1);
const days = z.number().int().min(0);
const span = z.object({ min: z.number().int().min(1), max: z.number().int().min(1) });

/** What opened the trial. Labels: justiceUi.charge.<charge>. */
export const TRIAL_CHARGES = ['stop', 'arrest', 'search'] as const;
export type TrialCharge = (typeof TRIAL_CHARGES)[number];
/** Labels: justiceUi.lawyer.<lawyer>. In order: a better one costs more. */
export const LAWYERS = ['appointed', 'trusted', 'renowned'] as const;
export type Lawyer = (typeof LAWYERS)[number];
/** Labels: justiceUi.outcome.<outcome>. */
export const TRIAL_OUTCOMES = ['dismissed', 'acquitted', 'fined', 'convicted'] as const;
export type TrialOutcome = (typeof TRIAL_OUTCOMES)[number];
export const CLUES = ['strong', 'weak'] as const;
export type Clues = (typeof CLUES)[number];
/** What can be done with a name (effect `informer` of the events). */
export const INFORMER_OPS = ['expel', 'confront', 'feed', 'drop'] as const;
export type InformerOp = (typeof INFORMER_OPS)[number];

const perCharge = <T extends z.ZodType>(v: T) => z.object({ stop: v, arrest: v, search: v });
const outcomeEffects = z.object({
  morale: num,
  heat: num,
  respect: num,
  groupHeat: num,
  cohesion: num,
  /** Protagonist only. */
  job: num,
  family: num,
});

export const justiceBalanceSchema = z.object({
  /** Sums who judges, the treasurer included, can move from the treasury to the legal fund. */
  fundSteps: z.array(z.number().positive()).min(1),
  trials: z.object({
    chargedStop: prob,
    gravity: perCharge(prob),
    investigationDays: span,
    hearingDays: span,
    dismissal: perCharge(prob),
    guilt: z.object({ base: num, perGravity: num }),
    conviction: z.object({ base: num, perGravity: num }),
    climate: num,
    prior: num,
    maxPriors: z.number().int().min(0),
    oddsCap: prob,
    min: prob,
    max: prob,
    fine: z.object({ min: z.number().min(0), max: z.number().min(0) }),
    convictionDaspo: span,
    effects: z.object({
      dismissed: outcomeEffects,
      acquitted: outcomeEffects,
      fined: outcomeEffects,
      convicted: outcomeEffects,
    }),
    /** Closed trials kept (oldest dropped); the protagonist's record keeps his own for good. */
    kept: z.number().int().min(1),
  }),
  lawyers: z.object({
    appointed: z.object({ cost: z.literal(0), skill: num }),
    trusted: z.object({ cost: z.number().positive(), skill: num }),
    renowned: z.object({ cost: z.number().positive(), skill: num }),
    prepareDays: days,
    ownFundCap: z.number().min(0),
    npc: z.object({ days, gravity: prob }),
    care: z.object({
      renowned: num,
      neglected: z.object({ relation: num, cohesion: num, attachment: num }),
    }),
    /**
     * Outlook shown, from excellent to dire: guilty chance from which each next one starts.
     * As far apart as the skills of the lawyers, so that a better one always shows.
     */
    outlook: z.tuple([prob, prob, prob, prob]),
  }),
  informer: z.object({
    minRisk: z.number().int().min(1).max(20),
    monthlyChance: prob,
    restDays: days,
    lifeDays: days,
    lowMorale: num,
    pressure: z.object({ trial: num, daspo: num, lowMorale: num, neglected: num }),
    searchFactor: z.number().min(1),
    findFactor: z.number().min(1),
    police: num,
    ambush: num,
    weeklyHeat: num,
    feedDays: days,
    suspicion: z.object({
      bySearch: num,
      byPolice: num,
      weekly: num,
      coincidence: prob,
      decay: num,
      levels: z.object({ some: num, strong: num }),
    }),
  }),
  check: z.object({
    days: z.number().int().min(1),
    pauseDays: days,
    cohesion: num,
    morale: num,
    base: prob,
    perSuspicion: num,
    skill: num,
    wrong: prob,
    strong: z.object({ right: prob, wrong: prob }),
    npcAt: num,
    misconduct: z.object({ strong: num, weak: num }),
    gain: z.object({ respect: num, cohesion: num }),
    loss: z.object({ cohesion: num, morale: num }),
    truthDays: span,
    truth: z.object({ respect: num, cohesion: num }),
    confront: z.object({ base: prob, skill: num, wrong: num }),
    dropped: num,
  }),
  homeSearch: z.object({
    minDaysBetween: days,
    weekly: prob,
    weeklyCase: prob,
    ownFrom: num,
    groupFrom: num,
    bystander: prob,
    hqCharge: prob,
  }),
});

export type JusticeBalance = z.infer<typeof justiceBalanceSchema>;
