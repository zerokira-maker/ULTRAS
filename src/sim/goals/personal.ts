/**
 * Goals of the protagonist (sez. 8.4): proposals, the ones he follows, the first steps of who is not in a group yet.
 * Numbers: balance goals.json. State: world.goals.
 *
 *   refreshOffers(ctx, renew)   drops the proposals that make no sense any more; renew: all new ones
 *   refillOffers(ctx)           up to balance `offers`
 *   syncFirstStep(ctx)          the first step he has not done yet, by itself
 *   closeGoal(ctx, goal, how)   reward or price, message, register
 */
import { month } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import type { GoalDef, GoalMeasure } from '@/data/schemas/goals';
import type { RoleDef } from '@/data/schemas/content';
import { hasVacancyFor } from '@/sim/career/appointments';
import { holdsOrImplies, memberLevel, roleDef } from '@/sim/career/roles';
import { isBarred } from '@/sim/economy/accounts';
import { conditionsHold } from '@/sim/events/conditions';
import { affiliatedGroup, peopleNamed } from '@/sim/events/context';
import { applyEffects } from '@/sim/events/effects';
import { clamp, round1 } from '@/sim/football/math';
import { activeGroup } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { closedGoal, drawScore, goalContext, goalDef, goalsOf, goalTextKey, good, prepareGoal, startGoal } from './common';
import { countsFromStart, valueOf } from './measures';
import type { ActiveGoal, GoalOutcome, OfferedGoal } from './types';

/* ------------------------------------------------------------ proposals */

/** Two goals about the same thing are never proposed together. */
const topicOf = (m: GoalMeasure): string => [m.type, 'key' in m ? m.key : '', 'where' in m ? 'matches' : ''].join('.');

function isResting(world: World, def: GoalDef): boolean {
  return world.goals.history.some(
    (h) => h.goalId === def.id && h.outcome !== 'void' && world.season - h.season <= def.restSeasons && def.restSeasons > 0,
  );
}

/** Roles he can aim at: one step up from what he is, or an office for who has none yet. */
export function aimableRoles(world: World, data: GameData, def: Pick<GoalDef, 'roles'>): string[] {
  const p = getProtagonist(world);
  const group = activeGroup(world, p.groupId);
  if (!group) return [];
  const level = memberLevel(data, p);
  const office = p.roles.some((r) => !roleDef(data, r).base);
  const open = (r: RoleDef): boolean =>
    r.scope === 'group' &&
    !r.base &&
    !r.auto &&
    (def.roles ? def.roles.includes(r.id) : r.level <= 4) &&
    (r.level > level || (r.level === level && !office)) &&
    !holdsOrImplies(data, p, r.id) &&
    r.requires.anyRole.some((x) => holdsOrImplies(data, p, x)) &&
    !(r.id === 'treasurer' && isBarred(group, p.id));
  const cfg = data.balance.goals.roles;
  const fits = (r: RoleDef): number => {
    const keys = r.keyAttributes.filter((k): k is keyof typeof p.attributes => k in p.attributes);
    const skill = keys.length > 0 ? keys.reduce((sum, k) => sum + p.attributes[k], 0) / keys.length : 0;
    return skill + (hasVacancyFor(world, data, group, r.id) ? cfg.vacancy : 0) + cfg.noise * drawScore(world, r.id, 1, 'role');
  };
  return data.content.roles.roles
    .filter(open)
    .map((r) => [r.id, fits(r)] as const)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** Null: it is about no role. Undefined: there is none he can aim at. */
function roleFor(world: World, data: GameData, def: GoalDef): string | null | undefined {
  return def.measure.type === 'role' ? aimableRoles(world, data, def)[0] : null;
}

/** What can be proposed today, best first. */
export function proposals(ctx: SimContext, skip: readonly string[] = []): OfferedGoal[] {
  const { world, data } = ctx;
  if (memberLevel(data, getProtagonist(world)) < 1) return [];
  const taken = new Set([...world.goals.active, ...world.goals.offered].map((g) => g.goalId));
  const out: [OfferedGoal, number][] = [];
  for (const def of goalsOf(data, 'personal')) {
    if (taken.has(def.id) || skip.includes(def.id) || isResting(world, def)) continue;
    if (def.months && !def.months.includes(month(world.date))) continue;
    const roleId = roleFor(world, data, def);
    if (roleId === undefined) continue;
    const goal = prepareGoal(ctx, def, roleId);
    if (goal) out.push([goal, drawScore(world, def.id, def.weight)]);
  }
  return out.sort((a, b) => b[1] - a[1]).map(([goal]) => goal);
}

export function refillOffers(ctx: SimContext, skip: readonly string[] = []): number {
  const { world, data } = ctx;
  const { goals } = world;
  const topics = new Set([...goals.active, ...goals.offered].flatMap((g) => goalDef(data, g.goalId)?.measure ?? []).map(topicOf));
  let added = 0;
  for (const list of skip.length > 0 ? [proposals(ctx, skip), proposals(ctx)] : [proposals(ctx)])
    for (const goal of list) {
      if (goals.offered.length >= data.balance.goals.offers) return added;
      const topic = topicOf(goalDef(data, goal.goalId)!.measure);
      if (topics.has(topic) || goals.offered.some((o) => o.goalId === goal.goalId)) continue;
      topics.add(topic);
      goals.offered.push({ ...goal, id: newId(world, 'goal') });
      added += 1;
    }
  return added;
}

/** Everybody it names is still in the group it is about. */
export function peopleStillThere(world: World, goal: Pick<OfferedGoal, 'actors' | 'groupId'>): boolean {
  const group = affiliatedGroup(world);
  return Object.values(goal.actors).every((id) => group?.memberIds.includes(id));
}

/** Worth following today: it can still be done, and has not been already. */
export function stillGood(ctx: SimContext, goal: OfferedGoal): boolean {
  const { world, data } = ctx;
  const def = goalDef(data, goal.goalId);
  if (!def || isVoid(ctx, def, goal)) return false;
  if (def.months && !def.months.includes(month(world.date))) return false;
  if (def.mode === 'reach' && !countsFromStart(def.measure) && good(def, valueOf(world, data, def, goal), goal.target)) return false;
  return conditionsHold(goalContext(ctx, goal.goalId), def.conditions, { actors: goal.actors, params: goal.params });
}

export function refreshOffers(ctx: SimContext, renew = false): void {
  const { goals } = ctx.world;
  const before = goals.offered.map((o) => o.goalId);
  goals.offered = renew ? [] : goals.offered.filter((o) => stillGood(ctx, o));
  if (renew || (goals.offered.length === 0 && goals.active.length < ctx.data.balance.goals.maxActive)) refillOffers(ctx, before);
}

/* ------------------------------------------------------------- the end */

/** About somebody or something of the group: without it there is nothing left to reach. */
const ABOUT_GROUP: readonly GoalMeasure['type'][] = [
  'relation', 'contact', 'friends', 'role', 'given', 'tasks', 'hubVisits', 'trips', 'awayPeople', 'choreographies',
  'groupStat', 'people', 'treasury', 'legalFund', 'followers', 'merchSold', 'support', 'clubRelation',
];

/** What a goal rests on for as long as it lasts: a couple, a job, an office. The other conditions are of the first day. */
const lasting = (c: Condition): boolean =>
  c.type === 'not' ? lasting(c.condition) : c.type === 'partner' || c.type === 'occupation' || c.type === 'role';

/** Nobody's fault: he has left the group, the person is gone, the role is behind him, the couple or the job is over. */
export function isVoid(ctx: SimContext, def: GoalDef, goal: OfferedGoal): boolean {
  const { world, data } = ctx;
  const aboutGroup = ABOUT_GROUP.includes(def.measure.type) || Object.keys(def.actors).length > 0;
  // Who has gone may still frequent it: it is not his any more.
  if (aboutGroup && getProtagonist(world).groupId !== goal.groupId) return true;
  if (!peopleStillThere(world, goal)) return true;
  const { partner } = goal.params;
  if (partner !== undefined && partner !== getProtagonist(world).personalLife.person?.firstName) return true;
  if (!conditionsHold(goalContext(ctx, goal.goalId), def.conditions.filter(lasting), { actors: goal.actors, params: goal.params })) return true;
  if (def.measure.type !== 'role' || goal.roleId === null) return false;
  const p = getProtagonist(world);
  return !holdsOrImplies(data, p, goal.roleId) && memberLevel(data, p) > roleDef(data, goal.roleId).level;
}

function price(ctx: SimContext, goal: ActiveGoal, cost: { morale: number; relation: number }): void {
  const p = getProtagonist(ctx.world);
  p.status.morale = round1(clamp(p.status.morale + cost.morale, 0, 100));
  const [who] = Object.values(goal.actors);
  if (who && cost.relation !== 0) changeRelation(ctx.world, p.id, who, cost.relation);
}

export function tellGoal(ctx: SimContext, goal: ActiveGoal, outcome: GoalOutcome, title = `goalsMsg.${outcome}.title`): void {
  const quiet = goalContext(ctx, `${goal.id}.${outcome}`);
  const own = outcome === 'reached' || outcome === 'failed';
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(quiet, title),
    bodyKey: resolveText(quiet, own ? goalTextKey(goal.goalId, outcome) : `goalsMsg.${outcome}.body`),
    params: { ...goal.params, value: goal.value, goalId: goal.goalId },
    people: peopleNamed(ctx.world, { actors: goal.actors, params: goal.params }),
    important: own,
  });
}

/** Takes it away from the ones he follows. The proposals are filled again. */
export function closeGoal(ctx: SimContext, goal: ActiveGoal, outcome: GoalOutcome): void {
  const { world, data } = ctx;
  const { goals } = world;
  const def = goalDef(data, goal.goalId);
  const cfg = data.balance.goals;
  goals.active = goals.active.filter((g) => g.id !== goal.id);
  goals.history = [...goals.history, closedGoal(world, data, goal, outcome)].slice(-cfg.history);
  const scope = { actors: goal.actors, params: goal.params };
  if (outcome === 'reached') price(ctx, goal, { morale: cfg.reached.morale, relation: 0 });
  if (outcome === 'failed') price(ctx, goal, cfg.costs.failed);
  if (outcome === 'dropped' && !goal.paused) price(ctx, goal, cfg.costs.dropped);
  if (def && outcome === 'reached') applyEffects(ctx, def.reward, scope);
  if (def && outcome === 'failed') applyEffects(ctx, def.failure, scope);
  if (outcome !== 'dropped') tellGoal(ctx, goal, outcome);
  refillOffers(ctx, [goal.goalId]);
}

/* ---------------------------------------------------------- first steps */

/** The first one, by order, that is still to do: what he has done already is not asked. */
export function syncFirstStep(ctx: SimContext): void {
  const { world, data } = ctx;
  const { goals } = world;
  if (memberLevel(data, getProtagonist(world)) >= 1) {
    goals.first = null;
    return;
  }
  const steps = goalsOf(data, 'first').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const def of steps) {
    const goal = prepareGoal(ctx, def);
    if (!goal) continue;
    if (goals.first?.goalId !== def.id || goals.first.groupId !== goal.groupId) goals.first = startGoal(ctx, def, goal);
    return;
  }
  goals.first = null;
}

/** A first step done, or a season gone by without doing it: it costs nothing, and starts again. */
export function closeFirstStep(ctx: SimContext, goal: ActiveGoal, outcome: 'reached' | 'failed'): void {
  const { world, data } = ctx;
  world.goals.first = null;
  world.goals.history = [...world.goals.history, closedGoal(world, data, goal, outcome)].slice(-data.balance.goals.history);
  const def = goalDef(data, goal.goalId);
  if (outcome === 'reached') {
    price(ctx, goal, { morale: data.balance.goals.reached.morale, relation: 0 });
    if (def) applyEffects(ctx, def.reward, { actors: goal.actors, params: goal.params });
  }
  tellGoal(ctx, goal, outcome, `goalsMsg.first.${outcome}.title`);
}
