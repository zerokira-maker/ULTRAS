/**
 * The table of the leaders: a decision of the whole curva for one match (rules in common.ts).
 *
 *   proposeCommon(ctx, kind)       the protagonist's command (commands.ts): capo ultras alone, else a vote
 *   answerCommonVote(ctx, vote)    his ballot on the proposal of an NPC hegemon (effect curvaVote)
 *   settleCommon(ctx)              day start: ballot not given in time; after the match, bond and respect
 *   npcCommon(ctx)                 day start: the NPC hegemon proposes
 *
 * Ballots are lots, the engine RNG only picks the wording of the messages.
 */
import { addDays, month } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { CommonKind } from '@/data/schemas/curvaBalance';
import { fireChainedEvent } from '@/sim/events/engine';
import { sectorClosed } from '@/sim/club/sector';
import { tripForbidden } from '@/sim/politics/measures';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot, round1 } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { commonLeaning, commonMatch, curvaVoice, inConflict, ownGroup, stillOn, type CommonProposal } from './common';
import { tell } from './news';
import { followedGroups } from './queries';
import { changeCurvaRelation, changeLasting } from './relations';
import { curvaState, tellStory } from './state';
import type { CommonDecision } from './types';

export type CurvaBallot = 'yes' | 'no' | 'abstain';

const VOTE_EVENTS = { support: 'curva-common-vote-support', trip: 'curva-common-vote-trip' } as const;

const nameOf = (world: World, id: string): string => world.groups[id]?.name ?? '';

function opponentName(ctx: SimContext, matchId: string): string {
  const match = findMatch(ctx.world, matchId)?.match;
  if (!match) return '';
  return clubDef(ctx.data, match.home === ctx.world.followedClubId ? match.away : match.home).name;
}

/* ------------------------------------------------------------ decisions */

/** Puts a proposal on the table, open until today. */
function open(world: World, matchId: string, p: CommonProposal): CommonDecision {
  const decision: CommonDecision = { matchId, ...p, stage: 'vote', dueOn: world.date, joined: [], settled: false };
  curvaState(world).common = decision;
  return decision;
}

/** Everybody not in open conflict with the proposer's group takes part, but `out`. */
function approve(ctx: SimContext, c: CommonDecision, out: string | null = null): void {
  const { world, data } = ctx;
  c.stage = 'approved';
  c.joined = followedGroups(world)
    .filter((g) => g.id !== out && !inConflict(world, g.id, c.groupId))
    .map((g) => g.id);
  tellStory(world, data, { kind: 'common', group: nameOf(world, c.groupId), common: c.kind });
}

function reject(ctx: SimContext, c: CommonDecision): void {
  c.stage = 'rejected';
  c.settled = true;
  tellStory(ctx.world, ctx.data, { kind: 'commonRejected', group: nameOf(ctx.world, c.groupId), common: c.kind });
}

/** The capo ultras decides alone: who was against resents it. */
function decideAlone(ctx: SimContext, c: CommonDecision): void {
  const { world, data } = ctx;
  const against = commonLeaning(world, data, c).filter((l) => l.utility < 0);
  approve(ctx, c);
  for (const { group } of against)
    changeCurvaRelation(world, data, world.followedClubId, group.id, c.groupId, data.balance.curva.common.alone.relation);
  tell(ctx, `alone.${c.kind}`, { group: nameOf(world, c.groupId), opponent: opponentName(ctx, c.matchId) });
}

/**
 * The leaders vote by heads, the proposer's group for. On a tie the ballot of the hegemon decides;
 * if it has none, the proposal does not pass. `own`: ballot of the protagonist, for the group he leads.
 */
function vote(ctx: SimContext, c: CommonDecision, own: CurvaBallot = 'abstain'): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.common;
  const ballots = new Map<string, CurvaBallot>([[c.groupId, 'yes']]);
  let ownGroupId: string | null = null;
  for (const { group, utility } of commonLeaning(world, data, c)) {
    if (groupLeaderId(group) === world.protagonistId) {
      ownGroupId = group.id;
      ballots.set(group.id, own);
      continue;
    }
    const draw = lot(world.seed, world.date, lotKey('curva', 'commonVote'), group.id);
    ballots.set(group.id, utility + (2 * draw - 1) * cfg.vote.noise >= 0 ? 'yes' : 'no');
  }
  const count = (b: CurvaBallot): number => [...ballots.values()].filter((x) => x === b).length;
  const yes = count('yes');
  const no = count('no');
  const hegemon = world.fanbases[world.followedClubId]?.hegemonGroupId ?? '';
  const passed = yes === no ? ballots.get(hegemon) === 'yes' : yes > no;

  if (passed) {
    // The protagonist who voted against keeps his group out: his choice.
    approve(ctx, c, own === 'no' ? ownGroupId : null);
    for (const [id, ballot] of ballots)
      if (ballot === 'no') changeCurvaRelation(world, data, world.followedClubId, id, c.groupId, cfg.outvoted.relation);
  } else reject(ctx, c);

  const params = { group: nameOf(world, c.groupId), yes, no, opponent: opponentName(ctx, c.matchId) };
  if (c.proposerId === world.protagonistId) tell(ctx, `${passed ? 'yes' : 'no'}.${c.kind}`, params, { important: true });
  else if (getProtagonist(world).groupId) tell(ctx, `${passed ? 'npcYes' : 'npcNo'}.${c.kind}`, params);
}

/** Checked by the caller: commonBlock(). */
export function proposeCommon(ctx: SimContext, kind: CommonKind): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.common;
  const group = ownGroup(world);
  const match = commonMatch(world, data, cfg.horizonDays);
  if (!group || !match) return;
  const decision = open(world, match.matchId, { kind, groupId: group.id, proposerId: world.protagonistId });
  curvaState(world).nextCommonOn = addDays(world.date, cfg.pauseDays);
  if (curvaVoice(world) === 'capo') decideAlone(ctx, decision);
  else vote(ctx, decision);
}

export function answerCommonVote(ctx: SimContext, ballot: CurvaBallot): void {
  const c = ctx.world.curva?.common;
  if (c?.stage === 'vote' && !c.settled) vote(ctx, c, ballot);
}

/* ------------------------------------------------------------- the match */

export function settleCommon(ctx: SimContext): void {
  const { world, data } = ctx;
  const c = world.curva?.common;
  if (!c || c.settled) return;
  if (c.stage === 'vote') {
    // The group that proposed it is gone.
    if (!followedGroups(world).some((g) => g.id === c.groupId)) c.settled = true;
    else if (world.date > c.dueOn) answerCommonVote(ctx, 'abstain');
    return;
  }
  const match = findMatch(world, c.matchId)?.match;
  if (match && match.date >= world.date) return;
  c.settled = true;
  if (!match?.result || !stillOn(world, ctx.data, c)) return;
  const joined = followedGroups(world).filter((g) => c.joined.includes(g.id));
  if (c.kind === 'support')
    for (const { id, stats } of joined)
      if (id !== c.groupId) stats.respect = round1(clamp(stats.respect + data.balance.curva.common.support.respect, 0, 100));
  joined.forEach((a, i) => {
    for (const b of joined.slice(i + 1)) changeLasting(world, data, a.id, b.id, { bond: data.balance.curva.common.bond });
  });
}

/* ------------------------------------------------------------ NPC hegemon */

/** Months of this season with a proposal of the hegemon. */
function npcMonths(world: World, data: GameData): number[] {
  const { perSeason, months } = data.balance.curva.common.npc;
  const u = (key: 'npcCount' | 'npcMonth', m = 0): number => lot(world.seed, world.season, lotKey('curva', key), m);
  const n = perSeason.min + Math.floor(u('npcCount') * (perSeason.max - perSeason.min + 1));
  return [...months].sort((a, b) => u('npcMonth', a) - u('npcMonth', b)).slice(0, n);
}

/** It already had its say for the matches of this month (story of the curva). */
function alreadyProposed(world: World, data: GameData, group: Group, matchDate: string): boolean {
  const from = addDays(`${matchDate.slice(0, 7)}-01`, -data.balance.curva.common.npc.leadDays);
  return curvaState(world).story.some((e) => e.common !== undefined && e.group === group.name && e.date >= from);
}

/** What the hegemon would propose today, null = nothing. */
function npcProposal(world: World, data: GameData): (CommonProposal & { matchId: string; opponentId: string; lastDay: string }) | null {
  const cfg = data.balance.curva.common.npc;
  const match = commonMatch(world, data, cfg.leadDays);
  if (!match || sectorClosed(world, { id: match.matchId }) || tripForbidden(world, data, match.matchId) || !npcMonths(world, data).includes(month(match.date))) return null;
  const lastDay = addDays(match.date, -cfg.closeDays);
  const group = followedGroups(world).find((g) => g.id === world.fanbases[world.followedClubId]?.hegemonGroupId);
  const leader = group ? groupLeaderId(group) : null;
  if (!group || !leader || leader === world.protagonistId || world.date > lastDay) return null;
  const last = world.curva?.common;
  if (last && (!last.settled || last.matchId === match.matchId)) return null;
  if (alreadyProposed(world, data, group, match.date)) return null;
  if (!followedGroups(world).some((g) => g.id !== group.id && !inConflict(world, g.id, group.id))) return null;
  const u = lot(world.seed, world.season, lotKey('curva', 'npcKind'), month(match.date));
  const planned = !match.home && world.matchdayPlans[match.matchId]?.travel?.status === 'planned';
  const kind = cfg.kinds[Math.floor(u * cfg.kinds.length)] === 'trip' && planned ? 'trip' : 'support';
  return { kind, groupId: group.id, proposerId: leader, matchId: match.matchId, opponentId: match.clubId, lastDay };
}

/** Asks the protagonist, when he leads one of the groups that vote. false = the others vote at once. */
function askBallot(ctx: SimContext, c: CommonDecision, opponentId: string, lastDay: string): boolean {
  const { world, data } = ctx;
  const mine = ownGroup(world);
  if (!mine || groupLeaderId(mine) !== world.protagonistId || inConflict(world, mine.id, c.groupId)) return false;
  const eventId = VOTE_EVENTS[c.kind === 'trip' ? 'trip' : 'support'];
  const scope = {
    actors: { proposer: c.proposerId },
    params: { opponent: clubDef(data, opponentId).name },
    clubs: { opponent: opponentId },
    groups: { other: c.groupId },
  };
  if (!fireChainedEvent(ctx, eventId, scope, 0)) return false;
  const pending = world.events.pending.findLast((d) => d.eventId === eventId);
  if (!pending) return false;
  const due = addDays(world.date, data.balance.curva.common.npc.voteDays);
  c.dueOn = due < lastDay ? due : lastDay;
  pending.expiresOn = c.dueOn;
  return true;
}

export function npcCommon(ctx: SimContext): void {
  const p = npcProposal(ctx.world, ctx.data);
  if (!p) return;
  const decision = open(ctx.world, p.matchId, { kind: p.kind, groupId: p.groupId, proposerId: p.proposerId });
  if (!askBallot(ctx, decision, p.opponentId, p.lastDay)) vote(ctx, decision);
}
