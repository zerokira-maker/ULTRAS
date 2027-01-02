/**
 * Cross-file checks for content (roles, events, tasks, goals) and the list of i18n
 * keys content needs. Used by the loader (refs) and by tests (text keys).
 */
import type { GameData } from './loader';
import type { Condition, Effect, EventDef } from './schemas/events';
import type { GoalDef } from './schemas/goals';
import type { TaskDef } from './schemas/tasks';
import { REQUIRED_ROLE_IDS } from './schemas/content';

/** Visits every effect, nested ones included (delay, random, check). */
export function walkEffects(effects: readonly Effect[], fn: (e: Effect) => void): void {
  for (const e of effects) {
    fn(e);
    if (e.type === 'delay') walkEffects(e.effects, fn);
    else if (e.type === 'split') walkEffects(e.after ?? [], fn);
    else if (e.type === 'chain') walkEffects(e.otherwise ?? [], fn);
    else if (e.type === 'random') for (const o of e.outcomes) walkEffects(o.effects, fn);
    else if (e.type === 'homeSearch') {
      walkEffects(e.found, fn);
      walkEffects(e.clean, fn);
    } else if (e.type === 'check') {
      walkEffects(e.success, fn);
      walkEffects(e.failure, fn);
    }
  }
}

/** Visits every condition, nested ones included (any, not). */
export function walkConditions(conditions: readonly Condition[], fn: (c: Condition) => void): void {
  for (const c of conditions) {
    fn(c);
    if (c.type === 'any') walkConditions(c.conditions, fn);
    else if (c.type === 'not') walkConditions([c.condition], fn);
  }
}

function eventConditions(e: EventDef): Condition[] {
  return [...e.conditions, ...e.weightMods.flatMap((m) => m.when), ...e.choices.flatMap((c) => c.requires)];
}
function eventEffects(e: EventDef): Effect[] {
  return [...e.effects, ...e.choices.flatMap((c) => c.effects)];
}
function taskConditions(t: TaskDef): Condition[] {
  return [...t.conditions, ...t.approaches.flatMap((a) => a.requires)];
}
function taskEffects(t: TaskDef): Effect[] {
  return [...t.approaches.flatMap((a) => [...a.success, ...a.failure]), ...(t.ignored ?? [])];
}

/** Actor names usable in a task without declaring them. */
export const TASK_IMPLICIT_ACTORS = ['supervisor'] as const;

export function validateContentRefs(data: GameData, issues: string[]): void {
  const roleIds = new Set(data.content.roles.roles.map((r) => r.id));
  const eventIds = new Set<string>();
  const taskIds = new Set<string>();
  const occupations = new Set(Object.keys(data.balance.career.occupations));

  for (const id of REQUIRED_ROLE_IDS)
    if (!roleIds.has(id)) issues.push(`content/roles.json: missing role ${id}`);
  const { coordination } = data.balance.support;
  for (const id of [...coordination.leaderRoles, ...coordination.drummerRoles])
    if (!roleIds.has(id)) issues.push(`balance/support.json: unknown role ${id}`);
  const { match, panel, areas, deeds } = data.balance.powers;
  for (const p of [...Object.values(match), ...Object.values(panel), ...Object.values(areas)])
    for (const id of [...p.direct, ...p.ask]) if (!roleIds.has(id)) issues.push(`balance/powers.json: unknown role ${id}`);
  for (const d of Object.values(deeds)) for (const id of d.roles) if (!roleIds.has(id)) issues.push(`balance/powers.json: unknown role ${id}`);
  for (const e of data.events) {
    if (eventIds.has(e.id)) issues.push(`events: duplicate id ${e.id}`);
    eventIds.add(e.id);
  }
  for (const t of data.tasks) {
    if (taskIds.has(t.id)) issues.push(`tasks: duplicate id ${t.id}`);
    taskIds.add(t.id);
  }

  const checkRefs = (
    where: string,
    conditions: Condition[],
    effects: Effect[],
    actors: Set<string>,
  ): void => {
    const actor = (name: string | undefined): void => {
      if (name !== undefined && name !== 'protagonist' && !actors.has(name))
        issues.push(`${where}: undeclared actor ${name}`);
    };
    walkConditions(conditions, (c) => {
      if (c.type === 'role' || (c.type === 'tenure' && c.roles))
        for (const r of c.roles ?? []) if (!roleIds.has(r)) issues.push(`${where}: unknown role ${r}`);
      if (c.type === 'tenure' && !c.roles && c.level === undefined) issues.push(`${where}: tenure without a level or a role`);
      if (c.type === 'past' && (c.minYears ?? 0) > (c.maxYears ?? Infinity)) issues.push(`${where}: past ${c.fact} with minYears over maxYears`);
      if (c.type === 'event' && !eventIds.has(c.id)) issues.push(`${where}: unknown event ${c.id}`);
      if (c.type === 'occupation')
        for (const k of c.kinds) if (!occupations.has(k)) issues.push(`${where}: unknown occupation ${k}`);
      if (c.type === 'relation') actor(c.actor);
      if (c.type === 'attribute') actor(c.target);
      if (c.type === 'item' && !(c.itemType in data.balance.items.types))
        issues.push(`${where}: unknown item type ${c.itemType}`);
    });
    walkEffects(effects, (e) => {
      if (e.type === 'chain' && !eventIds.has(e.eventId)) issues.push(`${where}: unknown event ${e.eventId}`);
      if (e.type === 'task' && !taskIds.has(e.taskId)) issues.push(`${where}: unknown task ${e.taskId}`);
      if (e.type === 'role' && !roleIds.has(e.role)) issues.push(`${where}: unknown role ${e.role}`);
      if (e.type === 'partner' && e.op === 'start' && !e.who) issues.push(`${where}: partner start without who`);
      if (e.type === 'relation' || e.type === 'split') actor(e.actor);
      if (
        e.type === 'attribute' ||
        e.type === 'stat' ||
        e.type === 'check' ||
        e.type === 'trialOdds' ||
        e.type === 'informer' ||
        e.type === 'bannedGesture'
      )
        actor(e.target);
      if (e.type === 'item' && !(e.itemType in data.balance.items.types))
        issues.push(`${where}: unknown item type ${e.itemType}`);
    });
  };

  for (const e of data.events) {
    const actors = new Set(Object.keys(e.actors));
    for (const sel of Object.values(e.actors))
      for (const r of sel.roles ?? []) if (!roleIds.has(r)) issues.push(`event ${e.id}: unknown role ${r}`);
    checkRefs(`event ${e.id}`, eventConditions(e), eventEffects(e), actors);
  }
  for (const t of data.tasks) {
    for (const r of t.roles) if (!roleIds.has(r)) issues.push(`task ${t.id}: unknown role ${r}`);
    checkRefs(`task ${t.id}`, taskConditions(t), taskEffects(t), new Set(TASK_IMPLICIT_ACTORS));
  }

  const goalIds = new Set<string>();
  for (const g of data.goals) {
    if (goalIds.has(g.id)) issues.push(`goals: duplicate id ${g.id}`);
    goalIds.add(g.id);
    for (const r of [...(g.roles ?? []), ...Object.values(g.actors).flatMap((sel) => sel.roles ?? [])])
      if (!roleIds.has(r)) issues.push(`goal ${g.id}: unknown role ${r}`);
    checkRefs(`goal ${g.id}`, g.conditions, [...g.reward, ...g.failure], new Set(Object.keys(g.actors)));
  }

  // Balance references.
  const { career, members } = data.balance;
  if (!occupations.has(career.protagonist.defaultOccupation))
    issues.push(`balance/career.json: unknown defaultOccupation ${career.protagonist.defaultOccupation}`);
  for (const [id, o] of Object.entries(career.occupations))
    if (o.afterFired !== null && !occupations.has(o.afterFired))
      issues.push(`balance/career.json: ${id}.afterFired unknown occupation ${o.afterFired}`);
  if (!(career.defaultStandPosition in career.standPositions))
    issues.push(`balance/career.json: unknown defaultStandPosition ${career.defaultStandPosition}`);
  for (const c of members.minimalGroup.composition)
    if (!roleIds.has(c.role)) issues.push(`balance/members.json: unknown role ${c.role}`);
}

function effectTextKeys(effects: Effect[], keys: string[]): void {
  walkEffects(effects, (e) => {
    if (e.type === 'message' || e.type === 'news') keys.push(`${e.key}.title`, `${e.key}.body`);
  });
}

/** Every i18n key an event can render with its scope params (message, choices, message/news effects). */
export function eventTextKeys(e: EventDef): string[] {
  const keys: string[] = [];
  if (!e.silent) keys.push(e.titleKey ?? `event.${e.id}.title`, e.bodyKey ?? `event.${e.id}.body`);
  for (const c of e.choices) keys.push(c.textKey ?? `event.${e.id}.choice.${c.id}`);
  effectTextKeys(eventEffects(e), keys);
  return keys;
}

/** Every i18n key a task can render (assignment, approaches, outcomes, message/news effects). */
export function taskTextKeys(t: TaskDef): string[] {
  const keys: string[] = [t.titleKey ?? `task.${t.id}.title`, t.bodyKey ?? `task.${t.id}.body`];
  for (const a of t.approaches) keys.push(a.textKey ?? `task.${t.id}.approach.${a.id}`);
  for (const base of [t.successKey ?? `task.${t.id}.success`, t.failureKey ?? `task.${t.id}.failure`])
    keys.push(`${base}.title`, `${base}.body`);
  if (t.ignoredKey) keys.push(`${t.ignoredKey}.title`, `${t.ignoredKey}.body`);
  effectTextKeys(taskEffects(t), keys);
  return keys;
}

/** Every i18n key a goal can render. */
export function goalTextKeys(g: GoalDef): string[] {
  const keys = ['name', 'body', 'reached', 'failed'].map((text) => `goal.${g.id}.${text}`);
  effectTextKeys([...g.reward, ...g.failure], keys);
  return keys;
}

/** Every i18n key that content data needs (event/task/role texts). Variant groups count as keys. */
export function contentTextKeys(data: GameData): string[] {
  const keys: string[] = [];
  for (const e of data.events) keys.push(...eventTextKeys(e));
  for (const t of data.tasks) keys.push(...taskTextKeys(t));
  for (const g of data.goals) keys.push(...goalTextKeys(g));
  for (const r of data.content.roles.roles) keys.push(`role.${r.id}.name`);
  for (const p of data.content.pets.pets)
    keys.push(...['arrival.title', 'arrival.body', 'title', 'note'].map((text) => `pet.${p.id}.${text}`));
  keys.push(...matchdayTextKeys(data));
  return keys;
}

/**
 * i18n keys of the matchday content (see schemas/matchday.ts): chant names and lyrics
 * (offensive chants have a name only, never a text), choreography names, descriptions, materials.
 */
export function matchdayTextKeys(data: GameData): string[] {
  const keys: string[] = [];
  for (const c of data.content.chants.chants) {
    keys.push(`chant.${c.id}.name`);
    if (c.category === 'standard') keys.push(`chant.${c.id}.text`);
  }
  const materials = new Set<string>();
  for (const c of data.content.choreographies.choreographies) {
    keys.push(`choreography.${c.id}.name`, `choreography.${c.id}.description`);
    for (const m of c.materials) materials.add(m.id);
  }
  for (const m of materials) keys.push(`choreography.material.${m}`);
  return keys;
}
