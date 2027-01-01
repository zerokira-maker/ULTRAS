/**
 * Demotions and expulsions (sez. 9.2 "retrocessi o espulsi"), balance career.discipline.
 *
 * Misconduct: world.flags[MISCONDUCT_FLAG], raised by events ({ "type": "flag",
 * "key": "misconduct", "op": "add", "value": 1 }) for betrayals, running away,
 * damaging the group...; decays by misconductDecayPerMonth at month end.
 *
 * reviewProtagonist (monthly, protagonist in a group with a specialization):
 *   strikes: respect < primary role minRespect - respectMargin;
 *            failed + ignored tasks in the task history >= failedTasks;
 *            relation with the role's supervisor < supervisorRelationBelow.
 *   strikes >= minStrikes -> demotion with chancePerMonth (primary role revoked).
 *   misconduct >= misconductAt, or (relation with the leader < leaderRelationBelow
 *   and respect < respectBelow) -> expulsion vote of the board:
 *     u(voter) = misconduct * m/misconductAt - relation * rel(voter, target)/100 + U(-noise, noise)
 *     ballot "expel" if u >= bar; expelled if expel weight >= majority * cast.
 *
 * Generic NPC versions for the leader's commands (Sonnet): demoteMember, expelMember,
 * expulsionVote. After an expulsion the protagonist is back at level 0
 * (curva-fan), frequents the hegemon (or another group) and cannot rejoin the
 * expelling group (EXPELLED_FLAG_PREFIX + groupId). Crisis exit: another group of
 * the curva or foundGroup() (sim/group/split.ts).
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { clamp } from '@/sim/football/math';
import { getFanbase } from '@/sim/curva/queries';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { groupLeaderId, supervisorFor } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { revokeRole } from './appointments';
import { EXPELLED_FLAG_PREFIX, grantProtagonistRole } from './promotion';
import { primaryRole, roleDef } from './roles';
import { votersFor } from './votes';

export const MISCONDUCT_FLAG = 'misconduct';

export function decayMisconduct(ctx: SimContext): void {
  const v = ctx.world.flags[MISCONDUCT_FLAG];
  if (v === undefined) return;
  const next = v - ctx.data.balance.career.discipline.misconductDecayPerMonth;
  if (next <= 0) delete ctx.world.flags[MISCONDUCT_FLAG];
  else ctx.world.flags[MISCONDUCT_FLAG] = Math.round(next * 10) / 10;
}

/** Revokes a role (NPC or protagonist). Emits career:roleLost. */
export function demoteMember(ctx: SimContext, memberId: string, roleId: string): boolean {
  return revokeRole(ctx, memberId, roleId);
}

export interface ExpulsionVote {
  expel: number;
  keep: number;
  expelled: boolean;
}

/** Board vote on expelling `targetId` from his group. `misconduct` 0+ (protagonist: the flag). */
export function expulsionVote(ctx: SimContext, targetId: string, misconduct: number): ExpulsionVote {
  const { world, data, rng } = ctx;
  const cfg = data.balance.career.discipline.expulsion;
  const noise = data.balance.career.votes.noise;
  const target = world.members[targetId];
  const result: ExpulsionVote = { expel: 0, keep: 0, expelled: false };
  if (!target?.groupId) return result;
  for (const v of votersFor(world, data, target.groupId, ROLE.boardMember, 'board')) {
    if (v.id === targetId || v.id === world.protagonistId) continue;
    const u =
      cfg.weights.misconduct * (misconduct / cfg.misconductAt) -
      cfg.weights.relation * (getRelation(world, v.id, targetId) / 100) +
      rng.range(-noise, noise);
    if (u >= cfg.bar) result.expel += v.weight;
    else result.keep += v.weight;
  }
  const cast = result.expel + result.keep;
  result.expelled = cast > 0 && result.expel >= data.balance.career.votes.majority * cast;
  return result;
}

/** Removes a member from his group as expelled. For the protagonist also resets his career position. */
export function expelMember(ctx: SimContext, memberId: string): void {
  const { world } = ctx;
  const m = world.members[memberId];
  const groupId = m?.groupId;
  if (!m || !groupId) return;
  if (memberId !== world.protagonistId) {
    removeMemberFromGroup(ctx, memberId, 'expelled');
    return;
  }
  world.flags[EXPELLED_FLAG_PREFIX + groupId] = 1;
  leaveForTheCurva(ctx, 'expelled');
}

/** The protagonist is out of his group: back to level 0, close to the group that leads the curva. */
export function leaveForTheCurva(ctx: SimContext, reason: 'expelled' | 'dissolved'): void {
  const { world } = ctx;
  const p = getProtagonist(world);
  const groupId = p.groupId;
  if (!groupId) return;
  removeMemberFromGroup(ctx, p.id, reason);
  if (reason === 'dissolved') {
    // What his superiors had asked for, and what he had called, ends with them.
    p.career.tasks = [];
    p.career.motion = null;
    p.career.splitOffer = null;
  }
  for (const spell of p.career.roleHistory) if (spell.to === null) spell.to = world.date;
  p.roles = [];
  p.joinedOn = null;
  p.career.applications = [];
  p.career.proposals = [];
  const fb = getFanbase(world, world.followedClubId);
  const others = (fb?.groupIds ?? []).filter((id) => id !== groupId && !world.groups[id]?.dissolvedOn);
  const hegemon = fb?.hegemonGroupId && others.includes(fb.hegemonGroupId) ? fb.hegemonGroupId : null;
  p.career.affiliatedGroupId = hegemon ?? others[0] ?? null;
  grantProtagonistRole(ctx, ROLE.curvaFan, 'event');
}

export function reviewProtagonist(ctx: SimContext): void {
  const { world, data, rng } = ctx;
  const cfg = data.balance.career.discipline;
  const p = getProtagonist(world);
  const group = p.groupId ? world.groups[p.groupId] : undefined;
  if (!group) return;
  const misconduct = world.flags[MISCONDUCT_FLAG] ?? 0;
  const leader = groupLeaderId(group);
  const leaderRel = leader && leader !== p.id ? getRelation(world, p.id, leader) : 0;
  const ex = cfg.expulsion;
  if (
    leader !== p.id &&
    (misconduct >= ex.misconductAt ||
      (leaderRel < ex.leaderRelationBelow && p.status.respect < ex.respectBelow))
  ) {
    const vote = expulsionVote(ctx, p.id, misconduct);
    if (vote.expelled) {
      const groupName = group.name;
      expelMember(ctx, p.id);
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.expelled.title',
        bodyKey: 'inbox.career.expelled.body',
        params: { group: groupName },
        important: true,
      });
      return;
    }
  }
  const role = primaryRole(p);
  if (!role) return;
  const def = roleDef(data, role);
  if (def.base || def.level < 1) return;
  const d = cfg.demotion;
  let strikes = 0;
  if (p.status.respect < def.requires.minRespect - d.respectMargin) strikes += 1;
  const bad = p.career.taskHistory.filter((t) => t.outcome === 'failure' || t.outcome === 'ignored').length;
  if (bad >= d.failedTasks) strikes += 1;
  const sup = supervisorFor(data, group, role, [p.id]);
  if (sup && getRelation(world, p.id, sup) < d.supervisorRelationBelow) strikes += 1;
  if (strikes < d.minStrikes || !rng.chance(clamp(d.chancePerMonth, 0, 1))) return;
  if (!demoteMember(ctx, p.id, role)) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: 'inbox.career.demoted.title',
    bodyKey: 'inbox.career.demoted.body',
    params: { roleId: role, group: group.name },
    important: true,
  });
}
