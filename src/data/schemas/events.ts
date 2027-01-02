import { z } from 'zod';
import { idSchema } from './common';
import {
  anyAttributeKeySchema,
  attributeKeySchema,
  conditionStatKeySchema,
  genderSchema,
  IDEOLOGY_AXES,
  riskHintSchema,
  statKeySchema,
  type AnyAttributeKey,
  type AttributeKey,
  type ConditionStatKey,
  type Gender,
  type IdeologyAxis,
  type RiskHint,
  type StatKey,
} from './people';
import { CLASH_PLACES, type ClashPlace } from './clashesBalance';
import { CAMPAIGN_TARGETS, REQUEST_KINDS, type CampaignTarget, type RequestKind } from './clubBalance';
import { ITEM_STORAGES, type ItemStorage } from './itemsBalance';
import { EQUIPMENT, type Equipment } from './equipmentBalance';
import { ACCOUNTS_OPS, type AccountsOp } from './accountsBalance';
import { MERCH, type Merch } from './merchBalance';
import { MEASURE_KINDS, type MeasureKind } from './politicsBalance';
import { GIVE_TO, type GiveTo } from './purseBalance';
import { BANNED_GESTURES, type BannedGesture } from './bannedBalance';
import { SOLIDARITY_KINDS, SOLIDARITY_MEANS, type SolidarityKind, type SolidarityMeans } from './solidarityBalance';
import { DEALING_KINDS, DEALING_OPS, type DealingKind, type DealingOp } from './dealingsBalance';
import { HONOUR_KINDS, type HonourKind } from './honourBalance';
import { MOVEMENT_CAUSES, MOVEMENT_OUTCOMES, type MovementCause, type MovementOutcome } from './movementBalance';
import { HQ_LEVELS, type HqLevel } from './hqBalance';
import { INFORMER_OPS, TRIAL_CHARGES, type InformerOp, type TrialCharge } from './justiceBalance';
import { WEATHER_PLACES, WEATHER_TRAITS, type WeatherTrait } from './weatherBalance';
import { RIVALRY_EVENT_KINDS, RIVALRY_TYPE_VALUES, type RivalryEventKind } from './rivalsBalance';

/**
 * Data-driven events (sez. 24): src/data/events/*.json, each file `{ "events": [EventDef...] }`.
 * Conditions and effects are shared with tasks (src/data/tasks/*.json, schemas/tasks.ts).
 *
 * TEXT KEYS (defaults, override with titleKey/bodyKey/textKey):
 *   event.<id>.title / event.<id>.body          inbox message of the event
 *   event.<id>.choice.<choiceId>                 label of a choice
 * A "message" or "news" effect with key K uses K.title and K.body.
 * Any key may be a variant group ({ "v1": "...", "v2": "..." }): the engine
 * picks a variant with anti-repetition (core/text.ts). Gender of the subject
 * goes to i18next `context` (key_f), counts to plurals (key_one / key_other).
 *
 * BOUND PARAMS available in every event text: {protagonist} {protagonistFirst}
 * {club} {city} {group} {leader} {opponent}, plus one param per actor ({friend})
 * with {friend_g} = 'm' | 'f' for the gender formatter:
 *   "{friend_g, gender(m: il tuo amico; f: la tua amica)}".
 * {opponent}: the opponent of the match just played if the event has a recentResult
 * condition or the match was played today; otherwise of the next match (use
 * hasNextMatch to require one). Chained events keep the parent's {opponent}.
 * {slo} {president} {coach}: people of the followed club today.
 * {partner} {partner_g}: first name of the protagonist's partner. {woman} {man}: two people he has just met,
 * the same ones for the whole story (effect partner, op start).
 * An event whose texts use a param that cannot be resolved now (no group, no
 * match...) is not eligible: a raw {param} is never shown.
 *
 * QUIET START: in the first balance events.noEventsDays days of a career only
 * events with "allowEarly": true fire from the daily passes (chains always do).
 * Do not add daysPlayed conditions just to keep the first days free.
 *
 * EXAMPLE (see src/data/events/career-basics.json for working ones):
 * { "id": "lost-scarf", "phase": "evening", "weight": 5,
 *   "conditions": [{ "type": "matchday", "value": true }, { "type": "activityToday", "activity": "match" }],
 *   "actors": { "friend": { "pick": "contact" } },
 *   "choices": [
 *     { "id": "help", "riskHint": "low", "effects": [{ "type": "relation", "actor": "friend", "delta": 5 }] },
 *     { "id": "ignore", "effects": [] } ] }
 */

/** Key in i18n (dots, letters, digits, dashes, underscores). */
export const textKeySchema = z.string().regex(/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/, 'Expected an i18n key');
/** Flag names: words separated by '-', '_' or '.' (camelCase allowed after the first separator: clash.pezzaLost). */
export const flagKeySchema = z.string().regex(/^[a-z0-9]+([-_.][A-Za-z0-9]+)*$/, 'Expected a flag key');
/** Actor names are used as text params: camelCase identifiers. */
export const actorNameSchema = z.string().regex(/^[a-z][A-Za-z0-9]*$/, 'Expected a camelCase actor name');
/** 'protagonist' or an actor name declared in the event/task. */
const targetSchema = actorNameSchema;

export type MatchResultKind = 'win' | 'draw' | 'loss';
export type EventPhase = 'morning' | 'evening' | 'chain';

/** Groups of our curva an event can be about (condition curvaGroup). */
export const CURVA_GROUP_PICKS = ['challenger', 'hegemon', 'rising', 'falling', 'newest', 'ally', 'tense', 'pair'] as const;
export type CurvaGroupPick = (typeof CURVA_GROUP_PICKS)[number];

/** Places a sensible leader would take instead of today's (condition hq, sim/group/hq.ts). */
export const HQ_OFFERS = ['bigger', 'cheaper'] as const;
export type HqOffer = (typeof HQ_OFFERS)[number];

/**
 * What has happened in this career (condition past, sim/events/past.ts): a vote of no confidence won or lost, the club
 * promoted or relegated, our pezza gone, one taken, a twinning made or broken (texts: {pastClub}), a DASPO, somebody who
 * was expelled, retired or quit our group (texts: {former}), a goal of the group reached or missed.
 */
export const PAST_FACTS = [
  'motionWon', 'motionLost', 'promoted', 'relegated', 'pezzaGone', 'pezzaTaken', 'tieMade', 'tieBroken',
  'daspo', 'expelled', 'retired', 'quit', 'groupGoalReached', 'groupGoalMissed',
] as const;
export type PastFact = (typeof PAST_FACTS)[number];
/** The word a fact gives to the texts. */
export const PAST_WORDS: Partial<Record<PastFact, 'former' | 'pastClub'>> = {
  pezzaTaken: 'pastClub', tieMade: 'pastClub', tieBroken: 'pastClub', expelled: 'former', retired: 'former', quit: 'former',
};

/** Answers to a fanbase that asks for help (effect allyCall). */
export const ALLY_ANSWERS = ['go', 'refuse', 'silent', 'advise', 'adviseNo', 'leave', 'stay', 'join', 'skip'] as const;
export type AllyAnswer = (typeof ALLY_ANSWERS)[number];

/** Which open trials a condition is about, every field given must hold. maxDays: days left to the next date. */
export interface TrialFilter {
  stage?: 'investigation' | 'hearing' | undefined;
  charges?: TrialCharge[] | undefined;
  maxDays?: number | undefined;
}

/* --------------------------------------------------------------- conditions */

export type Condition =
  | { type: 'month'; months: number[] }
  | { type: 'weekday'; days: number[] }
  | { type: 'dayOfMonth'; min?: number; max?: number }
  /** Days since the career started. */
  | { type: 'daysPlayed'; min?: number; max?: number }
  /** Protagonist career level (0-5). */
  | { type: 'level'; min?: number; max?: number }
  /** has (default true): holds at least one of `roles`; false: holds none. */
  | { type: 'role'; roles: string[]; has?: boolean }
  /** Attribute of the protagonist (default) or of an actor. */
  | { type: 'attribute'; key: AnyAttributeKey; min?: number; max?: number; target?: string }
  /** Protagonist status or derived value. */
  | { type: 'stat'; key: ConditionStatKey; min?: number; max?: number }
  /** Relation protagonist <-> actor (-100..100). */
  | { type: 'relation'; actor: string; min?: number; max?: number }
  /** M10: the actor is (true) / is not (false) in the group of the protagonist today: a story is about the same people to its end. */
  | { type: 'inGroup'; actor: string; value: boolean }
  /** Followed club plays today (home: only home/away matches; evening: only those that kick off in the evening, or do not). */
  | { type: 'matchday'; value: boolean; home?: boolean; evening?: boolean }
  /**
   * Last followed-club result is one of `results`, played within N days.
   * Also makes {opponent} the opponent of that match. attended: he was (true) / was not (false) there.
   * home: played at home (true) / away (false).
   */
  | { type: 'recentResult'; results: MatchResultKind[]; withinDays: number; attended?: boolean; home?: boolean }
  /**
   * The followed club has a match still to play (today's before kickoff, or later),
   * optionally within N days (0 = today). Negate with `not` for "no match coming".
   */
  | { type: 'hasNextMatch'; withinDays?: number; home?: boolean }
  /** M10: a vote of no confidence he has called is still to be held (sim/career/motion.ts). */
  | { type: 'motion'; value: boolean }
  /** set: present (true) / absent (false); min/max on the numeric value. */
  | { type: 'flag'; key: string; set?: boolean; min?: number; max?: number }
  | { type: 'ideology'; axes?: IdeologyAxis[]; minIntensity?: number; maxIntensity?: number }
  /** Occupation id from balance/career.json occupations. */
  | { type: 'occupation'; kinds: string[] }
  /** The protagonist missed work/study for a match in the last N days. */
  | { type: 'recentAbsence'; withinDays: number }
  | { type: 'gender'; value: Gender }
  /**
   * The protagonist has a partner or is married (true) / is single (false). married narrows the first case;
   * minDays: at least that long in the present situation (always true for who has been single since the start).
   */
  | { type: 'partner'; value: boolean; married?: boolean; minDays?: number }
  /** fired: the event has (true) / has not (false) fired, optionally within N days; minDays (M10): the last time was at least N days ago. */
  | { type: 'event'; id: string; fired: boolean; withinDays?: number; minDays?: number }
  /**
   * M10: something of this career is minYears to maxYears old. The texts name who or what the last one was about
   * (PAST_FACTS), to the end of a story.
   */
  | { type: 'past'; fact: PastFact; minYears?: number; maxYears?: number }
  /** M10: years spent so far with a role of `level` or more, or with one of `roles`, all the spells together. Not whether he holds it today. */
  | { type: 'tenure'; level?: number; roles?: string[]; minYears: number }
  | { type: 'seasonTicket'; value: boolean }
  | { type: 'injured'; value: boolean }
  /**
   * The protagonist did this today: was at the match / visited the group's hub / was in a clash. For the
   * evening: an event of the evening set at the stadium or on the way back needs activity 'match'.
   */
  | { type: 'activityToday'; activity: 'match' | 'hub' | 'clash' }
  /**
   * He goes (true) / does not go (false) to today's match, as things are now: his plans, DASPO, injury,
   * away ban, money (sim/career/attendance.ts absenceReason). An event of the morning set at the
   * stadium or on the way there needs it; what is set elsewhere goes in the table of
   * tests/stadiumEvents.test.ts.
   */
  | { type: 'goesToMatch'; value: boolean }
  /** M5: units of an item type (balance items.json) in the protagonist's group stock. `storage`: only the ones kept there. */
  | { type: 'item'; itemType: string; storage?: ItemStorage; min?: number; max?: number }
  /** M5: the protagonist has an active DASPO (true) / has none (false). reporting: with (true) / without (false) the duty to report. */
  | { type: 'daspo'; value: boolean; reporting?: boolean }
  /**
   * M7: relation of the followed fanbase with the match opponent ('match', the {opponent} of the
   * texts) or with our closest friend ('friend', the {friend} of the texts: best relation among
   * twinned and friendly fanbases). False when there is no such fanbase.
   */
  | { type: 'rivalry'; with: 'match' | 'friend'; types: (typeof RIVALRY_TYPE_VALUES)[number][]; min?: number; max?: number }
  /**
   * M7: another group of our curva, the {otherGroup} of the texts (its leader: {otherLeader}).
   *   challenger  strongest group after the hegemon, when the hegemon is ours
   *   hegemon     the group that leads the curva, when it is not ours
   *   rising / falling   NPC group in that phase
   *   newest      group born in the last 60 days
   *   ally / tense   best / worst relation with ours (alliance; tension or conflict)
   *   pair        worst relation between two groups that are not ours (tension or conflict): the
   *               second one is {thirdGroup}
   * maxGap: highest |respect of ours - respect of {otherGroup}|. minPeople: fewest people it has besides
   * those we know by name (the ones the effect curvaPeople moves). False when there is no such group.
   */
  | { type: 'curvaGroup'; pick: CurvaGroupPick; maxGap?: number; minPeople?: number }
  /** M11: honour of the protagonist's group, 0-100 (sim/group/honour.ts): 50 for who never did anything. False without a group. */
  | { type: 'honour'; min?: number; max?: number }
  /**
   * M11: the protagonist's group did one of these in the last N days (0 = today). {honourClub}: the fanbase it was about,
   * to the end of a story. False without a group; the event does not fire when its texts name a club and there was none.
   */
  | { type: 'honourReason'; kinds: HonourKind[]; withinDays: number }
  /**
   * M11: national campaign against modern football (sim/movement), {cause}. on: our group carries one / does not. open: one can
   * be started now. causes: of the one under way, or with `open` of what there is to fight against. Support of the other
   * fanbases and tiredness of our people 0-100, only while it is under way.
   */
  | { type: 'movement'; on?: boolean; open?: true; causes?: MovementCause[]; minSupport?: number; maxSupport?: number; minWear?: number; maxWear?: number }
  /** M11: a campaign of ours ended in the last N days, {cause}. Without outcomes: also one we stopped ourselves. */
  | { type: 'movementOver'; outcomes?: MovementOutcome[]; withinDays: number }
  /**
   * M11: a truce with a rival fanbase is in force (sim/rivals/truces.ts), {truceClub} and {truceUntil}; with 'match': with the
   * {opponent}. on false: none, and none asked; endedWithin / brokenBy: the last one.
   */
  | { type: 'truce'; on: boolean; with?: 'match' | 'any'; endedWithin?: number; brokenBy?: 'us' | 'them' }
  /** M7: the protagonist's group leads (true) / does not lead (false) the curva. */
  | { type: 'hegemony'; value: boolean }
  /** M7: relation of the followed club with the protagonist's group (-100..100). False without a group. */
  | { type: 'clubRelation'; min?: number; max?: number }
  /**
   * M7: dealings of the protagonist's group with the club, every field given must hold.
   *   campaign            contest in force against that target ('any'), or none ('none')
   *   agreement           at least one agreement in force / none
   *   finedWithin         the club paid a fine because of the curva in the last N days
   *   coachPlayed         the coach was already (true) / was not yet (false) on the bench in the last match
   */
  | {
      type: 'clubAffairs';
      campaign?: CampaignTarget | 'any' | 'none';
      agreement?: boolean;
      finedWithin?: number;
      coachPlayed?: boolean;
    }
  /**
   * M7: our sector is closed for the next match (today's before and after it is played included).
   * An event with matchday true (at home or anywhere) never fires on such a day unless it has this
   * condition: those events are about being in the stand.
   */
  | { type: 'sectorClosed'; value: boolean }
  /**
   * M8: a measure of the government is announced or in force (sim/politics), one of `kinds` if given.
   * started: already in force. match: and it changes something for our curva in the match of today, or in the next one (region,
   * dates). {measure}: the last one announced.
   */
  | { type: 'measure'; kinds?: MeasureKind[]; started?: true; match?: 'today' | 'next' }
  /**
   * M8: the away fans can (true) or cannot (false) be at the match of today (default) or at the next one,
   * of those at home (`home` true) or away: theirs when we play at home, ours when we play away. False when there is
   * no such match. An event with matchday true never fires on the day of a forbidden trip of ours, unless
   * it has this condition with value false.
   */
  | { type: 'guests'; value: boolean; match?: 'today' | 'next'; home?: boolean }
  /**
   * M7: page and voice of the protagonist's group, every field given must hold. False without a group.
   *   crisis     its page is (true) / is not (false) in a crisis
   *   speaks     he issues statements for it; manages: he can post on its page
   *   minImage / maxImage   public image, 0-100
   *   minReach / maxReach   followers against those of a group like this one (1 = as many)
   */
  | {
      type: 'media';
      crisis?: boolean;
      speaks?: boolean;
      manages?: boolean;
      minImage?: number;
      maxImage?: number;
      minReach?: number;
      maxReach?: number;
    }
  /**
   * M7: an open trial, the protagonist's own or of a member of his group. An actor picked as `accused`
   * has a trial that satisfies this condition of his event (when it is not nested in any / not).
   */
  | ({ type: 'trial'; who: 'own' | 'member' } & TrialFilter)
  /** M7: he decides on trials, checks and suspects of his group (sim/law/who.ts judgedGroup). */
  | { type: 'judges'; value: boolean }
  /**
   * M11: members of the protagonist's (affiliated) group with a DASPO (sim/law/banned.ts), {bannedCount}. All that is given must hold.
   *   min, state      at least that many, the protagonist apart / at least one of them treated so. forgotten: out for months,
   *                   and nobody has ever been in touch; supported: something has been done for him not long ago
   *   own             the protagonist himself has one and is treated so
   *   gestureWithin   something (of this kind) was done in the last N days: with `own` for him, else for anybody, and then a
   *                   banner already decided counts too, before it is shown
   */
  | { type: 'banned'; min?: number; state?: 'forgotten' | 'supported'; gestureWithin?: { kind?: BannedGesture; days: number }; own?: 'forgotten' | 'supported' }
  /**
   * M11: the protagonist's (affiliated) group can have an occasion to help somebody outside the curva (sim/group/solidarity.ts):
   * one or two a season, some time apart, and none waiting for an answer. Of an event, never of a choice: while it is being
   * asked it is no longer true.
   */
  | { type: 'solidarity'; open: true }
  /** M11: it did so in the last N days, for one of `kinds` if given; show: to be seen (true) or not (false). A no does not count. */
  | { type: 'solidarityDone'; kinds?: SolidarityKind[]; withinDays: number; show?: boolean }
  /**
   * M11: money that comes to the protagonist's (affiliated) group from outside the curva (sim/economy/dealings.ts), {broker},
   * {offerMonthly} a month, {exitCost} to close. All that is given must hold; false without a group.
   *   on             something is in force (true) or not (false); kinds: one of these is
   *   min, max       dependence 0-100, only while something is in force
   *   offer          this is the kind that can be offered next, today
   *   favourDue      they can ask for something again
   *   leftWithin     the group got out of it in the last N days
   */
  | { type: 'dealings'; on?: boolean; kinds?: DealingKind[]; min?: number; max?: number; offer?: DealingKind; favourDue?: true; leftWithin?: number }
  /** M5: state of the protagonist's group pezza. */
  | { type: 'pezza'; state: 'held' | 'lost' | 'captured' }
  /**
   * M8: the place of the protagonist's group, every field given must hold. With one, texts can use {rent} and {owed}.
   *   value        it has one (true) / none;
   *   levels       it is one of these;  owed: it has rent to pay (true) / none;  movedWithin: days since it changed
   *   offer        there is a better place to take: kept in the scope for {newPlace} {newRent} {newCost} and the effect
   *                hqMove. In a choice's `requires`: that place can still be taken.
   */
  | { type: 'hq'; value?: boolean; levels?: HqLevel[]; owed?: boolean; movedWithin?: number; offer?: HqOffer }
  /**
   * M8: flags, drums and megaphones of the protagonist's group, against what it makes use of (sim/group/equipment.ts).
   *   missing   something is missing (true) / nothing is. With true, texts can use {missing} and {missingCost}.
   *   payable   all that is missing can be bought now: cash and room for it
   *   brought   at least one of these was at the last match
   */
  | { type: 'equipment'; missing?: boolean; payable?: boolean; brought?: Equipment }
  /**
   * M8: merchandise of the protagonist's group (sim/economy/merch.ts), every field given must hold; `item` narrows
   * the first three to one type. Texts can use {scarfCost} {hoodieCost} {tshirtCost} (a batch), {pieces} (this
   * season's in store) and {oldPieces} (left from the last one).
   *   min / old / sold   at least that many pieces of this season / of the last one / sold this season
   *   idle               nothing in store, old or new, nor on its way (true) / something
   *   canOrder           a batch of that type can be ordered now: cash and room for it
   */
  | { type: 'merch'; item?: Merch; min?: number; old?: number; sold?: number; idle?: boolean; canOrder?: Merch }
  /**
   * M8: collections and parties of the protagonist's group, every field given must hold.
   *   collectionWithin / partyWithin   held in the last N days (0 = today)
   *   flop                             few came to the last party (true) / enough did
   *   partyIn                          one is to come within N days: texts can use {partyDay}
   */
  | { type: 'fundraiser'; collectionWithin?: number; partyWithin?: number; flop?: boolean; partyIn?: number }
  /**
   * M8: the accounts of the protagonist's group (sim/economy/accounts.ts), every field given must hold.
   *   voices      0-100, at least that much talk among the members
   *   noReceipt   euro without a receipt in the last months, at least: texts can use {noReceipt}
   *   checkable   the protagonist can have them checked now
   *   checking    somebody is looking at them now
   *   own         he keeps the cash box himself
   *   taken       he has taken something, and nobody knows
   *   takeable    and he could take that many euro now
   *   caught      who has just been found out: texts can use {stolen}, unless 'nobody'
   *   payable     the protagonist has what is missing in his pocket
   */
  | {
      type: 'accounts';
      voices?: number;
      noReceipt?: number;
      checkable?: boolean;
      checking?: boolean;
      own?: boolean;
      taken?: boolean;
      takeable?: number;
      caught?: 'nobody' | 'protagonist' | 'other';
      payable?: boolean;
    }
  /**
   * M8: the weather (sim/weather). A text that says what the weather is like needs it.
   *   match  today's match, where and when it is played, before and after it
   *   next   next match (today's before kick-off) as forecast today; false while there is no forecast
   *   last   last match played
   *   home   our city today
   * is: at least one of these holds. not: none of these does. False when there is no such match.
   */
  | { type: 'weather'; at: (typeof WEATHER_PLACES)[number]; is?: WeatherTrait[]; not?: WeatherTrait[] }
  /** M8: he has the {fare}: what the match offered by the event (effect attendMatch) costs him. For `requires`. */
  | { type: 'fare' }
  /** Extra random gate (consumes the engine RNG). Use sparingly: prefer weight. */
  | { type: 'chance'; p: number }
  | { type: 'any'; conditions: Condition[] }
  | { type: 'not'; condition: Condition };

const range = { min: z.number().optional(), max: z.number().optional() };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('month'), months: z.array(z.number().int().min(1).max(12)).min(1) }),
    z.object({ type: z.literal('weekday'), days: z.array(z.number().int().min(0).max(6)).min(1) }),
    z.object({ type: z.literal('dayOfMonth'), ...range }),
    z.object({ type: z.literal('daysPlayed'), ...range }),
    z.object({ type: z.literal('level'), ...range }),
    z.object({ type: z.literal('role'), roles: z.array(idSchema).min(1), has: z.boolean().optional() }),
    z.object({
      type: z.literal('attribute'),
      key: anyAttributeKeySchema,
      ...range,
      target: targetSchema.optional(),
    }),
    z.object({ type: z.literal('stat'), key: conditionStatKeySchema, ...range }),
    z.object({ type: z.literal('relation'), actor: actorNameSchema, ...range }),
    z.object({ type: z.literal('inGroup'), actor: actorNameSchema, value: z.boolean() }),
    z.object({ type: z.literal('matchday'), value: z.boolean(), home: z.boolean().optional(), evening: z.boolean().optional() }),
    z.object({
      type: z.literal('recentResult'),
      results: z.array(z.enum(['win', 'draw', 'loss'])).min(1),
      withinDays: z.number().int().min(0),
      attended: z.boolean().optional(),
      home: z.boolean().optional(),
    }),
    z.object({ type: z.literal('hasNextMatch'), withinDays: z.number().int().min(0).optional(), home: z.boolean().optional() }),
    z.object({ type: z.literal('motion'), value: z.boolean() }),
    z.object({ type: z.literal('flag'), key: flagKeySchema, set: z.boolean().optional(), ...range }),
    z.object({
      type: z.literal('ideology'),
      axes: z.array(z.enum(IDEOLOGY_AXES)).optional(),
      minIntensity: z.number().optional(),
      maxIntensity: z.number().optional(),
    }),
    z.object({ type: z.literal('occupation'), kinds: z.array(idSchema).min(1) }),
    z.object({ type: z.literal('recentAbsence'), withinDays: z.number().int().min(0) }),
    z.object({ type: z.literal('gender'), value: genderSchema }),
    z.object({
      type: z.literal('partner'),
      value: z.boolean(),
      married: z.boolean().optional(),
      minDays: z.number().int().min(0).optional(),
    }),
    z.object({
      type: z.literal('event'),
      id: idSchema,
      fired: z.boolean(),
      withinDays: z.number().int().min(0).optional(),
      minDays: z.number().int().min(1).optional(),
    }),
    z.object({
      type: z.literal('past'),
      fact: z.enum(PAST_FACTS),
      minYears: z.number().min(0).optional(),
      maxYears: z.number().min(0).optional(),
    }),
    z.object({
      type: z.literal('tenure'),
      level: z.number().int().min(1).max(5).optional(),
      roles: z.array(idSchema).min(1).optional(),
      minYears: z.number().positive(),
    }),
    z.object({ type: z.literal('seasonTicket'), value: z.boolean() }),
    z.object({ type: z.literal('injured'), value: z.boolean() }),
    z.object({ type: z.literal('activityToday'), activity: z.enum(['match', 'hub', 'clash']) }),
    z.object({ type: z.literal('goesToMatch'), value: z.boolean() }),
    z.object({ type: z.literal('item'), itemType: idSchema, storage: z.enum(ITEM_STORAGES).optional(), ...range }),
    z.object({ type: z.literal('daspo'), value: z.boolean(), reporting: z.boolean().optional() }),
    z.object({
      type: z.literal('rivalry'),
      with: z.enum(['match', 'friend']),
      types: z.array(z.enum(RIVALRY_TYPE_VALUES)).min(1),
      ...range,
    }),
    z.object({
      type: z.literal('curvaGroup'),
      pick: z.enum(CURVA_GROUP_PICKS),
      maxGap: z.number().min(0).optional(),
      minPeople: z.number().int().min(1).optional(),
    }),
    z.object({ type: z.literal('honour'), ...range }),
    z.object({ type: z.literal('honourReason'), kinds: z.array(z.enum(HONOUR_KINDS)).min(1), withinDays: z.number().int().min(0) }),
    z.object({
      type: z.literal('movement'),
      on: z.boolean().optional(),
      open: z.literal(true).optional(),
      causes: z.array(z.enum(MOVEMENT_CAUSES)).min(1).optional(),
      minSupport: z.number().min(0).max(100).optional(),
      maxSupport: z.number().min(0).max(100).optional(),
      minWear: z.number().min(0).max(100).optional(),
      maxWear: z.number().min(0).max(100).optional(),
    }),
    z.object({ type: z.literal('movementOver'), outcomes: z.array(z.enum(MOVEMENT_OUTCOMES)).min(1).optional(), withinDays: z.number().int().min(0) }),
    z.object({
      type: z.literal('truce'),
      on: z.boolean(),
      with: z.enum(['match', 'any']).optional(),
      endedWithin: z.number().int().min(0).optional(),
      brokenBy: z.enum(['us', 'them']).optional(),
    }),
    z.object({ type: z.literal('hegemony'), value: z.boolean() }),
    z.object({ type: z.literal('clubRelation'), ...range }),
    z.object({
      type: z.literal('clubAffairs'),
      campaign: z.enum([...CAMPAIGN_TARGETS, 'any', 'none']).optional(),
      agreement: z.boolean().optional(),
      finedWithin: z.number().int().min(0).optional(),
      coachPlayed: z.boolean().optional(),
    }),
    z.object({ type: z.literal('sectorClosed'), value: z.boolean() }),
    z.object({ type: z.literal('measure'), kinds: z.array(z.enum(MEASURE_KINDS)).min(1).optional(), started: z.literal(true).optional(), match: z.enum(['today', 'next']).optional() }),
    z.object({ type: z.literal('guests'), value: z.boolean(), match: z.enum(['today', 'next']).optional(), home: z.boolean().optional() }),
    z.object({
      type: z.literal('media'),
      crisis: z.boolean().optional(),
      speaks: z.boolean().optional(),
      manages: z.boolean().optional(),
      minImage: z.number().min(0).max(100).optional(),
      maxImage: z.number().min(0).max(100).optional(),
      minReach: z.number().min(0).optional(),
      maxReach: z.number().min(0).optional(),
    }),
    z.object({
      type: z.literal('trial'),
      who: z.enum(['own', 'member']),
      stage: z.enum(['investigation', 'hearing']).optional(),
      charges: z.array(z.enum(TRIAL_CHARGES)).min(1).optional(),
      maxDays: z.number().int().min(0).optional(),
    }),
    z.object({ type: z.literal('judges'), value: z.boolean() }),
    z.object({ type: z.literal('pezza'), state: z.enum(['held', 'lost', 'captured']) }),
    z.object({
      type: z.literal('hq'),
      value: z.boolean().optional(),
      levels: z.array(z.enum(HQ_LEVELS)).min(1).optional(),
      owed: z.boolean().optional(),
      movedWithin: z.number().int().min(0).optional(),
      offer: z.enum(HQ_OFFERS).optional(),
    }),
    z.object({
      type: z.literal('merch'),
      item: z.enum(MERCH).optional(),
      min: z.number().int().min(1).optional(),
      old: z.number().int().min(1).optional(),
      sold: z.number().int().min(1).optional(),
      idle: z.boolean().optional(),
      canOrder: z.enum(MERCH).optional(),
    }),
    z.object({
      type: z.literal('fundraiser'),
      collectionWithin: z.number().int().min(0).optional(),
      partyWithin: z.number().int().min(0).optional(),
      flop: z.boolean().optional(),
      partyIn: z.number().int().min(0).optional(),
    }),
    z.object({
      type: z.literal('accounts'),
      voices: z.number().min(0).max(100).optional(),
      noReceipt: z.number().min(1).optional(),
      checkable: z.boolean().optional(),
      checking: z.boolean().optional(),
      own: z.boolean().optional(),
      taken: z.boolean().optional(),
      takeable: z.number().positive().optional(),
      caught: z.enum(['nobody', 'protagonist', 'other']).optional(),
      payable: z.boolean().optional(),
    }),
    z.object({ type: z.literal('equipment'), missing: z.boolean().optional(), payable: z.boolean().optional(), brought: z.enum(EQUIPMENT).optional() }),
    z.object({
      type: z.literal('weather'),
      at: z.enum(WEATHER_PLACES),
      is: z.array(z.enum(WEATHER_TRAITS)).min(1).optional(),
      not: z.array(z.enum(WEATHER_TRAITS)).min(1).optional(),
    }),
    z.object({
      type: z.literal('banned'),
      min: z.number().int().min(1).optional(),
      state: z.enum(['forgotten', 'supported']).optional(),
      gestureWithin: z.object({ kind: z.enum(BANNED_GESTURES).optional(), days: z.number().int().min(0) }).optional(),
      own: z.enum(['forgotten', 'supported']).optional(),
    }),
    z.object({ type: z.literal('solidarity'), open: z.literal(true) }),
    z.object({
      type: z.literal('dealings'),
      on: z.boolean().optional(),
      kinds: z.array(z.enum(DEALING_KINDS)).min(1).optional(),
      ...range,
      offer: z.enum(DEALING_KINDS).optional(),
      favourDue: z.literal(true).optional(),
      leftWithin: z.number().int().min(0).optional(),
    }),
    z.object({
      type: z.literal('solidarityDone'),
      kinds: z.array(z.enum(SOLIDARITY_KINDS)).min(1).optional(),
      withinDays: z.number().int().min(0),
      show: z.boolean().optional(),
    }),
    z.object({ type: z.literal('fare') }),
    z.object({ type: z.literal('chance'), p: z.number().min(0).max(1) }),
    z.object({ type: z.literal('any'), conditions: z.array(conditionSchema).min(1) }),
    z.object({ type: z.literal('not'), condition: conditionSchema }),
  ]),
);

/* ------------------------------------------------------------------ effects */

export interface AttributeCheck {
  /** Averaged on the protagonist (or `target`). */
  attributes: AnyAttributeKey[];
  /** 1-20: the average needed for a 50% chance (formula in balance/events.json check). */
  difficulty: number;
  /** Added to the average (situational bonus/malus). */
  modifier?: number;
}

export type Effect =
  | { type: 'attribute'; key: AnyAttributeKey; delta: number; target?: string }
  | { type: 'stat'; key: StatKey; delta: number; target?: string }
  /** Protagonist's personal money (euro). */
  | { type: 'money'; delta: number }
  /** Group treasury (euro). */
  | { type: 'treasury'; delta: number }
  /** M8: the protagonist gives his group money out of his pocket (sim/economy/giving.ts): at most what he has. Nothing if he is in none. */
  | { type: 'give'; to: GiveTo; amount: number }
  | { type: 'relation'; actor: string; delta: number }
  | { type: 'flag'; key: string; op: 'set' | 'add' | 'clear'; value?: number }
  /** News item (key.title / key.body). toInbox also sends it to the inbox as 'news'. */
  | { type: 'news'; key: string; scope?: 'local' | 'national'; important?: boolean; toInbox?: boolean }
  /** Inbox message (key.title / key.body). */
  | { type: 'message'; key: string; kind?: 'info' | 'news'; important?: boolean }
  /**
   * Fires another event now (delayDays 0/omitted) or later. Actors are inherited by name.
   * otherwise (M10): what runs when that event cannot fire on its day, so that a story always has an end.
   */
  | { type: 'chain'; eventId: string; delayDays?: number; otherwise?: Effect[] }
  /** Runs `effects` after `days` days (stored in the world, survives saves). */
  | { type: 'delay'; days: number; effects: Effect[] }
  /**
   * The member `actor` leaves the protagonist's group with those closest to him and founds a
   * new one, the day after the next match (at once if none is scheduled). join: the
   * protagonist goes too. `after` runs only if the split really happens. `now` is set by
   * the engine on the deferred copy, never by content.
   */
  | { type: 'split'; actor: string; join?: boolean; after?: Effect[]; now?: boolean }
  /** Weighted outcomes, one is applied. */
  | { type: 'random'; outcomes: { weight: number; effects: Effect[] }[] }
  /** Attribute check: success or failure branch; practices the attributes involved. */
  | ({ type: 'check'; success: Effect[]; failure: Effect[]; target?: string } & AttributeCheck)
  /** `cause`: how it happened, text profile.injuryCause.<cause>. */
  | { type: 'injury'; days: number; cause?: string }
  /** Assigns a task (src/data/tasks) to the protagonist. */
  | { type: 'task'; taskId: string }
  /** Gives the protagonist a role (bypasses candidacy). */
  | { type: 'role'; role: string }
  /** Implicit growth: experience points towards an attribute (sez. 10 "dinamica"). */
  | { type: 'practice'; key: AttributeKey; amount: number }
  /** Slow ideology change (sez. 14.1): shift < 0 towards left, > 0 towards right. */
  | { type: 'ideology'; shift?: number; intensity?: number }
  /**
   * M5: material of the protagonist's group (balance items.json types). delta > 0 adds to
   * `storage` (default: hq if the group has one, else home); delta < 0 removes
   * from `storage` (default: any).
   */
  | { type: 'item'; itemType: string; delta: number; storage?: ItemStorage }
  /**
   * M5: opens a clash (sim/clashes/open.ts) with the opponent of the match ('match', default:
   * today's / next opponent) or the followed club's worst rival ('rival'). Skipped if none.
   */
  | {
      type: 'clash';
      place: ClashPlace;
      opponent?: 'match' | 'rival';
      escort?: boolean;
      ambushed?: boolean;
      canAmbush?: boolean;
      pezzaPresent?: boolean;
    }
  /** M5: DASPO for the protagonist (sim/law/justice.ts). gravity 0-1 sets the length unless months is given. */
  | { type: 'daspo'; gravity?: number; months?: number; reporting?: boolean }
  /** M5: event between the followed fanbase and the match opponent / worst rival / closest friend (sim/rivals). */
  | { type: 'rivalry'; kind: RivalryEventKind; opponent?: 'match' | 'rival' | 'friend'; scale?: number }
  /** M7: the protagonist's answer to the pending motion on a tie (sim/rivals/diplomacy.ts). */
  | { type: 'tieVote'; vote: 'yes' | 'no' | 'abstain' }
  /** M11: a deed of the protagonist's group (balance honour.deeds), towards the {opponent} of a rivalry condition when there is one. */
  | { type: 'honour'; kind: HonourKind; scale?: number }
  /**
   * M11: the protagonist's answer to the fanbase that asks for help (sim/rivals/allyCall.ts). Texts can use {friend},
   * {opponent}, {callDay} and {callCost}. go / refuse / silent: he decides; advise / adviseNo: what he tells the leader;
   * leave / stay: on the morning of the day; join / skip: whether he goes with the others.
   */
  | { type: 'allyCall'; answer: AllyAnswer }
  /**
   * M11: national campaign (sim/movement/campaign.ts), {cause}. start: his yes, alone or through the board; vote: his ballot;
   * push: pressure +/- delta; wear: tiredness of our people +/- delta; withdraw: it ends here. Nothing when there is none.
   */
  | { type: 'movement'; op: 'start' | 'vote' | 'push' | 'wear' | 'withdraw'; vote?: 'yes' | 'no' | 'abstain'; delta?: number }
  /**
   * M11: truces (sim/rivals/truces.ts). accept / refuse: his answer to theirs; offer: we ask the {opponent} of the texts, and a
   * message tells the answer some days later; break: we break the one in force.
   */
  | { type: 'truce'; op: 'accept' | 'refuse' | 'offer' | 'break' }
  /** M10: in the days before the vote of no confidence he has called: added to what every voter thinks of him (sim/career/motion.ts). */
  | { type: 'motionPush'; delta: number }
  /**
   * M7: relation between two groups of our curva. between: 'us' = ours and {otherGroup} (default),
   * 'pair' = {otherGroup} and {thirdGroup}. bond: lasting part (balance curva.bond).
   */
  | { type: 'curvaRelation'; between?: 'us' | 'pair'; delta: number; bond?: number }
  /** M7: respect in the curva of our group (default), {otherGroup} or {thirdGroup}. */
  | { type: 'groupRespect'; group?: 'own' | 'other' | 'third'; delta: number }
  /** M7: people without a record who move from {otherGroup} to ours (delta > 0) or the other way. */
  | { type: 'curvaPeople'; delta: number }
  /** M7: the protagonist's ballot on a common decision of the curva (sim/curva/table.ts). */
  | { type: 'curvaVote'; vote: 'yes' | 'no' | 'abstain' }
  /** M7: his answer to a group that asks to merge with ours (sim/curva/lifecycle.ts). */
  | { type: 'curvaMerge'; accept: boolean }
  /** M8: the protagonist's group moves to the place of the condition hq `offer`, if it still can (sim/group/hqMoves.ts). */
  | { type: 'hqMove' }
  /** M8: buys the flags, drums and megaphones the protagonist's group is missing, as far as cash and room go. `collected`: the share of the cost its members put in. */
  | { type: 'buyEquipment'; collected?: number }
  /** M8: the protagonist's group orders that merchandise, if it still can. */
  | { type: 'orderMerch'; item: Merch; batches: number }
  /** M8: sells at most that many pieces it has in store (`old`: of the last season, at their price); to `strangers`, the curva wants them as before. */
  | { type: 'sellMerch'; item: Merch; pieces: number; old?: boolean; strangers?: boolean }
  /** M8: pieces that bring nothing: spoilt, given away. A number, a share of what there is, or both; without item, of every type. */
  | { type: 'loseMerch'; item?: Merch; pieces?: number; share?: number; old?: boolean }
  /** M8: people want more or less of it: added to the appetite (0-1) of that type, or of all. */
  | { type: 'merchAppetite'; item?: Merch; delta: number }
  /** M8: share of the group that comes, or does not come, to the party being prepared. Nothing without one. */
  | { type: 'partyTurnout'; delta: number }
  /**
   * M8: the accounts of the protagonist's group (sim/economy/accountsEvents.ts), if it can still be done.
   *   check / warn / voices        has them checked / the treasurer knows he is watched / `amount` of talk
   *   take                         the protagonist takes `amount` euro from the cash box
   *   expel / repay / silence      the leader, about who was found out
   *   payBack / submit / deny      the protagonist who was found out
   */
  | { type: 'accounts'; op: AccountsOp; amount?: number }
  /** M7: relation of the followed club with the protagonist's group. */
  | { type: 'clubRelation'; delta: number }
  /** M7: pressure of the campaign of the protagonist's group. Nothing without one. */
  | { type: 'clubPressure'; delta: number }
  /** M7: an agreement given or taken back outside the requests. Without kind: the latest one is taken back. */
  | { type: 'clubAgreement'; op: 'grant' | 'withdraw'; kind?: RequestKind }
  /** M7: the leader's decision for the match with the sector closed (sim/club/closure.ts). */
  | { type: 'closureChoice'; choice: 'outside' | 'home' }
  /** M7: the protagonist follows his group outside the gates that day, or not. */
  | { type: 'closureAttend'; attend: boolean }
  /** M7: his ballot on the campaign proposed by the leader (sim/club/campaign.ts). */
  | { type: 'campaignVote'; vote: 'yes' | 'no' | 'abstain' }
  /** M7: public image of the protagonist's group (0-100). */
  | { type: 'groupImage'; delta: number }
  /** M7: followers of its page won or lost, as a share of what it has (0.05 = 5% more). */
  | { type: 'followers'; share: number }
  /** M7: its page enters a crisis (nothing if it is in one already) or gets out of it (sim/media/crisis.ts). */
  | { type: 'mediaCrisis'; op: 'start' | 'end' }
  /** M7: chance of the defence in an open trial: of an actor, or (default) the protagonist's next one. */
  | { type: 'trialOdds'; delta: number; target?: string }
  /** M7: legal fund of the protagonist's group (euro), never below 0. */
  | { type: 'legalFund'; delta: number }
  /**
   * M7: search at the protagonist's home (sim/law/homeSearch.ts). Takes the real illegal stacks when he
   * keeps the material of the group (chance x factor) and opens the trial; then runs the branch.
   */
  | { type: 'homeSearch'; factor: number; found: Effect[]; clean: Effect[] }
  /** M7: what to do with the name a check has given (sim/law/suspect.ts, which tells how it went). */
  | { type: 'informer'; op: InformerOp; target: string }
  /**
   * M11: a gesture of the group for a member with a DASPO (an actor, or 'protagonist'), or without target for all of them: banner
   * never has one, visit and job always. Takes the money there is, moves who gets it, cohesion, honour and heat; not the
   * relation with the club: the choice says it with clubRelation. Nothing for who has no DASPO any more.
   */
  | { type: 'bannedGesture'; kind: BannedGesture; target?: string }
  /**
   * M11: the group helps somebody outside the curva (sim/group/solidarity.ts): uses the occasion, takes `amount` from the cash box
   * (what there is), moves image, honour, morale and the relation with the club, less and less when it is often. means none: they
   * said no, only the occasion is used. show: done to be seen, no honour. scale: how well it went (default 1).
   */
  | { type: 'solidarity'; kind: SolidarityKind; means: SolidarityMeans | 'none'; amount?: number; show?: true; scale?: number }
  /**
   * M11: money from outside the curva (sim/economy/dealingsMoves.ts), with {broker} {offerMonthly} {exitCost}. accept (kind) / refuse:
   * the answer to an offer; favour / refuseFavour: to what they ask; leave: out of it, {exitCost} from the cash and what is
   * missing in another way; push: dependence +/- delta; inform: the leader hears that it has to end. No message of its own.
   */
  | { type: 'dealings'; op: DealingOp; kind?: DealingKind; delta?: number }
  /**
   * M7: private life (sim/career/partner.ts). start: a couple with the {woman} or the {man} of the texts (who,
   * required), nothing if he is with somebody already; marry: nothing unless they are together and not married.
   */
  | { type: 'partner'; op: 'start' | 'marry' | 'end'; who?: 'woman' | 'man' }
  /**
   * M7: he does not go to the match of the followed club: today's (nothing if there is none) or the next one.
   * home: the next one at home (true) or away (false), whatever is played before it.
   */
  | { type: 'skipMatch'; which: 'today' | 'next'; home?: boolean }
  /**
   * M7: the opposite: he goes to that match. price: what he pays now for it (ticket, seat in a car), taken off what
   * the match costs him on the day; 'fare': all of it, the {fare} of the texts. Nothing is paid when there is no such match.
   */
  | { type: 'attendMatch'; which: 'today' | 'next'; home?: boolean; price?: number | 'fare' };

const checkFields = {
  attributes: z.array(anyAttributeKeySchema).min(1),
  difficulty: z.number().min(1).max(20),
  modifier: z.number().optional(),
};

export const attributeCheckSchema = z.object(checkFields);

export const effectSchema: z.ZodType<Effect> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('attribute'),
      key: anyAttributeKeySchema,
      delta: z.number().int(),
      target: targetSchema.optional(),
    }),
    z.object({
      type: z.literal('stat'),
      key: statKeySchema,
      delta: z.number(),
      target: targetSchema.optional(),
    }),
    z.object({ type: z.literal('money'), delta: z.number() }),
    z.object({ type: z.literal('treasury'), delta: z.number() }),
    z.object({ type: z.literal('give'), to: z.enum(GIVE_TO), amount: z.number().positive() }),
    z.object({ type: z.literal('relation'), actor: actorNameSchema, delta: z.number() }),
    z.object({
      type: z.literal('flag'),
      key: flagKeySchema,
      op: z.enum(['set', 'add', 'clear']),
      value: z.number().optional(),
    }),
    z.object({
      type: z.literal('news'),
      key: textKeySchema,
      scope: z.enum(['local', 'national']).optional(),
      important: z.boolean().optional(),
      toInbox: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('message'),
      key: textKeySchema,
      kind: z.enum(['info', 'news']).optional(),
      important: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('chain'),
      eventId: idSchema,
      delayDays: z.number().int().min(0).optional(),
      otherwise: z.array(effectSchema).min(1).optional(),
    }),
    z.object({
      type: z.literal('delay'),
      days: z.number().int().min(1),
      effects: z.array(effectSchema).min(1),
    }),
    z.object({
      type: z.literal('split'),
      actor: actorNameSchema,
      join: z.boolean().optional(),
      after: z.array(effectSchema).optional(),
      now: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('random'),
      outcomes: z.array(z.object({ weight: z.number().positive(), effects: z.array(effectSchema) })).min(1),
    }),
    z.object({
      type: z.literal('check'),
      ...checkFields,
      target: targetSchema.optional(),
      success: z.array(effectSchema),
      failure: z.array(effectSchema),
    }),
    z.object({ type: z.literal('injury'), days: z.number().int().min(1), cause: z.string().min(1).optional() }),
    z.object({ type: z.literal('task'), taskId: idSchema }),
    z.object({ type: z.literal('role'), role: idSchema }),
    z.object({ type: z.literal('practice'), key: attributeKeySchema, amount: z.number().positive() }),
    z.object({ type: z.literal('ideology'), shift: z.number().optional(), intensity: z.number().optional() }),
    z.object({
      type: z.literal('item'),
      itemType: idSchema,
      delta: z.number().int(),
      storage: z.enum(ITEM_STORAGES).optional(),
    }),
    z.object({
      type: z.literal('clash'),
      place: z.enum(CLASH_PLACES),
      opponent: z.enum(['match', 'rival']).optional(),
      escort: z.boolean().optional(),
      ambushed: z.boolean().optional(),
      canAmbush: z.boolean().optional(),
      pezzaPresent: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('daspo'),
      gravity: z.number().min(0).max(1).optional(),
      months: z.number().int().min(1).max(120).optional(),
      reporting: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('rivalry'),
      kind: z.enum(RIVALRY_EVENT_KINDS),
      opponent: z.enum(['match', 'rival', 'friend']).optional(),
      scale: z.number().min(0).max(3).optional(),
    }),
    z.object({ type: z.literal('tieVote'), vote: z.enum(['yes', 'no', 'abstain']) }),
    z.object({ type: z.literal('honour'), kind: z.enum(HONOUR_KINDS), scale: z.number().min(0).max(2).optional() }),
    z.object({ type: z.literal('allyCall'), answer: z.enum(ALLY_ANSWERS) }),
    z
      .object({
        type: z.literal('movement'),
        op: z.enum(['start', 'vote', 'push', 'wear', 'withdraw']),
        vote: z.enum(['yes', 'no', 'abstain']).optional(),
        delta: z.number().min(-50).max(50).optional(),
      })
      .refine((e) => (e.op === 'vote') === (e.vote !== undefined), 'vote needs a ballot, and only vote has one')
      .refine((e) => (e.op === 'push' || e.op === 'wear') === (e.delta !== undefined), 'push and wear need a delta, and only they have one'),
    z.object({ type: z.literal('truce'), op: z.enum(['accept', 'refuse', 'offer', 'break']) }),
    z.object({ type: z.literal('motionPush'), delta: z.number().min(-1).max(1) }),
    z.object({
      type: z.literal('curvaRelation'),
      between: z.enum(['us', 'pair']).optional(),
      delta: z.number(),
      bond: z.number().min(0).optional(),
    }),
    z.object({ type: z.literal('groupRespect'), group: z.enum(['own', 'other', 'third']).optional(), delta: z.number() }),
    z.object({ type: z.literal('curvaPeople'), delta: z.number().int() }),
    z.object({ type: z.literal('curvaVote'), vote: z.enum(['yes', 'no', 'abstain']) }),
    z.object({ type: z.literal('curvaMerge'), accept: z.boolean() }),
    z.object({ type: z.literal('hqMove') }),
    z.object({ type: z.literal('buyEquipment'), collected: z.number().min(0).max(1).optional() }),
    z.object({ type: z.literal('orderMerch'), item: z.enum(MERCH), batches: z.number().int().min(1).max(20) }),
    z.object({ type: z.literal('sellMerch'), item: z.enum(MERCH), pieces: z.number().int().min(1), old: z.boolean().optional(), strangers: z.boolean().optional() }),
    z.object({
      type: z.literal('loseMerch'),
      item: z.enum(MERCH).optional(),
      pieces: z.number().int().min(1).optional(),
      share: z.number().min(0).max(1).optional(),
      old: z.boolean().optional(),
    }),
    z.object({ type: z.literal('merchAppetite'), item: z.enum(MERCH).optional(), delta: z.number().min(-1).max(1) }),
    z.object({ type: z.literal('partyTurnout'), delta: z.number().min(-1).max(1) }),
    z.object({ type: z.literal('accounts'), op: z.enum(ACCOUNTS_OPS), amount: z.number().optional() }),
    z.object({ type: z.literal('clubRelation'), delta: z.number() }),
    z.object({ type: z.literal('clubPressure'), delta: z.number() }),
    z.object({ type: z.literal('clubAgreement'), op: z.enum(['grant', 'withdraw']), kind: z.enum(REQUEST_KINDS).optional() }),
    z.object({ type: z.literal('closureChoice'), choice: z.enum(['outside', 'home']) }),
    z.object({ type: z.literal('closureAttend'), attend: z.boolean() }),
    z.object({ type: z.literal('campaignVote'), vote: z.enum(['yes', 'no', 'abstain']) }),
    z.object({ type: z.literal('groupImage'), delta: z.number() }),
    z.object({ type: z.literal('followers'), share: z.number().min(-0.5).max(0.5) }),
    z.object({ type: z.literal('mediaCrisis'), op: z.enum(['start', 'end']) }),
    z.object({
      type: z.literal('trialOdds'),
      delta: z.number().min(-0.3).max(0.3),
      target: targetSchema.optional(),
    }),
    z.object({ type: z.literal('legalFund'), delta: z.number() }),
    z.object({
      type: z.literal('homeSearch'),
      factor: z.number().min(0),
      found: z.array(effectSchema),
      clean: z.array(effectSchema),
    }),
    z.object({ type: z.literal('informer'), op: z.enum(INFORMER_OPS), target: targetSchema }),
    z
      .object({ type: z.literal('bannedGesture'), kind: z.enum(BANNED_GESTURES), target: targetSchema.optional() })
      .refine((e) => e.kind === 'collection' || (e.kind === 'banner') === (e.target === undefined), 'a banner is for everybody, a visit and a job for one'),
    z
      .object({
        type: z.literal('solidarity'),
        kind: z.enum(SOLIDARITY_KINDS),
        means: z.enum([...SOLIDARITY_MEANS, 'none']),
        amount: z.number().positive().optional(),
        show: z.literal(true).optional(),
        scale: z.number().positive().max(2).optional(),
      })
      .refine((e) => e.amount === undefined || e.means === 'money' || e.means === 'material', 'only money and material have an amount')
      .refine((e) => e.means !== 'none' || (!e.show && e.scale === undefined), 'who does nothing has nothing to show'),
    z
      .object({ type: z.literal('dealings'), op: z.enum(DEALING_OPS), kind: z.enum(DEALING_KINDS).optional(), delta: z.number().min(-50).max(50).optional() })
      .refine((e) => (e.op === 'accept') === (e.kind !== undefined), 'accept needs a kind, and only it has one')
      .refine((e) => (e.op === 'push') === (e.delta !== undefined), 'push needs a delta, and only it has one'),
    z.object({ type: z.literal('partner'), op: z.enum(['start', 'marry', 'end']), who: z.enum(['woman', 'man']).optional() }),
    z.object({ type: z.literal('skipMatch'), which: z.enum(['today', 'next']), home: z.boolean().optional() }),
    z.object({
      type: z.literal('attendMatch'),
      which: z.enum(['today', 'next']),
      home: z.boolean().optional(),
      price: z.union([z.number().positive(), z.literal('fare')]).optional(),
    }),
  ]),
);

/* ------------------------------------------------------------------- actors */

/**
 * How an actor (NPC) is chosen when the event fires:
 *   groupMember  random member of the protagonist's (affiliated) group
 *   leader       the group leader
 *   supervisor   the protagonist's supervisor (roles.json supervisors, fallback leader)
 *   boardMember  random member with a level >= 4 role
 *   contact      the group member with the best relation with the protagonist
 *   accused      the member with an open trial (condition trial), the one whose next date comes first
 * Filters narrow the candidates; if none is left the event is not eligible.
 */
export const actorSelectorSchema = z.object({
  pick: z.enum(['groupMember', 'leader', 'supervisor', 'boardMember', 'contact', 'accused']),
  roles: z.array(idSchema).optional(),
  minRelation: z.number().optional(),
  maxRelation: z.number().optional(),
  minLevel: z.number().int().optional(),
  maxLevel: z.number().int().optional(),
  /** Years in the group, for who remembers how it was. */
  minYears: z.number().int().min(1).optional(),
  /** 0: come in during this season. */
  maxYears: z.number().int().min(0).optional(),
  /** M11: with (true) or without (false) a DASPO today, and how the group treats him (condition banned). */
  banned: z.boolean().optional(),
  bannedState: z.enum(['forgotten', 'supported']).optional(),
});
export type ActorSelector = z.infer<typeof actorSelectorSchema>;

/* ------------------------------------------------------------------- events */

export const choiceIdSchema = z.string().regex(/^[a-z][A-Za-z0-9-]*$/, 'Expected a choice id');

export const eventChoiceSchema = z.object({
  id: choiceIdSchema,
  textKey: textKeySchema.optional(),
  riskHint: riskHintSchema.optional(),
  /** Choice shown but disabled when these fail (e.g. not enough money). */
  requires: z.array(conditionSchema).default([]),
  effects: z.array(effectSchema).default([]),
});

export const eventDefSchema = z
  .object({
    id: idSchema,
    /** morning: onDayStart pass, evening: onDayEnd pass (after matches), chain: only via chain effects. */
    phase: z.enum(['morning', 'evening', 'chain']).default('morning'),
    /** Relative weight inside the random draw of its phase. */
    weight: z.number().positive().default(10),
    /** Multipliers applied to weight when all `when` conditions hold. */
    weightMods: z
      .array(z.object({ when: z.array(conditionSchema).min(1), factor: z.number().min(0) }))
      .default([]),
    /** Fires as soon as eligible, outside the daily pace (story beats, onboarding). */
    forced: z.boolean().default(false),
    /** May fire during the quiet start (balance events.noEventsDays): onboarding, intro beats. */
    allowEarly: z.boolean().default(false),
    /** false = fires at most once per career. */
    repeatable: z.boolean().default(false),
    /** Days before it can fire again (default balance events.defaultCooldownDays). */
    cooldownDays: z.number().int().min(0).optional(),
    conditions: z.array(conditionSchema).default([]),
    actors: z.record(actorNameSchema, actorSelectorSchema).default({}),
    /** Actor whose gender drives i18next `context`; default the protagonist. */
    subject: actorNameSchema.optional(),
    /** Inbox kind for events without choices. */
    kind: z.enum(['info', 'news']).default('info'),
    important: z.boolean().default(false),
    /** No inbox message (effects only). Not allowed with choices. */
    silent: z.boolean().default(false),
    titleKey: textKeySchema.optional(),
    bodyKey: textKeySchema.optional(),
    /** Applied when the event fires (before any choice). */
    effects: z.array(effectSchema).default([]),
    /** Non-empty = decision (inbox kind 'decision', resolved by the resolveDecision command). */
    choices: z.array(eventChoiceSchema).default([]),
    /** Choice applied when the decision expires unanswered (default: last available choice). */
    defaultChoice: choiceIdSchema.optional(),
    /** It asks the leader of the protagonist's group: withdrawn as soon as he no longer leads one. */
    leaderOnly: z.boolean().default(false),
    /** Days to answer (default balance events.decisionExpiryDays). */
    expiresInDays: z.number().int().min(1).optional(),
  })
  .superRefine((e, ctx) => {
    const ids = new Set<string>();
    e.choices.forEach((c, i) => {
      if (ids.has(c.id))
        ctx.addIssue({ code: 'custom', path: ['choices', i, 'id'], message: 'Duplicate choice id' });
      ids.add(c.id);
    });
    if (e.defaultChoice && !ids.has(e.defaultChoice))
      ctx.addIssue({ code: 'custom', path: ['defaultChoice'], message: 'Unknown choice' });
    if (e.silent && e.choices.length > 0)
      ctx.addIssue({ code: 'custom', path: ['silent'], message: 'A decision cannot be silent' });
    if (e.subject && !(e.subject in e.actors))
      ctx.addIssue({ code: 'custom', path: ['subject'], message: 'Subject must be a declared actor' });
  });

export const eventsFileSchema = z.object({ events: z.array(eventDefSchema) });

export type EventChoice = z.infer<typeof eventChoiceSchema>;
export type EventDef = z.infer<typeof eventDefSchema>;
export type EventsFile = z.infer<typeof eventsFileSchema>;
export type { RiskHint };
