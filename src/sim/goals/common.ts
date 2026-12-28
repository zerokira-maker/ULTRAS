/** Shared by the goals of the protagonist and those of his group: definitions, numbers, dates, texts. */
import { addDays, daysInMonth, formatDate, month, parseDate, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import { newId, type TextParams, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { STADIUM_MEASURES, type GoalDef, type GoalScope } from '@/data/schemas/goals';
import { affiliatedGroup, bindActors, buildParams, missingParams } from '@/sim/events/context';
import { conditionsHold } from '@/sim/events/conditions';
import type { EffectScope } from '@/sim/events/types';
import { lot, round1 } from '@/sim/football/math';
import { paramsOfKeys } from '@/data/textCatalog';
import { countsByItself, countsFromStart, levelOf, possible, usual } from './measures';
import { ROLE } from '@/data/schemas/content';
import { roleDef } from '@/sim/career/roles';
import type { ActiveGoal, ClosedGoal, GoalOutcome, OfferedGoal } from './types';

export const GOAL_TEXTS = ['name', 'body', 'reached', 'failed'] as const;
export const goalTextKey = (goalId: string, text: (typeof GOAL_TEXTS)[number]): string => `goal.${goalId}.${text}`;

const byId = new WeakMap<GameData, Map<string, GoalDef>>();
export function goalDef(data: GameData, id: string): GoalDef | null {
  let map = byId.get(data);
  if (!map) byId.set(data, (map = new Map(data.goals.map((g) => [g.id, g]))));
  return map.get(id) ?? null;
}
export const goalsOf = (data: GameData, scope: GoalScope): GoalDef[] => data.goals.filter((g) => g.scope === scope);

/** The engine with dice of its own: goals never change what the rest of the world draws. */
export function goalContext(ctx: SimContext, key: string): SimContext {
  const { world } = ctx;
  const seed = Math.floor(lot(world.seed, world.date, lotKey('goals', 'dice'), key) * 0xffffffff);
  return { ...ctx, date: world.date, rng: Rng.fromSeed(seed) };
}

/* ---------------------------------------------------------------- dates */

/** Last day of the season that starts in `season`. */
export function seasonLastDay(data: GameData, season: number): GameDate {
  const { month, day } = data.balance.time.seasonStart;
  return addDays(formatDate({ year: season + 1, month, day }), -1);
}

/** Season a day belongs to. */
export function seasonOf(data: GameData, date: GameDate): number {
  const { year } = parseDate(date);
  return month(date) >= data.balance.time.seasonStart.month ? year : year - 1;
}

/** Last day of a goal that starts today. */
export function dueDate(world: World, data: GameData, def: Pick<GoalDef, 'due'>): GameDate {
  const { due } = def;
  if ('seasonEnd' in due) return seasonLastDay(data, world.season + due.seasonEnd);
  if ('days' in due) return addDays(world.date, due.days);
  const last = (year: number): GameDate => formatDate({ year, month: due.monthEnd, day: daysInMonth(year, due.monthEnd) });
  const { year } = parseDate(world.date);
  return last(year) >= addDays(world.date, due.notice) ? last(year) : last(year + 1);
}

/* ------------------------------------------------------------- the number */

export const good = (def: Pick<GoalDef, 'direction'>, value: number, target: number): boolean =>
  def.direction === 'atMost' ? value <= target : value >= target;

/** The number to get to, from where it is `now` and what was `usual` before; null when there is nothing left to do. */
export function targetFor(def: Pick<GoalDef, 'target' | 'direction' | 'mode' | 'measure'>, now: number, usual = now): number | null {
  const t = def.target;
  const raw = t.value ?? (t.plus !== undefined ? usual + t.plus : usual * (t.share ?? 1));
  const stepped = t.value !== undefined ? raw : Math.round(raw / t.step) * t.step;
  const target = round1(Math.min(t.max ?? Infinity, Math.max(t.min ?? -Infinity, stepped)));
  // What counts from the first day always starts from nothing.
  const start = countsFromStart(def.measure) ? 0 : now;
  if (def.mode === 'reach' && good(def, start, target)) return null;
  // A number to keep: today it holds. One to be looked at on the last day must be a step away, and forwards.
  if (def.mode === 'strict' && !good(def, start, target)) return null;
  if (def.mode === 'end' && t.value === undefined && good(def, start, target) && start !== target) return null;
  return target;
}

/* --------------------------------------------------------------- proposals */

/**
 * The goal as it would be proposed today, or null: somebody it needs is not there, its conditions do not hold, there is
 * nothing to do for it, no way to get there. `roleId`: which role it is about (measure role).
 */
export function prepareGoal(ctx: SimContext, def: GoalDef, roleId: string | null = null): OfferedGoal | null {
  const { world, data } = ctx;
  const quiet = goalContext(ctx, def.id);
  const actors = bindActors(quiet, def.actors);
  if (!actors) return null;
  const scope: EffectScope = { actors, params: {} };
  if (!conditionsHold(quiet, def.conditions, scope)) return null;
  const group = affiliatedGroup(world);
  const subject = { actors, roleId, groupId: group?.id ?? null, offeredOn: world.date };
  const now = countsByItself(def.measure) ? 0 : levelOf(world, data, def.measure, subject);
  const target = targetFor(def, now, usual(world, def.measure) ?? now);
  if (target === null || !possible(world, data, def.measure, target)) return null;
  const needed = needsOf(data, def);
  const all: TextParams = {
    ...buildParams(quiet, actors, { needs: needed }),
    cardFee: roleDef(data, ROLE.cardHolder).fee,
    target,
    ...('min' in def.measure && { min: def.measure.min }),
    ...(roleId !== null && { roleId }),
  };
  if (missingParams(needed, all).length > 0) return null;
  // Saved with the goal: only what its texts name.
  const params = Object.fromEntries(Object.entries(all).filter(([k]) => needed.includes(k) || k === 'group' || k === 'context'));
  return { ...subject, id: '', goalId: def.id, target, baseline: now, params };
}

const needs = new WeakMap<GameData, Map<string, string[]>>();
function needsOf(data: GameData, def: Pick<GoalDef, 'id'>): string[] {
  let map = needs.get(data);
  if (!map) needs.set(data, (map = new Map()));
  let list = map.get(def.id);
  if (!list) map.set(def.id, (list = paramsOfKeys(data.text, GOAL_TEXTS.map((t) => goalTextKey(def.id, t)))));
  return list;
}

/** Higher for what weighs more, and different every day: picks the first of a list without the dice of the engine. */
export const drawScore = (world: World, id: string, weight: number, salt: string = ''): number =>
  Math.pow(lot(world.seed, world.date, lotKey('goals', 'draw'), id, salt), 1 / weight);

/** From a proposal to a goal under way, from today. */
export function startGoal(ctx: SimContext, def: GoalDef, offer: OfferedGoal): ActiveGoal {
  const { world, data } = ctx;
  const started: ActiveGoal = {
    ...structuredClone(offer),
    id: offer.id || newId(world, 'goal'),
    startedOn: world.date,
    dueOn: dueDate(world, data, def),
    value: 0,
    count: 0,
    run: 0,
    paused: null,
    waited: 0,
  };
  // The days between proposal and start do not count.
  if (!countsByItself(def.measure)) started.baseline = levelOf(world, data, def.measure, started);
  started.value = countsFromStart(def.measure) ? 0 : started.baseline;
  return started;
}

export const needsStadium = (def: Pick<GoalDef, 'measure'>): boolean => STADIUM_MEASURES.includes(def.measure.type);

export function closedGoal(world: World, data: GameData, goal: ActiveGoal, outcome: GoalOutcome): ClosedGoal {
  const { goalId, value, target, roleId, groupId, params } = goal;
  return { goalId, outcome, season: seasonOf(data, goal.startedOn), closedOn: world.date, value, target, roleId, groupId, params };
}
