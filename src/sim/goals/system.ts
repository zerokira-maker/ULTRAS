/**
 * Goals (sez. 8.4). Runs after career (attendance, tasks and roles of the day are known) and before events.
 *   init         counts the trouble with the law of the protagonist
 *   onDayStart   goals settled by the night, first steps, proposals of the season and of the winter, goals of the group
 *   onDayEnd     what has been done today, goals reached; on 30 June the group's are over, before the assembly
 *   onWeekEnd    proposals that make no sense any more are dropped
 * It never uses the dice of the engine: the rest of the world is the same with or without goals.
 */
import { dayOfMonth, month } from '@/core/date';
import type { SimContext, SimSystem } from '@/core/system';
import { pushMessage } from '@/core/inbox';
import { resolveText } from '@/core/text';
import type { GoalDef } from '@/data/schemas/goals';
import { memberLevel } from '@/sim/career/roles';
import { getProtagonist, hasActiveDaspo, isInjured } from '@/sim/members/people';
import { goalContext, goalDef, good, needsStadium } from './common';
import { closeOfGroup, runGroupGoals } from './groupGoals';
import { countToday, valueOf } from './measures';
import { closeFirstStep, closeGoal, isVoid, refreshOffers, syncFirstStep } from './personal';
import type { ActiveGoal } from './types';

type End = 'reached' | 'failed' | null;

function verdict(def: GoalDef, goal: ActiveGoal, over: boolean): End {
  const ok = good(def, goal.value, goal.target);
  if (def.mode === 'reach') return ok ? 'reached' : over ? 'failed' : null;
  if (def.mode === 'strict' && !ok) return 'failed';
  if (!over) return null;
  return ok ? 'reached' : 'failed';
}

/** With a DASPO or an injury what needs the stadium waits. */
function wait(ctx: SimContext, def: GoalDef, goal: ActiveGoal): void {
  const p = getProtagonist(ctx.world);
  const out = hasActiveDaspo(p, ctx.world.date) ? 'daspo' : isInjured(p, ctx.world.date) ? 'injured' : null;
  goal.paused = needsStadium(def) ? out : null;
  if (goal.paused) goal.waited += 1;
}

/** Brings a goal up to today, and says how it ends if it does. */
function follow(ctx: SimContext, def: GoalDef, goal: ActiveGoal, over: boolean): End {
  const { world, data } = ctx;
  countToday(world, data, def.measure, goal);
  goal.value = valueOf(world, data, def, goal);
  return verdict(def, goal, over);
}

/**
 * Morning after: the night still counts for what he follows (assembly of 30 June, wages, an application answered), so
 * his goals are missed only now. The rest of the world has already turned the page: only a better number is read.
 */
function settle(ctx: SimContext, def: GoalDef, goal: ActiveGoal): End {
  const { world, data } = ctx;
  if (def.mode === 'reach') {
    const now = valueOf(world, data, def, goal);
    if (good(def, now, goal.target)) goal.value = now;
  }
  return verdict(def, goal, goal.dueOn < world.date);
}

/** Time is up, but he has been kept out for too much of it: nobody's fault, whatever the number says. */
const keptOut = (ctx: SimContext, def: GoalDef, goal: ActiveGoal, end: End): boolean =>
  goal.waited >= ctx.data.balance.goals.waitDays && (end === 'failed' || (end === 'reached' && def.mode === 'strict'));

function settleNight(ctx: SimContext): void {
  const { world, data } = ctx;
  const { goals } = world;
  for (const goal of [...goals.active]) {
    const def = goalDef(data, goal.goalId);
    const end = def && !isVoid(ctx, def, goal) ? settle(ctx, def, goal) : 'void';
    if (end) closeGoal(ctx, goal, def && end !== 'void' && keptOut(ctx, def, goal, end) ? 'void' : end);
  }
  const { first } = goals;
  const step = first && goalDef(data, first.goalId);
  if (!first || !step) return;
  const end = settle(ctx, step, first);
  // The card has been asked for: the answer is still to come.
  const asked = step.measure.type === 'level' && getProtagonist(world).career.applications.length > 0;
  if (end === 'reached' || (end === 'failed' && !asked)) closeFirstStep(ctx, first, end);
}

function newProposals(ctx: SimContext): void {
  refreshOffers(ctx, true);
  const { offered } = ctx.world.goals;
  if (offered.length === 0) return;
  const quiet = goalContext(ctx, 'season');
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(quiet, 'goalsMsg.proposed.title'),
    bodyKey: resolveText(quiet, 'goalsMsg.proposed.body'),
    params: { count: offered.length, max: ctx.data.balance.goals.maxActive },
  });
}

export const goalsSystem: SimSystem = {
  id: 'goals',
  init(ctx) {
    const { world, data, bus } = ctx;
    const trouble = (memberId: string): void => {
      if (memberId !== world.protagonistId) return;
      for (const goal of world.goals.active) if (goalDef(data, goal.goalId)?.measure.type === 'trouble') goal.count += 1;
    };
    bus.on('law:case', ({ memberId }) => trouble(memberId));
    bus.on('law:daspo', ({ memberId }) => trouble(memberId));
  },
  onDayStart(ctx) {
    const { world, data } = ctx;
    settleNight(ctx);
    syncFirstStep(ctx);
    runGroupGoals(ctx);
    if (memberLevel(data, getProtagonist(world)) < 1) world.goals.offered = [];
    else if (data.balance.goals.renewMonths.includes(month(world.date)) && dayOfMonth(world.date) === 1) newProposals(ctx);
    else if (world.goals.offered.length === 0) refreshOffers(ctx);
  },
  onDayEnd(ctx) {
    const { world, data } = ctx;
    const { goals } = world;
    for (const goal of [...goals.active]) {
      const def = goalDef(data, goal.goalId);
      if (!def || isVoid(ctx, def, goal)) {
        closeGoal(ctx, goal, 'void');
        continue;
      }
      wait(ctx, def, goal);
      const end = follow(ctx, def, goal, false);
      if (end) closeGoal(ctx, goal, end);
    }
    for (const goal of [...(goals.group?.active ?? [])]) {
      const def = goalDef(data, goal.goalId);
      const end = def ? follow(ctx, def, goal, goal.dueOn <= world.date) : 'void';
      if (end) closeOfGroup(ctx, goal, end);
    }
    const { first } = goals;
    const step = first && goalDef(data, first.goalId);
    if (first && step) {
      const end = follow(ctx, step, first, false);
      // The next one starts in the morning: on 30 June this season has no days left.
      if (end) closeFirstStep(ctx, first, end);
    }
  },
  onWeekEnd(ctx) {
    refreshOffers(ctx);
  },
};
