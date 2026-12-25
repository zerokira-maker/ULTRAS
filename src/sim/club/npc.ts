/**
 * Our group when the protagonist does not lead it (balance club.json `npc`): its leader asks the
 * club, starts a campaign when results are bad (the board votes when the protagonist sits in it),
 * writes the protests in the match plans and stops when results come back.
 */
import { addDays, diffDays, month } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { REQUEST_KINDS } from '@/data/schemas/clubBalance';
import { ROLE } from '@/data/schemas/content';
import { votersFor } from '@/sim/career/votes';
import { fireChainedEvent } from '@/sim/events/engine';
import { lot } from '@/sim/football/math';
import { allMatches } from '@/sim/football/state';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getRelation } from '@/sim/members/relations';
import { activeGroup, protagonistLeads } from '@/sim/rivals/ties';
import { planOf } from '@/sim/support/planBase';
import { activeCampaign, campaignBlock, campaignNeed, clubForm, endCampaign, openCampaign, targetName, VOTE_EVENT } from './campaign';
import { tellGroup } from './news';
import { openRequest, requestBlock } from './requests';
import { sectorClosed } from './sector';
import { clubAffairs } from './state';
import type { Campaign } from './types';
import { clubGroup, speakerOf } from './who';

export type CampaignVote = 'yes' | 'no' | 'abstain';

/** Positions below the expected rank: nothing to say before the table means something. */
function deficit(world: World, data: GameData): number {
  const { rounds, gap } = clubForm(world, data);
  return rounds < data.balance.club.campaign.minRounds ? 0 : gap;
}

function askSomething(ctx: SimContext, group: Group, leaderId: string): void {
  const { world, data } = ctx;
  const { requestMonths, requestChance } = data.balance.club.npc;
  // Who can speak with the club asks by himself, when he wants.
  if (typeof speakerOf(world, data) !== 'string' || !requestMonths.includes(month(world.date))) return;
  const key = [world.seed, world.date, lotKey('club', 'npcRequest')] as const;
  if (lot(...key) >= requestChance) return;
  const kinds = REQUEST_KINDS.filter((kind) => requestBlock(world, group.id, kind) === null);
  const kind = kinds[Math.floor(lot(...key, 'kind') * kinds.length)];
  if (kind) openRequest(ctx, group.id, leaderId, kind);
}

function startSomething(ctx: SimContext, group: Group, leaderId: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.club.npc;
  const { rounds, gap } = clubForm(world, data);
  if (campaignBlock(world, data) || rounds < cfg.minRounds || gap < cfg.gap) return;
  if (lot(world.seed, world.date, lotKey('club', 'npcCampaign')) >= cfg.campaignChance) return;
  const target = lot(world.seed, world.date, lotKey('club', 'npcTarget')) < cfg.presidentShare ? 'president' : 'coach';
  if (!votersFor(world, data, group.id, ROLE.groupLeader, 'board').some((v) => v.id === world.protagonistId)) {
    openCampaign(ctx, group, leaderId, target);
    return;
  }
  const { date } = world;
  const dueOn = addDays(date, cfg.voteDays);
  clubAffairs(world, data).campaign = {
    target,
    groupId: group.id,
    leaderId,
    stage: 'vote',
    since: date,
    dueOn,
    lastActOn: date,
    pressure: 0,
  };
  if (!fireChainedEvent(ctx, VOTE_EVENT, { actors: {}, params: {} }, 0)) answerCampaignVote(ctx, 'abstain');
  else {
    const decision = world.events.pending.findLast((d) => d.eventId === VOTE_EVENT);
    if (decision) decision.expiresOn = dueOn;
  }
}

/** Month end. */
export function npcMonth(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = clubGroup(world);
  const leaderId = group && groupLeaderId(group);
  if (!group || !leaderId || protagonistLeads(world, data, group.id)) return;
  askSomething(ctx, group, leaderId);
  startSomething(ctx, group, leaderId);
}

/* ---------------------------------------------------------------- vote */

/** By heads, the leader for it; on a tie his word decides. */
function boardApproves(world: World, data: GameData, c: Campaign, vote: CampaignVote): { yes: number; no: number } {
  const cfg = data.balance.club.npc.vote;
  const need = cfg.base + cfg.need * campaignNeed(world, data);
  const count = { yes: 0, no: 0 };
  for (const { id } of votersFor(world, data, c.groupId, ROLE.groupLeader, 'board')) {
    let ballot: CampaignVote = 'yes';
    if (id === world.protagonistId) ballot = vote;
    else if (id !== c.leaderId) {
      const noise = (2 * lot(world.seed, c.since, lotKey('club', 'campaignVote'), id) - 1) * cfg.noise;
      ballot = need + (cfg.relation * getRelation(world, id, c.leaderId)) / 100 + noise >= 0 ? 'yes' : 'no';
    }
    if (ballot !== 'abstain') count[ballot] += 1;
  }
  return count;
}

/** Effect campaignVote, or nobody answered. Without a vote in progress nothing happens. */
export function answerCampaignVote(ctx: SimContext, vote: CampaignVote): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  const c = affairs.campaign;
  if (c?.stage !== 'vote') return;
  affairs.campaign = null;
  const group = activeGroup(world, c.groupId);
  if (!group) return;
  const count = boardApproves(world, data, c, vote);
  const approved = count.yes >= count.no;
  const params = { ...count, name: targetName(world, c.target) };
  tellGroup(ctx, group.id, approved ? 'campaign.voteYes' : 'campaign.voteNo', params, true);
  if (approved) openCampaign(ctx, group, c.leaderId, c.target, true);
  else affairs.nextCampaignOn = addDays(world.date, data.balance.club.campaign.restDays);
}

/* ------------------------------------------------------------ campaign */

const npcCampaign = (ctx: SimContext): Campaign | null => {
  const c = activeCampaign(ctx.world);
  return c && !protagonistLeads(ctx.world, ctx.data, c.groupId) ? c : null;
};

/** Day start: the ballot that is late, then the protest of the next home matches. */
export function npcDay(ctx: SimContext): void {
  const { world, data } = ctx;
  const vote = world.clubAffairs?.campaign;
  if (vote?.stage === 'vote' && world.date > vote.dueOn) answerCampaignVote(ctx, 'abstain');
  const c = npcCampaign(ctx);
  if (!c) return;
  const { horizonDays } = data.balance.matchday.plan;
  for (const { match: m } of allMatches(world)) {
    if (m.home !== world.followedClubId || m.neutral || m.result || m.date < world.date) continue;
    if (diffDays(world.date, m.date) > horizonDays || sectorClosed(world, m)) continue;
    const plan = planOf(world, m.id);
    // Once a match: never over what the protagonist sets or takes away.
    if (plan.protest || plan.protestBy || plan.prematch) continue;
    plan.protest = data.balance.club.npc.protest;
    plan.protestBy = c.leaderId;
  }
}

/** Week end: results are back, or it has lasted enough. */
export function npcWeek(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.club.npc;
  const c = npcCampaign(ctx);
  if (!c) return;
  const tired = diffDays(c.since, world.date) >= cfg.maxDays;
  if (tired || deficit(world, data) < cfg.endGap) endCampaign(ctx);
}
