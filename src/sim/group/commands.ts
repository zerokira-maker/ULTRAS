/**
 * Leader commands (sez. 9.1 "cosa controlla il protagonista a ogni livello"), validated
 * by zod in core/commands.ts. Permissions come from the protagonist's role LEVEL, balance
 * group.commands. All act on the protagonist's own group; errors are i18n keys error.group.*.
 *
 *   { type: 'proposeAppointment', memberId, roleId, vote }   level >= 2: motion voted by the role's body
 *                                                            (the protagonist's own ballot is `vote`)
 *   { type: 'assignRole', memberId, roleId }                 level 5: direct assignment (eligible, vacancy)
 *   { type: 'removeRole', memberId, roleId }                 level 5: direct removal (demotion)
 *   { type: 'discipline', memberId, action }                 warn | suspend | demote | expel, by level
 *   { type: 'setGroupLine', position, intensity }            level 5: pushGroupIdeology
 *
 * Motion outcomes arrive in the inbox (inbox.group.motion.*).
 */
import { z } from 'zod';
import { toDayNumber } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { hasVacancyFor, isEligible } from '@/sim/career/appointments';
import { demoteMember, expelMember } from '@/sim/career/discipline';
import { assignRole, isRole, memberLevel, primaryRole, roleDef } from '@/sim/career/roles';
import { runVote, voteBodyFor } from '@/sim/career/votes';
import { clamp, round1 } from '@/sim/football/math';
import { pushGroupIdeology } from '@/sim/ideology/group';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Group } from './types';

export const DISCIPLINE_ACTIONS = ['warn', 'suspend', 'demote', 'expel'] as const;
export type DisciplineAction = (typeof DISCIPLINE_ACTIONS)[number];

/** world.flags key of a suspended member: day number when the suspension ends. */
export const SUSPENDED_FLAG_PREFIX = 'suspended.';
export const MOTION_FLAG = 'motionCooldown';

export const proposeAppointmentSchema = z.object({
  type: z.literal('proposeAppointment'),
  memberId: z.string().min(1),
  roleId: z.string().min(1),
  vote: z.boolean(),
});
export const assignRoleSchema = z.object({
  type: z.literal('assignRole'),
  memberId: z.string().min(1),
  roleId: z.string().min(1),
});
export const removeRoleSchema = z.object({
  type: z.literal('removeRole'),
  memberId: z.string().min(1),
  roleId: z.string().min(1),
});
export const disciplineSchema = z.object({
  type: z.literal('discipline'),
  memberId: z.string().min(1),
  action: z.enum(DISCIPLINE_ACTIONS),
});
export const setGroupLineSchema = z.object({
  type: z.literal('setGroupLine'),
  position: z.number().min(-3).max(3),
  intensity: z.number().min(-100).max(100),
});

export const GROUP_COMMAND_SCHEMAS = [
  proposeAppointmentSchema,
  assignRoleSchema,
  removeRoleSchema,
  disciplineSchema,
  setGroupLineSchema,
] as const;

type Cmd<S extends z.ZodType> = z.infer<S>;
const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.group.${key}` });

interface Actor {
  group: Group;
  level: number;
}

/** The protagonist as a member of a group at `minLevel` or above. */
function actor(ctx: SimContext, minLevel: number): Actor | CommandResult {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const group = p.groupId ? world.groups[p.groupId] : undefined;
  if (!group || group.dissolvedOn) return fail('notMember');
  const level = memberLevel(data, p);
  if (level < minLevel) return fail('level');
  return { group, level };
}
const isFailure = (x: Actor | CommandResult): x is CommandResult => 'ok' in x;

function targetOf(ctx: SimContext, group: Group, memberId: string) {
  const m = ctx.world.members[memberId];
  return m && m.groupId === group.id ? m : null;
}

function checkRole(ctx: SimContext, roleId: string, maxLevel: number): CommandResult | null {
  if (!isRole(ctx.data, roleId)) return fail('unknownRole');
  const def = roleDef(ctx.data, roleId);
  if (def.base || def.auto || def.scope !== 'group' || def.level < 1 || def.level > maxLevel)
    return fail('roleNotAssignable');
  return null;
}

/** A member left without roles stays in the group as a card holder. */
function keepAsCardHolder(ctx: SimContext, group: Group, memberId: string): void {
  const m = ctx.world.members[memberId];
  if (m && m.groupId === group.id && m.roles.length === 0)
    assignRole(ctx.world, ctx.data, memberId, 'card-holder', group.id);
}

function grant(ctx: SimContext, group: Group, memberId: string, roleId: string): void {
  assignRole(ctx.world, ctx.data, memberId, roleId, group.id);
  ctx.bus.emit('group:roleFilled', { groupId: group.id, roleId, memberId });
}

export function proposeAppointment(
  ctx: SimContext,
  cmd: Cmd<typeof proposeAppointmentSchema>,
): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.group.commands.proposeAppointment;
  const a = actor(ctx, cfg.minLevel);
  if (isFailure(a)) return a;
  const bad = checkRole(ctx, cmd.roleId, Math.min(cfg.maxTargetLevel, a.level - 1));
  if (bad) return bad;
  if (toDayNumber(world.date) < (world.flags[MOTION_FLAG] ?? 0)) return fail('motionCooldown');
  const target = targetOf(ctx, a.group, cmd.memberId);
  if (!target || target.id === world.protagonistId) return fail('unknownMember');
  if (!isEligible(world, data, target.id, cmd.roleId)) return fail('notEligible');
  if (!hasVacancyFor(world, data, a.group, cmd.roleId)) return fail('noVacancy');
  world.flags[MOTION_FLAG] = toDayNumber(world.date) + cfg.cooldownDays;

  const vote = runVote(ctx, {
    groupId: a.group.id,
    roleId: cmd.roleId,
    candidates: [target.id],
    body: voteBodyFor(data, cmd.roleId),
    protagonistChoice: cmd.vote ? target.id : null,
  });
  const approved = vote.winnerId === target.id;
  if (approved) {
    grant(ctx, a.group, target.id, cmd.roleId);
    changeRelation(world, world.protagonistId, target.id, cfg.relationGain);
  }
  pushMessage(ctx, {
    kind: 'info',
    titleKey: approved ? 'inbox.group.motion.approved.title' : 'inbox.group.motion.rejected.title',
    bodyKey: approved ? 'inbox.group.motion.approved.body' : 'inbox.group.motion.rejected.body',
    params: { member: fullName(target), roleId: cmd.roleId, group: a.group.name },
    important: true,
  });
  return { ok: true };
}

export function assignRoleCommand(ctx: SimContext, cmd: Cmd<typeof assignRoleSchema>): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.group.commands.directAppointment;
  const a = actor(ctx, cfg.minLevel);
  if (isFailure(a)) return a;
  const bad = checkRole(ctx, cmd.roleId, Math.min(cfg.maxTargetLevel, a.level - 1));
  if (bad) return bad;
  const target = targetOf(ctx, a.group, cmd.memberId);
  if (!target || target.id === world.protagonistId) return fail('unknownMember');
  if (!isEligible(world, data, target.id, cmd.roleId)) return fail('notEligible');
  if (!hasVacancyFor(world, data, a.group, cmd.roleId)) return fail('noVacancy');
  grant(ctx, a.group, target.id, cmd.roleId);
  changeRelation(world, world.protagonistId, target.id, cfg.relationGain);
  return { ok: true };
}

export function removeRoleCommand(ctx: SimContext, cmd: Cmd<typeof removeRoleSchema>): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.group.commands.directAppointment;
  const a = actor(ctx, cfg.minLevel);
  if (isFailure(a)) return a;
  const bad = checkRole(ctx, cmd.roleId, Math.min(cfg.maxTargetLevel, a.level - 1));
  if (bad) return bad;
  const target = targetOf(ctx, a.group, cmd.memberId);
  if (!target || target.id === world.protagonistId || !target.roles.includes(cmd.roleId))
    return fail('unknownMember');
  if (!demoteMember(ctx, target.id, cmd.roleId)) return fail('unknownMember');
  keepAsCardHolder(ctx, a.group, target.id);
  changeRelation(world, world.protagonistId, target.id, cfg.relationLoss);
  return { ok: true };
}

const adjust = (v: number, d: number): number => round1(clamp(v + d, 0, 100));

export function disciplineCommand(ctx: SimContext, cmd: Cmd<typeof disciplineSchema>): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.group.commands.discipline;
  const a = actor(ctx, cfg.minLevel[cmd.action]);
  if (isFailure(a)) return a;
  const target = targetOf(ctx, a.group, cmd.memberId);
  if (!target || target.id === world.protagonistId) return fail('unknownMember');
  if (memberLevel(data, target) >= a.level) return fail('targetTooHigh');
  const pid = world.protagonistId;
  switch (cmd.action) {
    case 'warn': {
      target.status.respect = adjust(target.status.respect, cfg.warn.respect);
      target.status.morale = adjust(target.status.morale, cfg.warn.morale);
      changeRelation(world, pid, target.id, cfg.warn.relation);
      break;
    }
    case 'suspend': {
      world.flags[SUSPENDED_FLAG_PREFIX + target.id] = toDayNumber(world.date) + cfg.suspend.days;
      target.status.respect = adjust(target.status.respect, cfg.suspend.respect);
      target.status.morale = adjust(target.status.morale, cfg.suspend.morale);
      target.status.attachment = adjust(target.status.attachment, cfg.suspend.attachment);
      changeRelation(world, pid, target.id, cfg.suspend.relation);
      break;
    }
    case 'demote': {
      const role = primaryRole(target);
      if (!role || memberLevel(data, target) < 1 || roleDef(data, role).base) return fail('nothingToDemote');
      demoteMember(ctx, target.id, role);
      keepAsCardHolder(ctx, a.group, target.id);
      target.status.respect = adjust(target.status.respect, cfg.demote.respect);
      target.status.morale = adjust(target.status.morale, cfg.demote.morale);
      changeRelation(world, pid, target.id, cfg.demote.relation);
      break;
    }
    case 'expel': {
      expelMember(ctx, target.id);
      a.group.stats.cohesion = adjust(a.group.stats.cohesion, cfg.expel.cohesionHit);
      a.group.stats.respect = adjust(a.group.stats.respect, cfg.expel.respectHit);
      break;
    }
  }
  return { ok: true };
}

export function setGroupLine(ctx: SimContext, cmd: Cmd<typeof setGroupLineSchema>): CommandResult {
  const a = actor(ctx, ctx.data.balance.group.commands.setLine.minLevel);
  if (isFailure(a)) return a;
  return pushGroupIdeology(
    ctx,
    a.group.id,
    { position: cmd.position, intensity: cmd.intensity },
    ctx.world.protagonistId,
  );
}

export const GROUP_COMMAND_HANDLERS = {
  proposeAppointment(ctx: SimContext, cmd: Cmd<typeof proposeAppointmentSchema>): CommandResult {
    return proposeAppointment(ctx, cmd);
  },
  assignRole(ctx: SimContext, cmd: Cmd<typeof assignRoleSchema>): CommandResult {
    return assignRoleCommand(ctx, cmd);
  },
  removeRole(ctx: SimContext, cmd: Cmd<typeof removeRoleSchema>): CommandResult {
    return removeRoleCommand(ctx, cmd);
  },
  discipline(ctx: SimContext, cmd: Cmd<typeof disciplineSchema>): CommandResult {
    return disciplineCommand(ctx, cmd);
  },
  setGroupLine(ctx: SimContext, cmd: Cmd<typeof setGroupLineSchema>): CommandResult {
    return setGroupLine(ctx, cmd);
  },
};
