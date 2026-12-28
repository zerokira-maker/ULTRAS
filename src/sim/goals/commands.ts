/**
 * Goal commands (sez. 8.4). Errors: error.goals.<code>.
 *   { type: 'acceptGoal', id }          follows one of the proposed goals (at most balance goals.maxActive)
 *   { type: 'dropGoal', id }            gives one up: a small price, none while it waits (DASPO, injury)
 *   { type: 'chooseGroupGoals', ids }   the leader's choice for the season, at once
 *   { type: 'voteGroupGoals', ids }     his ballot in the board, until the day of the decision
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { goalDef, startGoal } from './common';
import { decideGroupGoals, groupGoalsPart } from './groupGoals';
import { closeGoal, refreshOffers, stillGood } from './personal';

const idField = z.string().min(1);
export const acceptGoalSchema = z.object({ type: z.literal('acceptGoal'), id: idField });
export const dropGoalSchema = z.object({ type: z.literal('dropGoal'), id: idField });
export const chooseGroupGoalsSchema = z.object({ type: z.literal('chooseGroupGoals'), ids: z.array(idField).min(1) });
export const voteGroupGoalsSchema = z.object({ type: z.literal('voteGroupGoals'), ids: z.array(idField).min(1) });

export const GOALS_COMMAND_SCHEMAS = [acceptGoalSchema, dropGoalSchema, chooseGroupGoalsSchema, voteGroupGoalsSchema] as const;

export const GOAL_ERRORS = ['notFound', 'tooMany', 'notYours', 'howMany'] as const;
export type GoalError = (typeof GOAL_ERRORS)[number];
const fail = (code: GoalError): CommandResult => ({ ok: false, errorKey: `error.goals.${code}` });
const OK: CommandResult = { ok: true };

export function acceptGoal(ctx: SimContext, id: string): CommandResult {
  const { goals } = ctx.world;
  const offer = goals.offered.find((o) => o.id === id);
  const def = offer && goalDef(ctx.data, offer.goalId);
  if (!offer || !def) return fail('notFound');
  // Since it was proposed the world has gone on: done already, or not to be done any more.
  if (!stillGood(ctx, offer)) {
    refreshOffers(ctx);
    return fail('notFound');
  }
  if (goals.active.length >= ctx.data.balance.goals.maxActive) return fail('tooMany');
  goals.offered = goals.offered.filter((o) => o.id !== id);
  goals.active.push(startGoal(ctx, def, offer));
  return OK;
}

export function dropGoal(ctx: SimContext, id: string): CommandResult {
  const goal = ctx.world.goals.active.find((g) => g.id === id);
  if (!goal) return fail('notFound');
  closeGoal(ctx, goal, 'dropped');
  return OK;
}

function groupGoalsCommand(ctx: SimContext, ids: string[], part: 'leader' | 'voter'): CommandResult {
  const { world, data } = ctx;
  const state = world.goals.group;
  if (!state || state.options.length === 0) return fail('notFound');
  if (groupGoalsPart(world, data, state.groupId) !== part) return fail('notYours');
  const picked = new Set(ids);
  if (![...picked].every((id) => state.options.some((o) => o.id === id))) return fail('notFound');
  if (picked.size !== Math.min(data.balance.goals.group.perSeason, state.options.length)) return fail('howMany');
  if (part === 'leader') decideGroupGoals(ctx, [...picked], 'own');
  else state.ballot = [...picked];
  return OK;
}

export const GOALS_COMMAND_HANDLERS = {
  acceptGoal: (ctx: SimContext, cmd: z.infer<typeof acceptGoalSchema>) => acceptGoal(ctx, cmd.id),
  dropGoal: (ctx: SimContext, cmd: z.infer<typeof dropGoalSchema>) => dropGoal(ctx, cmd.id),
  chooseGroupGoals: (ctx: SimContext, cmd: z.infer<typeof chooseGroupGoalsSchema>) => groupGoalsCommand(ctx, cmd.ids, 'leader'),
  voteGroupGoals: (ctx: SimContext, cmd: z.infer<typeof voteGroupGoalsSchema>) => groupGoalsCommand(ctx, cmd.ids, 'voter'),
};
