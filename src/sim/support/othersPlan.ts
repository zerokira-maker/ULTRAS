/**
 * The parts of the plan that are not up to the protagonist (sim/career/powers.ts): whoever is in charge sees to them
 * a couple of days before the match (balance matchday.plan.byOthers), so the group is ready without him too. Only
 * what is still empty: the setlist, the banner of the group and the stewards. The choreography is the leader's
 * (leaderPlan.ts), flags and drums already have their own people, and the trip its own plan.
 */
import type { World } from '@/core/world';
import type { SimContext } from '@/core/system';
import { lotKey } from '@/core/lots';
import type { GameData } from '@/data/loader';
import type { MatchPart } from '@/data/schemas/powersBalance';
import { lot } from '@/sim/football/math';
import { nextMatch } from '@/sim/events/context';
import type { Group } from '@/sim/group/types';
import { hasActiveDaspo, isInjured } from '@/sim/members/people';
import { knowledgeOf } from './chants';
import { canEditPart, openPlan } from './plan';
import { daysBetween, planOf } from './planBase';

/** The chants the curva sings best, not always the same ones. Never offensive, never against the club. */
function pickSetlist(world: World, data: GameData, matchId: string): string[] {
  const { setlist, variety } = data.balance.matchday.plan.byOthers;
  return data.content.chants.chants
    .filter((c) => c.category !== 'offensive' && c.type !== 'protest')
    .map((c) => {
      const mood = 1 - variety * lot(world.seed, matchId, lotKey('support', 'othersSetlist'), c.id);
      return { id: c.id, score: c.itEffect * knowledgeOf(world, data, c.id) * mood };
    })
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
    .slice(0, setlist)
    .map((c) => c.id);
}

/** Who has the job first, then the coolest heads; never the protagonist, whom nobody has asked. */
function pickStewards(world: World, data: GameData, group: Group, date: string): string[] {
  const jobs = data.balance.powers.match.stewards.direct;
  return group.memberIds
    .flatMap((id) => world.members[id] ?? [])
    .filter((m) => m.id !== world.protagonistId && !hasActiveDaspo(m, date) && !isInjured(m, date))
    .map((m) => ({
      id: m.id,
      job: m.roles.some((r) => jobs.includes(r)) ? 1 : 0,
      score: m.attributes.physique + m.attributes.composure,
    }))
    .sort((a, b) => b.job - a.job || b.score - a.score || (a.id < b.id ? -1 : 1))
    .slice(0, data.balance.matchday.plan.assignmentNeeded.stewards)
    .map((m) => m.id);
}

/** Day start. Pure lots: nothing else in the world moves. */
export function othersPrepare(ctx: SimContext): void {
  const { world, data } = ctx;
  const match = nextMatch(world, data);
  if (!match || daysBetween(world.date, match.date) > data.balance.matchday.plan.byOthers.days) return;
  const { matchId } = match;
  const group = openPlan(ctx, matchId);
  if ('ok' in group) return;
  const theirs = (part: MatchPart): boolean => !canEditPart(ctx, part, matchId);
  const plan = planOf(world, matchId);
  if (theirs('setlist') && plan.chantSetlist.length === 0)
    plan.chantSetlist = pickSetlist(world, data, matchId);
  if (theirs('banners') && plan.banners.length === 0)
    plan.banners = [{ id: `${matchId}-b1`, kind: 'group', text: null, topic: null }];
  if (theirs('stewards') && plan.assignments.stewards.length === 0)
    plan.assignments.stewards = pickStewards(world, data, group, match.date);
}
