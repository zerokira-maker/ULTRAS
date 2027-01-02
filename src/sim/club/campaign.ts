/**
 * Our group contests the coach or the president. Formulas: header of src/data/schemas/clubBalance.ts
 * (`campaign`). The pressure only adds a small chance to what results already say: a team that does
 * well makes it worthless. The campaigns of the NPC leader and the vote of the board are in npc.ts.
 *
 *   clubForm / campaignNeed         position against the expected one, how much results justify it
 *   campaignBlock / picketBlock / endBlock   why it cannot be done now
 *   openCampaign / endCampaign / picket      the leader's acts
 *   recordProtest / protestFatigue           what a match leaves (support/matchday.ts)
 *   pressedCoach                             extra chance read by the weekly check of the coaches
 *   settleCampaign / closeCampaign           left alone for too long, over with the season
 *   targetGone                               coach or president left
 */
import { activeGroup } from '@/sim/group/queries';
import { isMatchday } from '@/core/agenda';
import { addDays, diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { CampaignTarget } from '@/data/schemas/clubBalance';
import type { ProtestType } from '@/data/schemas/matchdayBalance';
import { commonFor, commonShare } from '@/sim/curva/common';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { expectedRanks } from '@/sim/football/coach';
import { clamp, round1 } from '@/sim/football/math';
import { allTables, clubState, findMatch } from '@/sim/football/state';
import { computeStandings, isTableComplete, standingsSalt } from '@/sim/football/standings';
import type { Group } from '@/sim/group/types';
import { fullName } from '@/sim/members/people';
import { withdrawDecision } from '@/sim/events/engine';
import type { Match } from '@/sim/football/types';
import { addClubRelation } from '@/sim/support/planBase';
import { clubNews, tellGroup } from './news';
import { homeSchedule, sectorClosed } from './sector';
import { clubAffairs, nameOf, tellStory } from './state';
import { shift, shiftMorale } from './stats';
import type { Campaign } from './types';
import { clubGroup, type ClubError } from './who';

/** Ballot of the protagonist, fired by npc.ts. */
export const VOTE_EVENT = 'club-campaign-vote';

/* -------------------------------------------------------------- results */

export interface ClubForm {
  /** Rounds played by our club this season. */
  rounds: number;
  /** Position - expected rank: > 0 = worse than it should. */
  gap: number;
  /** The league is over. */
  over: boolean;
}

export function clubForm(world: World, data: GameData): ClubForm {
  const us = world.followedClubId;
  const table = allTables(world).find((t) => t.clubIds.includes(us));
  if (!table) return { rounds: 0, gap: 0, over: true };
  const salt = standingsSalt(world.seed, world.football.season, table.id);
  const row = computeStandings(table, data.balance.football, salt).find((r) => r.clubId === us);
  const gap = row ? row.pos - (expectedRanks(world, table.clubIds).get(us) ?? row.pos) : 0;
  return { rounds: row?.played ?? 0, gap, over: isTableComplete(table) };
}

/** 0-1. */
export function campaignNeed(world: World, data: GameData): number {
  const cfg = data.balance.club.campaign;
  const { rounds, gap } = clubForm(world, data);
  return rounds < cfg.minRounds ? 0 : clamp((gap + cfg.needOffset) / cfg.needRange, 0, 1);
}

/** Chance that the target goes at this check, on top of what would happen anyway. */
export function campaignChance(world: World, data: GameData, target: CampaignTarget): number {
  const c = world.clubAffairs?.campaign;
  if (c?.stage !== 'on' || c.target !== target || c.pressure <= 0) return 0;
  const { max: top } = data.balance.football.attributeScale;
  const { patienceNeutral } = data.balance.football.coachSacking;
  const { patience } = clubState(world, world.followedClubId).president.character;
  const yielding = (top + 1 - patience) / (top + 1 - patienceNeutral);
  const chance = (data.balance.club.campaign[target].max * c.pressure) / 100;
  return clamp(chance * campaignNeed(world, data) * yielding, 0, 1);
}

export function pressedCoach(world: World, data: GameData): { clubId: string; chance: number } | null {
  const chance = campaignChance(world, data, 'coach');
  return chance > 0 ? { clubId: world.followedClubId, chance } : null;
}

/* ---------------------------------------------------------------- rules */

/** The campaign in force: not the one the board is still voting. */
export function activeCampaign(world: World): Campaign | null {
  const c = world.clubAffairs?.campaign;
  return c?.stage === 'on' ? c : null;
}

export const targetName = (world: World, target: CampaignTarget): string =>
  nameOf(clubState(world, world.followedClubId)[target]);

export const isStale = (world: World, data: GameData, c: Campaign): boolean =>
  diffDays(c.since, world.date) >= data.balance.club.campaign.staleDays;

export function campaignBlock(world: World, data: GameData): ClubError | null {
  const a = world.clubAffairs;
  if (a?.campaign) return 'campaignOn';
  // One voice at a time (sim/movement/rules.ts looks here the other way round).
  if (world.movement?.campaign) return 'movementOn';
  if (a?.nextCampaignOn && world.date < a.nextCampaignOn) return 'campaignPause';
  const { rounds, over } = clubForm(world, data);
  return over || rounds < data.balance.club.campaign.minRounds ? 'tooEarly' : null;
}

const own = (world: World, groupId: string): boolean => activeCampaign(world)?.groupId === groupId;

export const endBlock = (world: World, groupId: string): ClubError | null => (own(world, groupId) ? null : 'noCampaign');

export function picketBlock(world: World, groupId: string): ClubError | null {
  if (!own(world, groupId)) return 'noCampaign';
  const next = world.clubAffairs?.nextPicketOn;
  if (next && world.date < next) return 'picketPause';
  return isMatchday(world) ? 'matchToday' : null;
}

/* ------------------------------------------------------- start and end */

/** `told`: the vote of the board has already said it. */
export function openCampaign(ctx: SimContext, group: Group, leaderId: string, target: CampaignTarget, told = false): void {
  const { world, data } = ctx;
  const { date } = world;
  const name = targetName(world, target);
  clubAffairs(world, data).campaign = {
    target,
    groupId: group.id,
    leaderId,
    stage: 'on',
    since: date,
    dueOn: date,
    lastActOn: date,
    pressure: 0,
  };
  tellStory(world, data, { kind: 'campaign', target, name });
  const leader = world.members[leaderId];
  const params = { leader: leader ? fullName(leader) : '', name };
  if (!told) tellGroup(ctx, group.id, `campaign.start.${target}`, params, leaderId !== world.protagonistId);
  clubNews(ctx, `campaign-${target}`, { group: group.name, name });
}

/** Protests the leader wrote in plans still to be played (npc.ts) go away with the campaign. */
function dropPlannedProtests(world: World): void {
  for (const plan of Object.values(world.matchdayPlans))
    if (plan.protestBy && plan.protest && !plan.prematch && !findMatch(world, plan.matchId)?.match.result) plan.protest = null;
}

function close(ctx: SimContext, c: Campaign, name: string, how: 'end' | 'idle' | 'won'): void {
  const { world, data } = ctx;
  const cfg = data.balance.club.campaign;
  const affairs = clubAffairs(world, data);
  affairs.campaign = null;
  affairs.nextCampaignOn = addDays(world.date, cfg.restDays);
  dropPlannedProtests(world);
  tellStory(world, data, { kind: 'campaignOver', target: c.target, name });
  const group = activeGroup(world, c.groupId);
  if (!group) return;
  if (how === 'idle') shift(group, { respect: cfg.idle });
  if (how === 'won') {
    const { morale, ...stats } = cfg.won;
    shift(group, stats);
    shiftMorale(world, group, morale);
    clubNews(ctx, `${c.target}-gone`, { group: group.name, name });
  }
  tellGroup(ctx, group.id, how === 'won' ? `campaign.won.${c.target}` : `campaign.${how}`, { name }, how !== 'end');
}

/** The leader stops it. A stale one has already worn the group out: it ends like an idle one. */
export function endCampaign(ctx: SimContext): void {
  const { world, data } = ctx;
  const c = activeCampaign(world);
  if (!c) return;
  const group = activeGroup(world, c.groupId);
  if (group && isStale(world, data, c)) shift(group, { respect: data.balance.club.campaign.idle });
  close(ctx, c, targetName(world, c.target), 'end');
}

/** The target left, whatever the reason. `name`: who left. */
export function targetGone(ctx: SimContext, target: CampaignTarget, name: string): void {
  const c = activeCampaign(ctx.world);
  if (c?.target !== target) return;
  close(ctx, c, name, c.pressure >= ctx.data.balance.club.campaign.wonPressure ? 'won' : 'end');
}

/* ----------------------------------------------------------------- acts */

export function pushPressure(c: Campaign, delta: number): void {
  c.pressure = round1(clamp(c.pressure + delta, 0, 100));
}

export function picket(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const c = activeCampaign(world);
  if (!c) return;
  const { pressure, relation, ...stats } = data.balance.club.campaign.picket;
  pushPressure(c, pressure);
  c.lastActOn = world.date;
  clubAffairs(world, data).nextPicketOn = addDays(world.date, data.balance.club.campaign.picketDays);
  addClubRelation(world, group.id, relation);
  shift(group, stats);
  tellGroup(ctx, group.id, 'picket.done', { name: targetName(world, c.target) });
}

/** Share of the curva that protests with the group: the groups that joined it, else its own people. */
function protestShare(world: World, group: Group, matchId: string): number {
  const together = commonFor(world, matchId, 'protest');
  if (together?.joined.includes(group.id)) return commonShare(world, together);
  const total = followedGroups(world).reduce((sum, g) => sum + sizeOf(g), 0);
  return total > 0 ? sizeOf(group) / total : 0;
}

/** What a match adds to the pressure. Without a campaign of this group, nothing. */
export function recordProtest(
  ctx: SimContext,
  group: Group,
  matchId: string,
  acts: { planned: ProtestType | null; /** Shown, with topic 'club'. */ banners: number; points: number },
): void {
  const { world, data } = ctx;
  const c = activeCampaign(world);
  if (!c || c.groupId !== group.id) return;
  const cfg = data.balance.club.campaign;
  const weight = cfg.minWeight + (1 - cfg.minWeight) * protestShare(world, group, matchId);
  const delta =
    (acts.planned ? cfg.protest[acts.planned] * weight : 0) + acts.banners * cfg.banner + acts.points * cfg.protestPoint;
  if (delta <= 0) return;
  pushPressure(c, delta);
  c.lastActOn = world.date;
}

/** A match with a planned protest: too many of them in a short time and the curva gets tired. */
export function protestFatigue(ctx: SimContext): { factor: number; cohesion: number } {
  const { world, data } = ctx;
  const cfg = data.balance.club.campaign.fatigue;
  const affairs = clubAffairs(world, data);
  affairs.protests = affairs.protests.filter((d) => diffDays(d, world.date) <= cfg.days);
  affairs.protests.push(world.date);
  return affairs.protests.length > cfg.free ? { factor: cfg.factor, cohesion: cfg.cohesion } : { factor: 1, cohesion: 0 };
}

/* ----------------------------------------------------------------- time */

/**
 * Days the group has let go by: from the first home match after its last act. A break, a run of
 * away matches, a closed sector or the end of the season are not its fault.
 */
function idleDays(world: World, data: GameData, c: Campaign): number {
  const { date } = world;
  const schedule = homeSchedule(world);
  if (clubForm(world, data).over && !schedule.some((m) => m.result === null && m.date >= date)) return 0;
  const closed = (m: Match): boolean =>
    sectorClosed(world, m) || world.matchReports.some((r) => r.matchId === m.id && r.curvaOut !== undefined);
  const missed = schedule.find((m) => m.date > c.lastActOn && m.date < date && !closed(m));
  return missed ? diffDays(missed.date, date) : 0;
}

/**
 * Season end, once coaches and presidents have been judged: nothing goes on over the summer. It ends
 * without a price (endCampaign), a vote in progress is dropped.
 */
export function closeCampaign(ctx: SimContext): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  if (affairs.campaign?.stage === 'vote') {
    affairs.campaign = null;
    withdrawDecision(world, VOTE_EVENT);
  } else endCampaign(ctx);
}

/** Day start. */
export function settleCampaign(ctx: SimContext): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  const c = affairs.campaign;
  if (!c) return;
  // Dissolved, or not the group of the protagonist any more: here we follow only that one.
  if (clubGroup(world)?.id !== c.groupId) closeCampaign(ctx);
  else if (c.stage !== 'on') return;
  else if (idleDays(world, data, c) >= data.balance.club.campaign.idleDays)
    close(ctx, c, targetName(world, c.target), 'idle');
  else if (diffDays(c.since, world.date) === data.balance.club.campaign.staleDays)
    tellGroup(ctx, c.groupId, 'campaign.stale', { name: targetName(world, c.target) });
}

export function decayPressure(world: World, data: GameData): void {
  const c = activeCampaign(world);
  if (c) c.pressure = round1(c.pressure * (1 - data.balance.club.campaign.decay));
}

/** Month end: what it costs to go on. */
export function payCampaign(world: World, data: GameData): void {
  const c = activeCampaign(world);
  const group = c && activeGroup(world, c.groupId);
  if (!c || !group) return;
  const cfg = data.balance.club.campaign;
  const { temper } = clubState(world, world.followedClubId).president.character;
  const { max: top } = data.balance.football.attributeScale;
  addClubRelation(world, group.id, cfg.relation[c.target] * (cfg.temperBase + (cfg.temperWeight * temper) / top));
  shift(group, { publicImage: cfg.publicImage });
  if (campaignNeed(world, data) === 0) shift(group, { respect: cfg.unneeded });
  if (isStale(world, data, c)) shift(group, cfg.stale);
}
