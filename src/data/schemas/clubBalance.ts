import { z } from 'zod';

/**
 * Schema of src/data/balance/club.json (sez. 15): what our group can get from the club, how far the
 * curva can push a coach or a president, what a closed sector means. The relation itself
 * (-100..100) lives in ClubState.relationWithGroups. All draws are lots; a new person (president,
 * SLO) is generated from its own seeded stream, never from the engine RNG.
 *
 * `slo`: the liaison officer of the followed club, 1-20 openness = normal(mean, stdev). `leaves`:
 *   chance he goes every season end; a new president replaces him with chance `withPresident`.
 *
 * `requests`: asked by our group to the SLO, one at a time (sim/club/requests.ts). P(yes) = logistic(slope * s)
 *   s = base[kind] + relation * club relation / 100 + openness * (slo - 10) / 10
 *     + skill * (mean(negotiation, communication) of who asks - 10) / 10
 *     - sanction * sanctions in the last `sanctionDays` days (at most sanctionMax)
 *     - pressure * pressure / 100
 *   Yes: the agreement lasts until the season ends (see agreements.nextSeasonFrom), group respect +=
 *   granted.respect (the curva does not like who is too close to the club), relation += granted.relation. No: relation += refused.relation.
 *   Pauses: `pauseDays` between two answers, `restDays` for the same kind after a no.
 *   A campaign against the president blocks every request.
 *
 * `talk`: a frank word with the SLO, only while the relation is below `maxRelation`. Same s without the
 *   sanctions, own base. Yes: relation += success, no: += failure; group respect += respect either way.
 *
 * `agreements`: what they give (read by trips, choreographies, gates, tickets).
 *   tickets       home ticket of the protagonist x home, ticket of the guest sector x away
 *   storage       preparation days of a choreography x prepDays, its cost x cost
 *   choreography  the club never denies its authorization
 *   banners       banners stopped at the gate and gate delays x gate
 *   breach[act]: chance that each agreement is withdrawn after a fine, a closure, a planned protest;
 *   nextSeasonFrom: an agreement made in the last days of the season lasts until the end of the next one.
 *   perAgreement: the relation lost in a sanction or a protest is x (1 + perAgreement * agreements).
 *
 * `campaign`: our group contests the coach or the president. Pressure 0-100 (one number, of the campaign):
 *   match with a planned protest: + protest[type] * weight, weight = minWeight + (1 - minWeight) * share
 *   of the curva that protests; every banner shown with topic 'club' + banner, every live protest point
 *   + protestPoint; picket + picket. Every week: pressure *= 1 - decay. Protests without a campaign do not count.
 *   need     = clamp((position - expected rank + needOffset) / needRange, 0, 1), 0 before `minRounds` rounds
 *   yielding = (21 - patience of the president) / 11
 *   coach      weekly: sack chance += coach.max * pressure / 100 * need * yielding
 *   president  monthly: leaves with chance president.max * pressure / 100 * need * yielding
 *   price, every month end: relation += relation[target] * (temperBase + temperWeight * temper / 20),
 *   public image += publicImage; when need = 0: respect += unneeded; after `staleDays`: cohesion and
 *   respect += stale. Without an act for `idleDays` from the first open home
 *   match after the last one the campaign ends: respect += idle. These days do not count once the
 *   season has no home match left; at season end it is closed without a price (a stale one pays idle).
 *   won (the target goes while pressure >= wonPressure): `won` for our group, morale of its members.
 *   Pauses: `restDays` between two campaigns, `picketDays` between two pickets.
 *   fatigue: from the (free + 1)-th match with a planned protest in `days` days the respect and
 *   reputation it gives are x factor, and cohesion += cohesion.
 *
 * `president`: every season end, every club: leaves with chance base + perYear * max(0, age - fromAge),
 *   at most max. A new president of the followed club: relations *= keepRelation, each agreement is
 *   withdrawn with chance dropAgreement.
 *
 * `closure`: the curva stays out of the next home match. The leader decides `leadDays` before it (NPC:
 *   outside with chance npcOutside). Support index of our side = stadium (+ outsideShare * its usual
 *   value when the curva sings outside). `outside` / `home`: what it does to the groups of our
 *   curva; incident: something happens outside the gates.
 *
 * `npc`: our leader when he is not the protagonist. In `requestMonths` he asks something with chance
 *   requestChance; when the team is `gap` or more positions below its rank (from `minRounds` rounds
 *   on) he starts a campaign with chance campaignChance a month, for at most `maxDays` or until the
 *   gap is under `endGap`: `protest` in the plan of the home matches that have none. The board
 *   votes when the protagonist sits in it.
 *
 * `others`: relation of the club with the other groups of our curva, every month end:
 *   target    = mean + spread * (2 * lot(seed, group) - 1)          constant for the group
 *   relation += pull * (target - relation) + noise * (2 * lot(seed, date, group) - 1)
 *   Ours has no such target: it moves with what it does and, like that of every group, with the
 *   monthly drift of group.json (sim/group/standing.ts).
 */

const num = z.number();
const prob = z.number().min(0).max(1);
const days = z.number().int().min(0);

export const REQUEST_KINDS = ['tickets', 'storage', 'choreography', 'banners'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export const CAMPAIGN_TARGETS = ['coach', 'president'] as const;
export type CampaignTarget = (typeof CAMPAIGN_TARGETS)[number];

const stats = z.object({ respect: num, reputation: num, cohesion: num, morale: num });
const closureStats = z.object({ respect: num, cohesion: num, morale: num, heat: num, relation: num });

export const clubBalanceSchema = z.object({
  slo: z.object({ mean: num, stdev: num, leaves: prob, withPresident: prob }),
  requests: z.object({
    base: z.object({ tickets: num, storage: num, choreography: num, banners: num }),
    slope: z.number().positive(),
    relation: num,
    openness: num,
    skill: num,
    sanction: num,
    sanctionDays: days,
    sanctionMax: z.number().int().min(1),
    pressure: num,
    /** The answer comes after this many days (lot). */
    answerDays: z.object({ min: z.number().int().min(1), max: z.number().int().min(1) }),
    pauseDays: days,
    restDays: days,
    granted: z.object({ respect: num, relation: num }),
    refused: z.object({ relation: num }),
    /** Shown odds: low below `low`, high from `high`. */
    moods: z.object({ low: prob, high: prob }),
  }),
  talk: z.object({ base: num, maxRelation: num, success: num, failure: num, respect: num, pauseDays: days }),
  agreements: z.object({
    tickets: z.object({ home: prob, away: prob }),
    storage: z.object({ prepDays: prob, cost: prob }),
    banners: z.object({ gate: prob }),
    breach: z.object({ fine: prob, closure: prob, protest: prob }),
    perAgreement: z.number().min(0),
    nextSeasonFrom: days,
  }),
  campaign: z.object({
    protest: z.object({ silence: num, strike: num, walkout: num }),
    minWeight: prob,
    banner: num,
    protestPoint: num,
    picket: z.object({ pressure: num, relation: num, respect: num, heat: num, publicImage: num }),
    decay: prob,
    needOffset: num,
    needRange: z.number().positive(),
    minRounds: z.number().int().min(0),
    coach: z.object({ max: prob }),
    president: z.object({ max: prob }),
    relation: z.object({ coach: num, president: num }),
    temperBase: num,
    temperWeight: num,
    publicImage: num,
    unneeded: num,
    staleDays: days,
    stale: z.object({ cohesion: num, respect: num }),
    idleDays: days,
    idle: num,
    wonPressure: num,
    won: stats,
    restDays: days,
    picketDays: days,
    fatigue: z.object({ days, free: z.number().int().min(0), factor: prob, cohesion: num }),
  }),
  president: z.object({
    base: prob,
    fromAge: num,
    perYear: prob,
    max: prob,
    keepRelation: prob,
    dropAgreement: prob,
  }),
  closure: z.object({
    leadDays: days,
    stadium: z.number().min(0).max(100),
    outsideShare: prob,
    npcOutside: prob,
    outside: closureStats,
    home: closureStats,
    incident: z.object({ chance: prob, heat: num, publicImage: num }),
  }),
  npc: z.object({
    requestMonths: z.array(z.number().int().min(1).max(12)).min(1),
    requestChance: prob,
    gap: num,
    endGap: num,
    minRounds: z.number().int().min(0),
    campaignChance: prob,
    /** Of the campaigns he starts, the ones against the president. */
    presidentShare: prob,
    maxDays: days,
    protest: z.enum(['silence', 'strike', 'walkout']),
    vote: z.object({ base: num, need: num, relation: num, noise: num }),
    voteDays: days,
  }),
  /** Newest episodes kept in the story, sanctions kept in ClubState.sanctions (seasons). */
  others: z.object({ mean: num, spread: z.number().min(0), pull: prob, noise: z.number().min(0) }),
  keep: z.object({ episodes: z.number().int().min(1), sanctionSeasons: z.number().int().min(1) }),
});
export type ClubBalance = z.infer<typeof clubBalanceSchema>;
