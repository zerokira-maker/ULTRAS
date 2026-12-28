/**
 * Vote of no confidence (M10, sez. 9.2): from the board, with what it takes to lead, the protagonist asks the assembly
 * to choose between the leader of his group and him. Balance career.motion.
 *
 *   callMotion      once a season; the relation with the leader pays at once, the vote is `voteAfterDays` later
 *   advanceMotion   day start: void as soon as it makes no sense any more; the week before (event WEEK_EVENT); the vote
 *   motionSupport   what every voter thinks today, for the interface: no draw
 *
 *   u(voter, him) - u(voter, leader)  as every vote (votes.ts voterUtility)
 *     + push                  what the days before have moved (effect motionPush)
 *     - incumbent             changing leader is a risk: with two alike, they keep the one they have
 * Won: he leads the group, the old leader stays in it. Lost: respect, morale and relations, but he keeps
 * his place in the board. Void, at no cost: the group has another leader, or he has left it, or the board.
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { CommandResult } from '@/core/commands';
import { seasonOf, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { triggerEvent } from '@/sim/events/engine';
import { pushNews } from '@/sim/media/news';
import { clubDef } from '@/sim/football/defs';
import { clamp } from '@/sim/football/math';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { revokeRole } from './appointments';
import { grantProtagonistRole } from './promotion';
import { holdsOrImplies, memberLevel, roleDef } from './roles';
import type { Motion } from './types';
import { runVote, voterUtility, votersFor } from './votes';

/** Event of the week before the vote (src/data/events). */
export const WEEK_EVENT = 'motion-week';
const HISTORY = 10;

/** Why he cannot call one now; i18n error.motion.<code>. */
export const MOTION_BLOCKERS = ['noGroup', 'level', 'leads', 'noLeader', 'pending', 'season', 'requiresRole', 'respect', 'daysInGroup'] as const;
export type MotionBlocker = (typeof MOTION_BLOCKERS)[number];

export function motionBlockers(world: World, data: GameData): MotionBlocker[] {
  const p = getProtagonist(world);
  const group = p.groupId ? world.groups[p.groupId] : undefined;
  if (!group) return ['noGroup'];
  const out: MotionBlocker[] = [];
  const leader = groupLeaderId(group);
  if (leader === p.id) out.push('leads');
  else if (!leader) out.push('noLeader');
  if (memberLevel(data, p) < data.balance.career.motion.minLevel) out.push('level');
  if (p.career.motion) out.push('pending');
  if (p.career.motions.some((m) => m.season === world.season)) out.push('season');
  const { requires } = roleDef(data, ROLE.groupLeader);
  if (!requires.anyRole.some((r) => holdsOrImplies(data, p, r))) out.push('requiresRole');
  if (p.status.respect < requires.minRespect) out.push('respect');
  if ((p.joinedOn ? diffDays(p.joinedOn, world.date) : 0) < requires.minDaysInGroup) out.push('daysInGroup');
  return out;
}

export interface MotionVoter {
  id: string;
  weight: number;
  /** 0-1, how likely he is to vote for the protagonist. */
  yes: number;
}
export interface MotionSupport {
  /** 0-1, expected share of the assembly. */
  share: number;
  voters: MotionVoter[];
}

/** Two draws between -noise and noise decide a vote: how likely it is that their difference stays under `lead`. */
export function chanceOfVote(lead: number, noise: number): number {
  const w = 2 * noise;
  if (w <= 0) return lead > 0 ? 1 : 0;
  if (lead <= -w) return 0;
  if (lead >= w) return 1;
  return lead < 0 ? (lead + w) ** 2 / (2 * w * w) : 1 - (w - lead) ** 2 / (2 * w * w);
}

/** What every voter adds to what he thinks of the protagonist. */
const bias = (world: World, data: GameData): number =>
  (getProtagonist(world).career.motion?.push ?? 0) - data.balance.career.motion.incumbent;

export function motionSupport(world: World, data: GameData, group: Group, leaderId: string): MotionSupport {
  const p = getProtagonist(world);
  const extra = bias(world, data);
  let all = 0;
  let mine = 0;
  const voters: MotionVoter[] = [];
  for (const { id, weight } of votersFor(world, data, group.id, ROLE.groupLeader, 'assembly')) {
    if (id === p.id || id === leaderId) continue;
    const lead = voterUtility(world, data, id, p.id, ROLE.groupLeader) - voterUtility(world, data, id, leaderId, ROLE.groupLeader) + extra;
    const yes = chanceOfVote(lead, data.balance.career.votes.noise);
    voters.push({ id, weight, yes });
    all += weight;
    mine += weight * yes;
  }
  return { share: all > 0 ? mine / all : 0, voters };
}

/** How likely it is to pass, for the interface: never a number. */
export type MotionChance = 'low' | 'medium' | 'high';
export function motionChance(data: GameData, share: number): MotionChance {
  const { medium, high } = data.balance.career.motion.chances;
  return share >= high ? 'high' : share >= medium ? 'medium' : 'low';
}

const names = (world: World, group: Group, leaderId: string) => ({
  group: group.name,
  boss: world.members[leaderId] ? fullName(world.members[leaderId]) : '',
});

function tell(ctx: SimContext, key: string, group: Group, motion: Motion, extra: Record<string, string | number> = {}): void {
  const m = ctx.world.members[motion.leaderId];
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `motionMsg.${key}.title`),
    bodyKey: resolveText(ctx, `motionMsg.${key}.body`),
    params: { ...names(ctx.world, group, motion.leaderId), ...extra },
    important: true,
    ...(m && { people: [{ id: m.id, name: fullName(m) }] }),
  });
}

export function callMotion(ctx: SimContext): CommandResult {
  const { world, data } = ctx;
  const [blocker] = motionBlockers(world, data);
  if (blocker) return { ok: false, errorKey: `error.motion.${blocker}` };
  const cfg = data.balance.career.motion;
  const p = getProtagonist(world);
  const group = world.groups[p.groupId!]!;
  const leaderId = groupLeaderId(group)!;
  p.career.motion = { groupId: group.id, leaderId, calledOn: world.date, voteOn: addDays(world.date, cfg.voteAfterDays), push: 0 };
  changeRelation(world, p.id, leaderId, cfg.called.relation);
  tell(ctx, 'called', group, p.career.motion, { day: p.career.motion.voteOn });
  return { ok: true };
}

/** The same leader, the same group, and he is still in the board. */
function stands(world: World, data: GameData, motion: Motion): boolean {
  const p = getProtagonist(world);
  const group = world.groups[motion.groupId];
  if (!group || group.dissolvedOn || p.groupId !== group.id) return false;
  return groupLeaderId(group) === motion.leaderId && memberLevel(data, p) >= data.balance.career.motion.minLevel;
}

function settle(ctx: SimContext, motion: Motion): void {
  const { world, data } = ctx;
  const cfg = data.balance.career.motion;
  const p = getProtagonist(world);
  const group = world.groups[motion.groupId]!;
  const extra = bias(world, data);
  p.career.motion = null;
  const vote = runVote(ctx, { groupId: group.id, roleId: ROLE.groupLeader, candidates: [motion.leaderId, p.id], body: 'assembly', bias: { [p.id]: extra } });
  const cast = vote.ballots.reduce((sum, b) => sum + b.weight, 0);
  const won = vote.winnerId === p.id;
  const share = cast > 0 ? Math.round((100 * (vote.tally[p.id] ?? 0)) / cast) : 0;
  // Never won or lost fifty to fifty.
  const yes = won ? Math.max(51, share) : Math.min(49, share);
  const leader = world.members[motion.leaderId]!;
  p.career.motions.push({ groupId: group.id, leaderId: leader.id, leader: fullName(leader), season: seasonOf(motion.calledOn, data.balance.time.seasonStart), votedOn: world.date, won, yes, no: 100 - yes });
  if (p.career.motions.length > HISTORY) p.career.motions.shift();
  const outcome = won ? cfg.won : cfg.lost;
  changeRelation(world, p.id, leader.id, outcome.relationLeader);
  // Who was on the other side remembers it.
  for (const b of vote.ballots) if (b.candidateId === leader.id) changeRelation(world, p.id, b.voterId, outcome.relationAgainst);
  p.status.respect = clamp(p.status.respect + outcome.respect, 0, 100);
  p.status.morale = clamp(p.status.morale + outcome.morale, 0, 100);
  if (won) {
    revokeRole(ctx, leader.id, ROLE.groupLeader);
    grantProtagonistRole(ctx, ROLE.groupLeader, 'candidacy');
    ctx.bus.emit('group:leaderChanged', { groupId: group.id, from: leader.id, to: p.id, motion: true });
  }
  tell(ctx, won ? 'won' : 'lost', group, motion, { yes, no: 100 - yes });
  pushNews(ctx, { key: `news.motion.${won ? 'won' : 'lost'}`, params: { ...names(world, group, leader.id), club: clubDef(data, world.followedClubId).name } });
}

/** Day start. */
export function advanceMotion(ctx: SimContext): void {
  const { world, data } = ctx;
  const { motion } = getProtagonist(world).career;
  if (!motion) return;
  if (!stands(world, data, motion)) {
    getProtagonist(world).career.motion = null;
    const group = world.groups[motion.groupId];
    if (group) tell(ctx, 'void', group, motion);
  } else if (world.date >= motion.voteOn) settle(ctx, motion);
  else if (world.date === addDays(motion.calledOn, data.balance.career.motion.weekAfterDays))
    triggerEvent(ctx, WEEK_EVENT, { force: true, actors: { boss: motion.leaderId } });
}
