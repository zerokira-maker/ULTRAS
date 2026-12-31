/** View model of the goals (worker query getGoals). Read-only: never touches the World. */
import type { GameDate } from '@/core/date';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Effect } from '@/data/schemas/events';
import type { GoalDef } from '@/data/schemas/goals';
import type { PersonRef } from '@/sim/career/views';
import { round1 } from '@/sim/football/math';
import { fullName } from '@/sim/members/people';
import { dueDate, goalDef, goalsOf, goalTextKey } from './common';
import { countsFromStart, levelOf } from './measures';
import { groupGoalsPart, type GroupGoalsPart } from './groupGoals';
import type { ActiveGoal, ClosedGoal, GoalOutcome, OfferedGoal } from './types';

/** How a number is written: a count, euro, a score 0-100, or done / not done. */
export type GoalUnit = 'count' | 'euro' | 'score' | 'done';
/** What it gives when it is reached (labels goals.reward.<tag>). */
export const REWARD_TAGS = ['relation', 'morale', 'respect', 'growth', 'image', 'attention', 'home', 'job', 'cohesion', 'reputation', 'approval'] as const;
export type RewardTag = (typeof REWARD_TAGS)[number];

export interface GoalView {
  id: string;
  goalId: string;
  nameKey: string;
  bodyKey: string;
  params: TextParams;
  unit: GoalUnit;
  /** The number of today, null for a proposal that counts from its first day. */
  value: number | null;
  target: number;
  atMost: boolean;
  /** 0-1, for the bar; null when there is no way to say how far it is. */
  progress: number | null;
  dueOn: GameDate;
  paused: ActiveGoal['paused'];
  rewards: RewardTag[];
  person: PersonRef | null;
}

export interface ClosedGoalView {
  goalId: string;
  nameKey: string;
  params: TextParams;
  outcome: GoalOutcome;
  closedOn: GameDate;
  season: number;
}

export interface GoalsView {
  /** First step under way, and how many there are. */
  first: (GoalView & { step: number; steps: number }) | null;
  offered: GoalView[];
  active: GoalView[];
  maxActive: number;
  /** Price of giving one up, and of not reaching it. */
  costs: { dropped: number; failed: number };
  /** Newest first. */
  history: ClosedGoalView[];
  group: {
    name: string;
    part: GroupGoalsPart;
    options: GoalView[];
    /** How many are chosen. */
    pick: number;
    decideOn: GameDate;
    ballot: string[] | null;
    active: GoalView[];
    history: ClosedGoalView[];
    /** Points of approval of the leader for a goal reached, and for one missed. */
    approval: { reached: number; failed: number };
  } | null;
}

const UNITS: Partial<Record<GoalDef['measure']['type'], GoalUnit>> = {
  treasury: 'euro', legalFund: 'euro', given: 'euro',
  relation: 'score', contact: 'score', groupStat: 'score', support: 'score', clubRelation: 'score', attribute: 'score',
  role: 'done', level: 'done',
};

function unitOf(def: GoalDef): GoalUnit {
  if (def.measure.type === 'stat') return def.measure.key === 'personalMoney' ? 'euro' : 'score';
  return UNITS[def.measure.type] ?? 'count';
}

function rewardsOf(def: GoalDef, groupGoal: boolean): RewardTag[] {
  const tags = new Set<RewardTag>(groupGoal ? ['cohesion', 'reputation', 'morale', 'approval'] : ['morale']);
  const tagOf = (e: Effect): RewardTag | null => {
    if (e.type === 'relation') return 'relation';
    if (e.type === 'practice' || e.type === 'attribute') return 'growth';
    if (e.type === 'groupImage') return 'image';
    if (e.type !== 'stat') return null;
    if (e.key === 'respect' || e.key === 'morale') return e.key;
    if (e.key === 'heat') return 'attention';
    if (e.key === 'jobStanding') return 'job';
    return e.key === 'partnerSatisfaction' || e.key === 'familyPressure' ? 'home' : null;
  };
  for (const e of def.reward) {
    const tag = tagOf(e);
    if (tag) tags.add(tag);
  }
  return REWARD_TAGS.filter((t) => tags.has(t));
}

/** From where it started to where it has to get. A limit not to be passed has no bar, nor what is done all at once. */
function progressOf(def: GoalDef, goal: ActiveGoal): number | null {
  if (def.mode === 'strict' || unitOf(def) === 'done') return null;
  if (def.direction === 'atMost') {
    const way = goal.baseline - goal.target;
    return way <= 0 ? null : Math.min(1, Math.max(0, (goal.baseline - goal.value) / way));
  }
  return goal.target <= 0 ? null : Math.min(1, Math.max(0, goal.value / goal.target));
}

function personOf(world: World, goal: OfferedGoal): PersonRef | null {
  const m = world.members[Object.values(goal.actors)[0] ?? ''];
  return m ? { id: m.id, name: fullName(m), gender: m.gender, age: m.age } : null;
}

export function getGoals(world: World, data: GameData): GoalsView {
  const { goals } = world;
  const cfg = data.balance.goals;
  const view = (goal: OfferedGoal | ActiveGoal): GoalView[] => {
    const def = goalDef(data, goal.goalId);
    if (!def) return [];
    const active = 'dueOn' in goal ? goal : null;
    return [
      {
        id: goal.id,
        goalId: goal.goalId,
        nameKey: goalTextKey(goal.goalId, 'name'),
        bodyKey: goalTextKey(goal.goalId, 'body'),
        params: goal.params,
        unit: unitOf(def),
        value: active ? active.value : countsFromStart(def.measure) ? null : round1(levelOf(world, data, def.measure, goal)),
        target: goal.target,
        atMost: def.direction === 'atMost',
        progress: active ? progressOf(def, active) : null,
        dueOn: active?.dueOn ?? dueDate(world, data, def),
        paused: active?.paused ?? null,
        rewards: rewardsOf(def, def.scope === 'group'),
        person: personOf(world, goal),
      },
    ];
  };
  const closed = (h: ClosedGoal): ClosedGoalView => ({
    goalId: h.goalId, nameKey: goalTextKey(h.goalId, 'name'), params: h.params, outcome: h.outcome, closedOn: h.closedOn, season: h.season,
  });
  const steps = goalsOf(data, 'first');
  const [first] = goals.first ? view(goals.first) : [];
  const state = goals.group;
  const group = state && world.groups[state.groupId];
  return structuredClone({
    first: first ? { ...first, step: goalDef(data, first.goalId)?.order ?? 1, steps: steps.length } : null,
    offered: goals.offered.flatMap(view),
    active: goals.active.flatMap(view),
    maxActive: cfg.maxActive,
    costs: { dropped: cfg.costs.dropped.morale, failed: cfg.costs.failed.morale },
    history: goals.history.map(closed).reverse(),
    group:
      state && group
        ? {
            name: group.name,
            part: groupGoalsPart(world, data, group.id),
            options: state.options.flatMap(view),
            pick: Math.min(cfg.group.perSeason, state.options.length),
            decideOn: state.decideOn,
            ballot: state.ballot,
            active: state.active.flatMap(view),
            history: goals.groupHistory.filter((h) => h.groupId === group.id).map(closed).reverse(),
            approval: cfg.group.approval,
          }
        : null,
  });
}
