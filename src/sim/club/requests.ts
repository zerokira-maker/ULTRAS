/**
 * Asking the club for something, and talking with its liaison officer. Formulas: header of
 * src/data/schemas/clubBalance.ts (`requests`, `talk`). Every answer is a lot of seed and date.
 */
import { activeGroup } from '@/sim/group/queries';
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { RequestKind } from '@/data/schemas/clubBalance';
import { clubState } from '@/sim/football/state';
import { lot } from '@/sim/football/math';
import { addClubRelation, clubRelation } from '@/sim/support/planBase';
import { grantAgreement, hasAgreement } from './agreements';
import { clubNews, tellGroup } from './news';
import { clubAffairs, freshAffairs, nameOf, tellStory } from './state';
import { shift } from './stats';
import type { ClubError } from './who';

/** Neutral value of an attribute. */
const AVERAGE = 10;
const logistic = (x: number): number => 1 / (1 + Math.exp(-x));

/** What both a request and a talk depend on: relation, SLO, who speaks, campaign in progress. */
function listening(world: World, data: GameData, groupId: string, speakerId: string): number {
  const cfg = data.balance.club.requests;
  const { slo, campaign } = world.clubAffairs ?? freshAffairs(world, data);
  const a = world.members[speakerId]?.attributes;
  const skill = a ? (a.negotiation + a.communication) / 2 : AVERAGE;
  const pressure = campaign?.stage === 'on' && campaign.groupId === groupId ? campaign.pressure : 0;
  return (
    (cfg.relation * clubRelation(world, groupId)) / 100 +
    (cfg.openness * (slo.openness - AVERAGE)) / AVERAGE +
    (cfg.skill * (skill - AVERAGE)) / AVERAGE -
    (cfg.pressure * pressure) / 100
  );
}

/** Sanctions of the followed club in the last `days` days, of one kind or of any. */
export function recentSanctions(world: World, days: number, kind?: string): number {
  return clubState(world, world.followedClubId).sanctions.filter(
    (s) => diffDays(s.date, world.date) <= days && (kind === undefined || s.kind === kind),
  ).length;
}

const contested = (world: World, groupId: string): boolean => {
  const c = world.clubAffairs?.campaign;
  return c?.stage === 'on' && c.target === 'president' && c.groupId === groupId;
};

/* ------------------------------------------------------------- requests */

export function requestOdds(world: World, data: GameData, kind: RequestKind, groupId: string, speakerId: string): number {
  const cfg = data.balance.club.requests;
  if (contested(world, groupId)) return 0;
  const sanctions = Math.min(cfg.sanctionMax, recentSanctions(world, cfg.sanctionDays));
  return logistic(cfg.slope * (cfg.base[kind] + listening(world, data, groupId, speakerId) - cfg.sanction * sanctions));
}

export function requestBlock(world: World, groupId: string, kind: RequestKind): ClubError | null {
  const a = world.clubAffairs;
  if (a?.request) return 'waiting';
  if (hasAgreement(world, groupId, kind)) return 'active';
  if (a?.nextRequestOn && world.date < a.nextRequestOn) return 'pause';
  const rest = a?.restUntil[kind];
  if (rest !== undefined && world.date < rest) return 'rest';
  return contested(world, groupId) ? 'presidentCampaign' : null;
}

/** Checked by the caller: who asks and requestBlock(). */
export function openRequest(ctx: SimContext, groupId: string, askedBy: string, kind: RequestKind): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  const { min, max } = data.balance.club.requests.answerDays;
  const wait = min + Math.floor(lot(world.seed, world.date, lotKey('club', 'answerDay'), kind) * (max - min + 1));
  const dueOn = addDays(world.date, wait);
  affairs.request = { kind, groupId, askedBy, askedOn: world.date, dueOn };
  tellGroup(ctx, groupId, `asked.${kind}`, { slo: nameOf(affairs.slo), date: dueOn });
}

/** Day start: the answer that is due. */
export function settleRequest(ctx: SimContext): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  const r = affairs.request;
  if (!r || world.date < r.dueOn) return;
  affairs.request = null;
  const group = activeGroup(world, r.groupId);
  if (!group) return;
  const cfg = data.balance.club.requests;
  const slo = nameOf(affairs.slo);
  const yes = lot(world.seed, r.askedOn, lotKey('club', 'answer'), r.kind) < requestOdds(world, data, r.kind, group.id, r.askedBy);
  affairs.nextRequestOn = addDays(world.date, cfg.pauseDays);
  if (yes) {
    const { until } = grantAgreement(world, data, group.id, r.kind);
    shift(group, { respect: cfg.granted.respect });
    addClubRelation(world, group.id, cfg.granted.relation);
    tellGroup(ctx, group.id, `yes.${r.kind}`, { slo, date: until }, true);
    clubNews(ctx, 'agreement', { group: group.name });
  } else {
    affairs.restUntil[r.kind] = addDays(world.date, cfg.restDays);
    addClubRelation(world, group.id, cfg.refused.relation);
    tellStory(world, data, { kind: 'refused', request: r.kind });
    tellGroup(ctx, group.id, `no.${r.kind}`, { slo }, true);
  }
}

/* ----------------------------------------------------------------- talk */

export function talkOdds(world: World, data: GameData, groupId: string, speakerId: string): number {
  return logistic(data.balance.club.requests.slope * (data.balance.club.talk.base + listening(world, data, groupId, speakerId)));
}

export function talkBlock(world: World, data: GameData, groupId: string): ClubError | null {
  if (clubRelation(world, groupId) >= data.balance.club.talk.maxRelation) return 'notNeeded';
  const next = world.clubAffairs?.nextTalkOn;
  return next && world.date < next ? 'talkPause' : null;
}

/** Checked by the caller: who talks and talkBlock(). */
export function talk(ctx: SimContext, groupId: string, speakerId: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.club.talk;
  const affairs = clubAffairs(world, data);
  const good = lot(world.seed, world.date, lotKey('club', 'talk')) < talkOdds(world, data, groupId, speakerId);
  affairs.nextTalkOn = addDays(world.date, cfg.pauseDays);
  addClubRelation(world, groupId, good ? cfg.success : cfg.failure);
  const group = world.groups[groupId];
  if (group) shift(group, { respect: cfg.respect });
  tellStory(world, data, { kind: good ? 'talkGood' : 'talkBad' });
  tellGroup(ctx, groupId, good ? 'talk.yes' : 'talk.no', { slo: nameOf(affairs.slo) });
}
