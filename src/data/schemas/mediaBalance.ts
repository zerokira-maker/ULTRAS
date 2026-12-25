import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schemas of src/data/balance/media.json and src/data/world/outlets.json (sez. 23): who tells what
 * about our group, how many follow it, what its words are worth. "Our group" is clubGroup() of
 * sim/club/who.ts. Every draw is a lot: the engine RNG only picks the text variants of the news.
 *
 * PUBLIC IMAGE. Every change below (tone, posts, statements, crisis, events) counts less the closer the
 *   image is to the end it moves towards: change = delta * (delta < 0 ? image : 100 - image) / 50. Whoever
 *   has a terrible image has little left to lose, and words alone never take it to 0 or 100.
 *   neutralImage is where it neither helps nor hurts with police and club: the mean of a career
 *   without interventions.
 *
 * OUTLETS. Every news item has one, drawn by weight among those of its scope. `stance` -1..1: severe or
 *   friendly with the curva. `pins`: texts that name an outlet (full body key -> outlet id).
 *   `topics`: news about our group, first prefix that matches the base key; `lean` is what the text says of
 *   us (-1 bad, 0 neither, 1 good). Any other news has no tone.
 *
 * `tone` of a news item about our group:
 *   score = outlet * stance + image * (public image - neutralImage) / 50 - ideology * intensity / 100
 *     + skill * (communication of who speaks for the group - 10) / 10 + noise * (2 * lot - 1)
 *   tone  = clamp(lean + (1 if score >= shiftAt, -1 if score <= -shiftAt, else 0), -1, 1)
 *   public image += tone * effect[scope]
 *
 * `followers` of the page of every group of our curva:
 *   expected = size * perMember * (base + reputation / 100 * perReputation)
 *   week end: followers += rate * (expected * activity - followers) * (1 + noise * (2 * lot - 1))
 *     activity = idle after `idleDays` without a post of our group, else 1 (always 1 for the others)
 *   reach = clamp(followers / expected, reach.min, reach.max): 1 = as many as a group like ours has.
 *   It scales what posts and statements do; candidates of the July campaign += recruits * (reach - 1).
 *   `history`: month ends kept. A milestone is one of `milestones` passed for the first time (news).
 *
 * `posts`: one every pauseDays, the same topic after topicDays. skill = (communication + technology) / 2 of the
 *   author; quality = 0.5 + skill / 20. Topics are open: nextHome / nextAway within aheadDays (curva not
 *   shut out, trip not banned), win / noWin within resultDays, rivals: next match within aheadDays
 *   against a rival or a hated fanbase; community, club: always.
 *   crisis chance = tones[tone].crisis * risk[topic] * (1.5 - skill / 20), 0 when a crisis is on or
 *     ended less than crisis.restDays ago; viral chance = viral.chance * quality
 *   effects of the tone: gains (above zero) * quality * reach, losses * reach; followers += share * quality.
 *   A crisis cancels the gains. viral: followers += viral.followers, reputation += viral.reputation, news.
 *   topic club: relation with the club += club[tone]; rivals + sharp: an insult to that fanbase * insult.
 *
 * `statements`: one every pauseDays; each occasion once. Subjects are open: clash (a fight of our group)
 *   and sanction within occasionDays, restrictions (trip banned or shut to residents: decided, match
 *   not played), club after clubDays from the last on the club, crisis while it lasts.
 *   effects = stances[stance] * weights[subject] * reach * worth; worth = 1 / (1 + inflation * n), n = our
 *     statements in the last inflationDays days. club = relation with the club.
 *
 * `crisis` (of a page: a post gone wrong, a leak): start: image += start.image, followers *= 1 - start.followers.
 *   Every week: image += weekly.image, followers *= 1 - weekly.followers. Ends by itself after `days`, or
 *   with a statement: chance end[stance] + endSkill * (communication - 10) / 10.
 *
 * `npc`: when the protagonist does not speak for the group. Post: after gapDays without one, at the week end;
 *   tone sharp with chance sharp * temperament / 20, proud with chance proud, else sober.
 *   Statement: delay days after the occasion with chance[subject]; stance from
 *   lot + (temperament of the leader - 10) / 20: hard from hardAt, open below openAt, else firm.
 */

const num = z.number();
const prob = z.number().min(0).max(1);
const days = z.number().int().min(0);

export const OUTLET_KINDS = ['daily', 'web', 'radio', 'tv'] as const;
export type OutletKind = (typeof OUTLET_KINDS)[number];
export const NEWS_SCOPES = ['local', 'national'] as const;

export const POST_TOPICS = ['nextHome', 'nextAway', 'win', 'noWin', 'rivals', 'community', 'club'] as const;
export type PostTopic = (typeof POST_TOPICS)[number];
export const POST_TONES = ['sober', 'proud', 'sharp'] as const;
export type PostTone = (typeof POST_TONES)[number];

export const STATEMENT_SUBJECTS = ['clash', 'sanction', 'restrictions', 'club', 'crisis'] as const;
export type StatementSubject = (typeof STATEMENT_SUBJECTS)[number];
export const STATEMENT_STANCES = ['open', 'firm', 'hard'] as const;
export type StatementStance = (typeof STATEMENT_STANCES)[number];

const perTone = <T extends z.ZodType>(v: T) => z.object({ sober: v, proud: v, sharp: v });
const perStance = <T extends z.ZodType>(v: T) => z.object({ open: v, firm: v, hard: v });
const wordStats = { image: num, respect: num, reputation: num, heat: num };

export const mediaBalanceSchema = z.object({
  neutralImage: z.number().min(0).max(100),
  tone: z.object({
    outlet: num,
    image: num,
    ideology: z.number().min(0),
    skill: num,
    noise: z.number().min(0),
    shiftAt: z.number().positive(),
    effect: z.object({ local: num, national: num }),
  }),
  followers: z.object({
    perMember: z.number().positive(),
    base: num,
    perReputation: num,
    rate: prob,
    noise: prob,
    idleDays: days,
    idle: prob,
    reach: z.object({ min: z.number().positive(), max: z.number().positive() }),
    recruits: num,
    history: z.number().int().min(1),
    milestones: z.array(z.number().int().positive()),
  }),
  posts: z.object({
    pauseDays: days,
    topicDays: days,
    aheadDays: days,
    resultDays: days,
    tones: perTone(z.object({ ...wordStats, followers: num, crisis: prob })),
    risk: z.object({ nextHome: num, nextAway: num, win: num, noWin: num, rivals: num, community: num, club: num }),
    viral: z.object({ chance: prob, followers: num, reputation: num }),
    club: perTone(num),
    insult: num,
    /** Shown risk: medium from, high from (crisis chance). */
    hint: z.object({ medium: prob, high: prob }),
    kept: z.number().int().min(1),
  }),
  statements: z.object({
    pauseDays: days,
    occasionDays: days,
    clubDays: days,
    stances: perStance(z.object({ ...wordStats, club: num })),
    weights: z.object({ clash: num, sanction: num, restrictions: num, club: num, crisis: num }),
    inflation: z.number().min(0),
    inflationDays: days,
    kept: z.number().int().min(1),
  }),
  crisis: z.object({
    start: z.object({ image: num, followers: prob }),
    weekly: z.object({ image: num, followers: prob }),
    days: z.number().int().min(1),
    restDays: days,
    end: perStance(prob),
    endSkill: num,
  }),
  npc: z.object({
    gapDays: days,
    sharp: prob,
    proud: prob,
    delay: z.object({ min: z.number().int().min(1), max: z.number().int().min(1) }),
    chance: z.object({ clash: prob, sanction: prob, restrictions: prob, club: prob, crisis: prob }),
    hardAt: num,
    openAt: num,
  }),
});
export type MediaBalance = z.infer<typeof mediaBalanceSchema>;

export const outletsFileSchema = z
  .object({
    outlets: z
      .array(
        z.object({
          id: idSchema,
          /** Proper noun: the same in every language. */
          name: z.string().min(1),
          kind: z.enum(OUTLET_KINDS),
          scope: z.enum(NEWS_SCOPES),
          stance: z.number().min(-1).max(1),
          weight: z.number().positive(),
        }),
      )
      .min(1),
    pins: z.record(z.string(), idSchema),
    topics: z.array(z.object({ prefix: z.string().min(1), lean: z.union([z.literal(-1), z.literal(0), z.literal(1)]) })),
  })
  .superRefine((f, ctx) => {
    const ids = new Set(f.outlets.map((o) => o.id));
    if (ids.size !== f.outlets.length) ctx.addIssue({ code: 'custom', path: ['outlets'], message: 'Duplicate outlet id' });
    for (const scope of NEWS_SCOPES)
      if (!f.outlets.some((o) => o.scope === scope)) ctx.addIssue({ code: 'custom', path: ['outlets'], message: `No ${scope} outlet` });
    for (const [key, id] of Object.entries(f.pins))
      if (!ids.has(id)) ctx.addIssue({ code: 'custom', path: ['pins', key], message: `Unknown outlet ${id}` });
  });
export type OutletsFile = z.infer<typeof outletsFileSchema>;
export type OutletDef = OutletsFile['outlets'][number];
