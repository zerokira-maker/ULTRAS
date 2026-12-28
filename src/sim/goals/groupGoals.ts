/**
 * Goals of the protagonist's group (sez. 8.4): two a season, among a few proposed in July. Numbers: balance
 * goals.json `group`. State: world.goals.group.
 *
 *   who decides   he does, if he leads it (command chooseGroupGoals); else the board votes on `decideOn`, with his
 *                 ballot if he is in it (voteGroupGoals); without an answer in time the board votes also for a leader
 *   30 June       every goal of the group is over: cohesion, reputation and morale, and the approval of the leader at
 *                 the assembly (goalsApproval, sim/group/assembly.ts), whoever he is
 *   another group the goals of the old one end there; the new one has its own if the season has just started
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId, type TextParams, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { memberLevel } from '@/sim/career/roles';
import { clubDef } from '@/sim/football/defs';
import { shift, shiftMorale } from '@/sim/club/stats';
import { affiliatedGroup } from '@/sim/events/context';
import { applyEffects } from '@/sim/events/effects';
import { boardMemberIds, groupLeaderId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist } from '@/sim/members/people';
import { pushNews } from '@/sim/media/news';
import { closedGoal, drawScore, goalContext, goalDef, goalsOf, prepareGoal, seasonLastDay, startGoal } from './common';
import { tellGoal } from './personal';
import type { ActiveGoal, GoalOutcome, GroupGoals, OfferedGoal } from './types';

/** How he takes part: decides alone, votes with the board, is told. */
export type GroupGoalsPart = 'leader' | 'voter' | 'told' | 'outside';

export function groupGoalsPart(world: World, data: GameData, groupId: string): GroupGoalsPart {
  const p = getProtagonist(world);
  if (p.groupId !== groupId) return 'outside';
  if (protagonistLeads(world, data, groupId)) return 'leader';
  return memberLevel(data, p) >= data.balance.goals.group.voteLevel ? 'voter' : 'told';
}

function say(ctx: SimContext, name: string, params: TextParams, important: boolean): void {
  const quiet = goalContext(ctx, name);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(quiet, `goalsMsg.${name}.title`),
    bodyKey: resolveText(quiet, `goalsMsg.${name}.body`),
    params,
    important,
  });
}

/** Proposals for the season: what the group could try, without the ones of last season if there are enough. */
function groupOptions(ctx: SimContext, group: Group): OfferedGoal[] {
  const { world, data } = ctx;
  const n = data.balance.goals.group.options;
  const last = new Set(world.goals.groupHistory.filter((h) => h.groupId === group.id && h.season >= world.season - 1).map((h) => h.goalId));
  const all = goalsOf(data, 'group')
    .flatMap((def) => {
      const goal = prepareGoal(ctx, def);
      return goal ? [{ goal, fresh: last.has(def.id) ? 0 : 1, score: drawScore(world, def.id, def.weight, group.id) }] : [];
    })
    .sort((a, b) => b.fresh - a.fresh || b.score - a.score)
    .map((x) => x.goal);
  return all.slice(0, n).map((goal) => ({ ...goal, id: newId(world, 'goal') }));
}

/** First day of a season, or of the protagonist in the group. */
export function openGroupGoals(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.goals.group;
  const { month, day } = data.balance.time.seasonStart;
  const gone = diffDays(`${world.season}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, world.date);
  const state: GroupGoals = { groupId: group.id, season: world.season, options: [], decideOn: addDays(world.date, cfg.decideAfterDays), ballot: null, active: [] };
  world.goals.group = state;
  if (gone > cfg.lateDays) return;
  state.options = groupOptions(ctx, group);
  if (state.options.length === 0) return;
  const part = groupGoalsPart(world, data, group.id);
  if (part === 'leader' || part === 'voter')
    say(ctx, `group.${part === 'leader' ? 'choose' : 'vote'}`, { group: group.name, count: cfg.perSeason, day: state.decideOn }, true);
}

/** The two the board wants most; the leader's ballot weighs more, the protagonist's is the one he gave. */
export function boardChoice(world: World, data: GameData, group: Group, state: GroupGoals): string[] {
  const cfg = data.balance.goals.group;
  const leaderId = groupLeaderId(group);
  const votes = new Map(state.options.map((o) => [o.id, 0]));
  for (const id of boardMemberIds(world, data, group)) {
    const mine = id === world.protagonistId;
    if (mine && !state.ballot) continue;
    const ballot = mine
      ? state.ballot!
      : [...state.options]
          .map((o) => [o.id, drawScore(world, o.goalId, goalDef(data, o.goalId)?.weight ?? 1, id)] as const)
          .sort((a, b) => b[1] - a[1])
          .slice(0, cfg.perSeason)
          .map(([x]) => x);
    for (const x of ballot) votes.set(x, (votes.get(x) ?? 0) + (id === leaderId ? cfg.leaderWeight : 1));
  }
  // The order of the proposals settles a tie, and a group without a board.
  return state.options
    .map((o, i) => [o.id, votes.get(o.id) ?? 0, i] as const)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .slice(0, cfg.perSeason)
    .map(([id]) => id);
}

export function decideGroupGoals(ctx: SimContext, ids: readonly string[], how: 'own' | 'board' | 'group'): void {
  const { world, data } = ctx;
  const state = world.goals.group;
  const group = state && world.groups[state.groupId];
  if (!state || !group) return;
  state.active = state.options.flatMap((o) => {
    const def = goalDef(data, o.goalId);
    return def && ids.includes(o.id) ? [{ ...startGoal(ctx, def, o), dueOn: seasonLastDay(data, world.season) }] : [];
  });
  state.options = [];
  const [a, b] = state.active;
  if (how === 'own' || !a || !b || groupGoalsPart(world, data, group.id) === 'outside') return;
  const leader = world.members[groupLeaderId(group) ?? ''];
  say(
    ctx,
    how === 'board' ? 'group.decidedVote' : 'group.decided',
    {
      ...a.params,
      group: group.name,
      goalId: a.goalId,
      goalTarget: a.target,
      goalId2: b.goalId,
      goalTarget2: b.target,
      ...(leader && { leader: fullName(leader) }),
    },
    false,
  );
}

function closeGroupGoal(ctx: SimContext, state: GroupGoals, group: Group | undefined, goal: ActiveGoal, outcome: GoalOutcome): void {
  const { world, data } = ctx;
  const { goals } = world;
  const cfg = data.balance.goals;
  state.active = state.active.filter((g) => g.id !== goal.id);
  goals.groupHistory = [...goals.groupHistory, closedGoal(world, data, goal, outcome)].slice(-cfg.history);
  if (!group || (outcome !== 'reached' && outcome !== 'failed')) return;
  const { cohesion, reputation, morale } = cfg.group[outcome];
  shift(group, { cohesion, reputation });
  shiftMorale(world, group, morale);
  const def = goalDef(data, goal.goalId);
  if (def) applyEffects(ctx, outcome === 'reached' ? def.reward : def.failure, { actors: {}, params: goal.params });
  if (groupGoalsPart(world, data, group.id) !== 'outside') tellGoal(ctx, goal, outcome, `goalsMsg.group.${outcome}.title`);
  if (outcome === 'reached')
    pushNews(goalContext(ctx, `news.${goal.id}`), {
      key: 'news.goals.reached',
      params: { ...goal.params, group: group.name, club: clubDef(data, world.followedClubId).name, goalId: goal.goalId },
      scope: 'local',
    });
}

/** Closes one of the goals under way of the group (daily pass). */
export function closeOfGroup(ctx: SimContext, goal: ActiveGoal, outcome: GoalOutcome): void {
  const state = ctx.world.goals.group;
  if (state) closeGroupGoal(ctx, state, ctx.world.groups[state.groupId], goal, outcome);
}

/** Every morning: a new season, a new group, the day of the decision. */
export function runGroupGoals(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = affiliatedGroup(world);
  const state = world.goals.group;
  if (state && (state.groupId !== group?.id || state.season !== world.season)) {
    for (const goal of [...state.active]) closeGroupGoal(ctx, state, undefined, goal, 'void');
    world.goals.group = null;
  }
  if (!group || group.dissolvedOn) return;
  if (!world.goals.group) openGroupGoals(ctx, group);
  const now = world.goals.group;
  if (!now || now.options.length === 0 || world.date < now.decideOn) return;
  const part = groupGoalsPart(world, data, group.id);
  decideGroupGoals(ctx, boardChoice(world, data, group, now), part === 'voter' || part === 'leader' ? 'board' : 'group');
}

