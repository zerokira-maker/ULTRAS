/**
 * Tasks (compiti, sez. 9.1). Definitions: src/data/tasks/*.json (schemas/tasks.ts).
 *
 *   assignment   career onDayStart: chance balance career.tasks.assignChancePerDay
 *                while active < maxActive; weighted draw among eligible tasks.
 *                Also by the 'task' effect of events (force).
 *                -> ActiveTask + agenda 'deadline' on dueOn + inbox kind 'task' (refId = task id)
 *   approach     command chooseTaskApproach (pays approach.cost), until the due date
 *   resolution   career onDayEnd of dueOn: rollCheck(approach.check) -> success/failure
 *                effects + outcome message + practice xp; no approach -> ignored
 *   decline      command declineTask: balance career.tasks.declinePenalty
 * Effects scope: actor 'supervisor' = who assigned the task.
 */
import type { InboxMessage } from '@/core/world';
import { sectorClosed } from '@/sim/club/sector';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { movePurse } from '@/sim/economy/purse';
import { addDays, diffDays } from '@/core/date';
import { addAgendaEntry } from '@/core/agenda';
import type { CommandResult } from '@/core/commands';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId, type TextParams } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Effect } from '@/data/schemas/events';
import type { AttributeKey } from '@/data/schemas/people';
import type { TaskDef } from '@/data/schemas/tasks';
import { taskTextKeys } from '@/data/contentRefs';
import { paramsOfKeys } from '@/data/textCatalog';
import { affiliatedGroup, buildParams, missingParams, nextMatch, peopleNamed } from '@/sim/events/context';
import { rollCheck } from '@/sim/events/checks';
import { conditionsHold } from '@/sim/events/conditions';
import { tripForbidden } from '@/sim/politics/measures';
import { applyEffects } from '@/sim/events/effects';
import type { EffectScope } from '@/sim/events/types';
import { bestContact, groupLeaderId, supervisorFor } from '@/sim/group/queries';
import { practice } from '@/sim/members/growth';
import { canPay, getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { holdsOrImplies, memberLevel, primaryRole } from './roles';
import { recordTask, stakesOf, trustLevel, trustOf, weigh } from './trust';
import type { ActiveTask, TaskOutcome } from './types';

const cache = new WeakMap<GameData, Map<string, TaskDef>>();

export function taskDef(data: GameData, id: string): TaskDef | null {
  let idx = cache.get(data);
  if (!idx) {
    idx = new Map(data.tasks.map((t) => [t.id, t]));
    cache.set(data, idx);
  }
  return idx.get(id) ?? null;
}

const needsCache = new WeakMap<TaskDef, string[]>();

/** Params used by the task's texts ({due} is always provided at assignment). */
function taskNeeds(data: GameData, def: TaskDef): string[] {
  let needs = needsCache.get(def);
  if (!needs) {
    needs = paramsOfKeys(data.text, taskTextKeys(def)).filter((n) => n !== 'due');
    needsCache.set(def, needs);
  }
  return needs;
}

export function approachTextKey(def: TaskDef, approachId: string): string {
  return def.approaches.find((a) => a.id === approachId)?.textKey ?? `task.${def.id}.approach.${approachId}`;
}

/** Who assigns `def` to the protagonist now (null if nobody fits). */
function assignerFor(ctx: SimContext, def: TaskDef, p: Protagonist): string | null {
  const group = affiliatedGroup(ctx.world);
  if (!group) return null;
  switch (def.assigner) {
    case 'leader': {
      const id = groupLeaderId(group);
      return id === p.id ? null : id;
    }
    case 'contact':
      return bestContact(ctx.world, group, p.id);
    case 'supervisor':
      return supervisorFor(ctx.data, group, memberLevel(ctx.data, p) >= 1 ? primaryRole(p) : null, [p.id]);
  }
}

function scopeFor(
  ctx: SimContext,
  taskId: string,
  assignedBy: string | null,
  extra: TextParams = {},
): EffectScope {
  const actors: Record<string, string> = assignedBy ? { supervisor: assignedBy } : {};
  return { actors, params: { ...buildParams(ctx, actors), ...extra }, taskId };
}

/** Due date tied to the next match, when the task asks for one and it is at the right distance. */
function matchDueDate(ctx: SimContext, def: TaskDef): string | null {
  if (def.dueBeforeMatch === undefined) return null;
  const match = nextMatch(ctx.world, ctx.data);
  // In the stand of a closed sector there is nothing to do.
  if (!match || (def.dueBeforeMatch === 0 && sectorClosed(ctx.world, { id: match.matchId }))) return null;
  const due = addDays(match.date, -def.dueBeforeMatch);
  const days = diffDays(ctx.world.date, due);
  return days >= def.durationDays.min && days <= def.durationDays.max ? due : null;
}

function isEligible(ctx: SimContext, def: TaskDef, p: Protagonist): boolean {
  const level = memberLevel(ctx.data, p);
  if (level < def.minLevel || level > def.maxLevel) return false;
  if (def.roles.length > 0 && !def.roles.some((r) => holdsOrImplies(ctx.data, p, r))) return false;
  if (p.career.tasks.some((t) => t.taskId === def.id)) return false;
  const last = p.career.taskLastAssigned[def.id];
  if (last && (!def.repeatable || diffDays(last, ctx.world.date) < def.cooldownDays)) return false;
  if (def.dueBeforeMatch !== undefined && matchDueDate(ctx, def) === null) return false;
  return true;
}

/**
 * Assigns a task. Without `force` it must be eligible and a slot free.
 * `inherited.supervisor` (from an event) overrides the assigner.
 */
export function assignTask(
  ctx: SimContext,
  taskId: string,
  opts: { force?: boolean; inherited?: Record<string, string> } = {},
): ActiveTask | null {
  const { world, data } = ctx;
  const def = taskDef(data, taskId);
  if (!def) return null;
  const p = getProtagonist(world);
  if (
    !opts.force &&
    (!isEligible(ctx, def, p) || p.career.tasks.length >= data.balance.career.tasks.maxActive)
  )
    return null;
  const inheritedSup = opts.inherited?.supervisor;
  const assignedBy = inheritedSup && world.members[inheritedSup] ? inheritedSup : assignerFor(ctx, def, p);
  const dueOn =
    matchDueDate(ctx, def) ?? addDays(world.date, ctx.rng.int(def.durationDays.min, def.durationDays.max));
  const id = newId(world, 'task');
  const scope = scopeFor(ctx, def.id, assignedBy, { due: dueOn });
  const titleKey = resolveText(ctx, def.titleKey ?? `task.${def.id}.title`);
  const agenda = addAgendaEntry(world, {
    date: dueOn,
    kind: 'deadline',
    labelKey: titleKey,
    params: scope.params,
    refId: id,
  });
  const msg = pushMessage(ctx, {
    kind: 'task',
    titleKey,
    bodyKey: resolveText(ctx, def.bodyKey ?? `task.${def.id}.body`),
    params: scope.params,
    people: peopleNamed(world, scope),
    important: def.important,
    refId: id,
  });
  const task: ActiveTask = {
    id,
    taskId: def.id,
    assignedBy,
    assignedOn: world.date,
    dueOn,
    approachId: null,
    agendaId: agenda.id,
    messageId: msg.id,
    ...(stakesOf(world, data, assignedBy) ? { stakes: 'high' as const } : {}),
  };
  p.career.tasks.push(task);
  p.career.taskLastAssigned[def.id] = world.date;
  return task;
}

/** It is about a match of ours where nobody can go. */
export function aboutForbiddenTrip({ world, data }: SimContext, def: TaskDef): boolean {
  return def.conditions.some((c) => {
    const match = c.type === 'hasNextMatch' && nextMatch(world, data, 0, c.home);
    return match && tripForbidden(world, data, match.matchId);
  });
}

/** Daily random assignment (career onDayStart). */
export function maybeAssignTask(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.career.tasks;
  const p = getProtagonist(world);
  // Who usually gives him the tasks asks less often of somebody he does not count on.
  const group = affiliatedGroup(world);
  const usual = group && supervisorFor(data, group, memberLevel(data, p) >= 1 ? primaryRole(p) : null, [p.id]);
  const level = trustLevel(data, usual ? trustOf(world, data, usual) : cfg.trust.start);
  if (p.career.tasks.length >= cfg.maxActive || !ctx.rng.chance(cfg.assignChancePerDay * (level === 'none' ? cfg.assign.distrust : 1))) return;
  const candidates = data.tasks.filter((def) => {
    if (!isEligible(ctx, def, p)) return false;
    const assigner = assignerFor(ctx, def, p);
    const scope = scopeFor(ctx, def.id, assigner);
    // Never assign a task whose texts would show a raw {param} (e.g. no assigner, no match).
    return (
      conditionsHold(ctx, def.conditions, scope) &&
      !aboutForbiddenTrip(ctx, def) &&
      missingParams(taskNeeds(data, def), scope.params).length === 0
    );
  });
  if (candidates.length === 0) return;
  assignTask(ctx, ctx.rng.weighted(candidates, (t) => t.weight * (t.important && level === 'full' ? cfg.assign.important : 1)).id);
}

export function chooseTaskApproach(ctx: SimContext, taskId: string, approachId: string): CommandResult {
  const p = getProtagonist(ctx.world);
  const task = p.career.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, errorKey: 'error.career.unknownTask' };
  if (task.approachId !== null) return { ok: false, errorKey: 'error.career.approachChosen' };
  const def = taskDef(ctx.data, task.taskId);
  const approach = def?.approaches.find((a) => a.id === approachId);
  if (!def || !approach) return { ok: false, errorKey: 'error.career.unknownApproach' };
  if (!conditionsHold(ctx, approach.requires, scopeFor(ctx, def.id, task.assignedBy)))
    return { ok: false, errorKey: 'error.career.approachUnavailable' };
  if (!canPay(p, approach.cost)) return { ok: false, errorKey: 'error.career.money' };
  movePurse(ctx.world, ctx.data, 'tasks', -approach.cost);
  task.approachId = approachId;
  return { ok: true };
}

function closeTask(ctx: SimContext, task: ActiveTask, outcome: TaskOutcome): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  p.career.tasks = p.career.tasks.filter((t) => t.id !== task.id);
  world.agenda = world.agenda.filter((e) => e.id !== task.agendaId);
  const { trust, streak } = recordTask(world, data, task.assignedBy, outcome, task.stakes);
  p.career.taskHistory.push({
    id: task.id,
    taskId: task.taskId,
    dueOn: task.dueOn,
    approachId: task.approachId,
    outcome,
    assignedBy: task.assignedBy,
    trust,
    streak,
  });
  const limit = data.balance.career.tasks.historyLimit;
  if (p.career.taskHistory.length > limit)
    p.career.taskHistory.splice(0, p.career.taskHistory.length - limit);
  if (outcome === 'success') p.career.taskStats.completed += 1;
  else p.career.taskStats.failed += 1;
  ctx.bus.emit('career:taskClosed', { taskId: task.taskId, outcome });
}

/** Called off: what it cost comes back, and nobody pays for it. */
function withdrawTask({ world, data }: SimContext, task: ActiveTask): void {
  const p = getProtagonist(world);
  const cost = taskDef(data, task.taskId)?.approaches.find((a) => a.id === task.approachId)?.cost ?? 0;
  movePurse(world, data, 'tasks', cost);
  p.career.tasks = p.career.tasks.filter((t) => t.id !== task.id);
  world.agenda = world.agenda.filter((e) => e.id !== task.agendaId);
}

/** He leads the group now: nobody gives him tasks, the ones he still had are off (career onDayStart). */
export function cancelTasksOfLeader(ctx: SimContext): void {
  const p = getProtagonist(ctx.world);
  const group = p.groupId ? ctx.world.groups[p.groupId] : undefined;
  if (group && groupLeaderId(group) === p.id) for (const task of p.career.tasks) withdrawTask(ctx, task);
}

/** The sector is closed on `date`: what had to be done in the stand that day is off, nobody pays for it. */
export function cancelStandTasks(ctx: SimContext, date: string): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  for (const task of p.career.tasks) {
    const def = taskDef(data, task.taskId);
    if (task.dueOn === date && def?.dueBeforeMatch === 0) withdrawTask(ctx, task);
  }
}

function penaltyEffects(penalty: { respect: number; relation: number }): Effect[] {
  return [
    { type: 'stat', key: 'respect', delta: penalty.respect },
    { type: 'relation', actor: 'supervisor', delta: penalty.relation },
  ];
}

export function declineTask(ctx: SimContext, taskId: string): CommandResult {
  const p = getProtagonist(ctx.world);
  const task = p.career.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, errorKey: 'error.career.unknownTask' };
  const scope = scopeFor(ctx, task.taskId, task.assignedBy);
  closeTask(ctx, task, 'declined');
  applyEffects(ctx, weigh(ctx.data, penaltyEffects(ctx.data.balance.career.tasks.declinePenalty), task.stakes), scope);
  return { ok: true };
}

function outcomeMessage(ctx: SimContext, baseKey: string, scope: EffectScope): InboxMessage {
  return pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${baseKey}.title`),
    bodyKey: resolveText(ctx, `${baseKey}.body`),
    params: scope.params,
    people: peopleNamed(ctx.world, scope),
  });
}

/** Resolves the tasks due today or earlier (career onDayEnd). */
export function resolveDueTasks(ctx: SimContext): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const due = p.career.tasks.filter((t) => t.dueOn <= world.date);
  for (const task of due) {
    const def = taskDef(data, task.taskId);
    const scope = scopeFor(ctx, task.taskId, task.assignedBy);
    const approach = def?.approaches.find((a) => a.id === task.approachId);
    if (!def || !approach) {
      closeTask(ctx, task, 'ignored');
      const notice = def?.ignoredKey
        ? outcomeMessage(ctx, def.ignoredKey, scope)
        : pushMessage(ctx, {
            kind: 'info',
            titleKey: 'task.common.ignored.title',
            bodyKey: 'task.common.ignored.body',
            params: scope.params,
            people: peopleNamed(world, scope),
          });
      withCashNotice(ctx, notice, () =>
        applyEffects(ctx, weigh(data, def?.ignored ?? penaltyEffects(data.balance.career.tasks.ignoredPenalty), task.stakes), scope),
      );
      continue;
    }
    const { success } = rollCheck(ctx, p, approach.check);
    for (const [key, xp] of Object.entries(approach.practice))
      practice(data, p, key as AttributeKey, xp ?? 0);
    closeTask(ctx, task, success ? 'success' : 'failure');
    const notice = outcomeMessage(
      ctx,
      success ? (def.successKey ?? `task.${def.id}.success`) : (def.failureKey ?? `task.${def.id}.failure`),
      scope,
    );
    withCashNotice(ctx, notice, () => applyEffects(ctx, weigh(data, success ? approach.success : approach.failure, task.stakes), scope));
  }
}
