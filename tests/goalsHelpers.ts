/** Shared by the tests of the goals (M10): a protagonist in a group with a role, and a hand on every number a goal reads. */
import { expect } from 'vitest';
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { paramsOfKeys } from '@/data/textCatalog';
import type { GoalDef } from '@/data/schemas/goals';
import { assignRole } from '@/sim/career/roles';
import { missingParams } from '@/sim/events/context';
import { goalDef, prepareGoal, seasonOf, startGoal } from '@/sim/goals/common';
import { countToday } from '@/sim/goals/measures';
import { aimableRoles } from '@/sim/goals/personal';
import { goalsSystem } from '@/sim/goals/system';
import type { ActiveGoal, OfferedGoal } from '@/sim/goals/types';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry } from '@/sim/rivals/relations';
import { setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { together } from './partnerHelpers';
import { as, clubData, ourMatches, setup, US } from './clubHelpers';
import { realData, type TestContext } from './helpers';

/** The goals of the game, no events, no tasks. */
export const goalsData = (mutate: (d: GameData) => void = () => undefined): GameData => clubData(mutate);

export interface Scene {
  ctx: TestContext;
  p: Protagonist;
  group: Group;
}

/** First day of a month of the first season, the protagonist in a group with this role. */
export function scene(roleId = 'active-member', opts: { month?: number; data?: GameData; seed?: number } = {}): Scene {
  const ctx = setup(opts.data ?? goalsData(), opts.seed);
  const { p, group } = as(ctx, roleId);
  p.status.daspo = null;
  p.career.seasonTicketSeason = ctx.world.season;
  ctx.world.inbox = [];
  const month = opts.month ?? 7;
  ctx.setDate(`${month >= 7 ? ctx.world.season : ctx.world.season + 1}-${String(month).padStart(2, '0')}-02`);
  return { ctx, p, group };
}

export const morning = (ctx: TestContext): void => goalsSystem.onDayStart!(ctx);
export const evening = (ctx: TestContext): void => goalsSystem.onDayEnd!(ctx);
export function tomorrow(ctx: TestContext, days = 1): void {
  ctx.setDate(addDays(ctx.world.date, days));
  ctx.world.season = seasonOf(ctx.data, ctx.world.date);
}

/** A match of ours played today, as he and the curva lived it: what the goals count in the evening. */
export function matchToday(
  { ctx, p }: Scene,
  goal: ActiveGoal,
  how: { home?: boolean; attended?: boolean; rival?: boolean; choreography?: 'success' | 'failure'; support?: number } = {},
): void {
  const { world, data } = ctx;
  const { home = true, attended = true, rival, choreography, support } = how;
  const isRival = (id: string): boolean => ['rival', 'hatred'].includes(getRivalry(world, data, US, id).type);
  const m = ourMatches(world).find((x) => (x.home === US) === home && (rival === undefined || isRival(home ? x.away! : x.home!) === rival))!;
  const opponentId = (home ? m.away : m.home)!;
  p.career.lastMatch = { matchId: m.id, date: world.date, home, opponentId, outcome: 'win', attended };
  delete world.matchdayPlans[m.id];
  if (choreography) world.matchdayPlans[m.id] = { prematch: { choreography: { result: choreography } } } as unknown as World['matchdayPlans'][string];
  if (support !== undefined) world.matchReports = [{ matchId: m.id, homeId: US, support: { home: support, away: 0 } } as World['matchReports'][number]];
  countToday(world, data, goalDef(data, goal.goalId)!.measure, goal);
  p.career.lastMatch = null;
}

/** Days one by one, the goals only. */
export function days(ctx: TestContext, n: number): void {
  for (let i = 0; i < n; i++) {
    evening(ctx);
    tomorrow(ctx);
    morning(ctx);
  }
}

/** What a scene needs for a goal to be proposed, when an active member in July is not enough. */
const NEEDS: Record<string, { role?: string; month?: number; set?: (s: Scene) => void }> = {
  'winter-away': { month: 1 },
  'make-peace': { set: ({ ctx, p, group }) => setRelation(ctx.world, p.id, someone(ctx.world, group, p), -40) },
  'boss-trust': { set: ({ ctx, p, group }) => group.memberIds.forEach((id) => id !== p.id && setRelation(ctx.world, p.id, id, 0)) },
  'board-friend': { set: ({ ctx, p, group }) => group.memberIds.forEach((id) => id !== p.id && setRelation(ctx.world, p.id, id, 0)) },
  'into-the-board': { role: 'choreo-head' },
  'lead-the-group': { role: 'board-member' },
  'low-profile': { set: ({ p }) => void (p.status.heat = 60) },
  'give-back': { set: ({ p }) => void (p.personalMoney = 900) },
  'time-for-two': { set: ({ ctx }) => void together(ctx, 'partner', 30) },
  'good-worker': { set: ({ p }) => void (p.job.standing = 50) },
  louder: { set: ({ p }) => void (p.attributes.voice = 9) },
  'a-name': { set: ({ p }) => void (p.status.respect = 30) },
  'three-shows': { role: 'choreo-head' },
  'page-grows': { role: 'social-media-manager' },
  'stall-sells': { role: 'merchandising' },
  'full-coaches': { role: 'trip-organizer' },
  'defence-money': { role: 'legal-head' },
  'club-door': { role: 'institutional-relations-head' },
  'group-shows': { role: 'choreo-head' },
  'group-derby-show': { role: 'choreo-head' },
  'group-cash': { set: ({ group }) => void (group.treasury = 2000) },
  'group-together': { set: ({ group }) => void (group.stats.cohesion = 55) },
  'group-respect': { set: ({ group }) => void (group.stats.respect = 50) },
  'group-image': { set: ({ group }) => void (group.stats.publicImage = 40) },
  'group-quiet': { set: ({ group }) => void (group.stats.heat = 60) },
};

const someone = (world: World, group: Group, p: Protagonist): string =>
  group.memberIds.find((id) => id !== p.id && !world.members[id]!.roles.includes('group-leader'))!;

/** A scene where this goal of the game can be proposed. First steps: somebody outside, who frequents a group. */
export function sceneFor(def: GoalDef): Scene {
  const need = NEEDS[def.id] ?? {};
  if (def.scope !== 'first') {
    const s = scene(need.role, { month: need.month });
    need.set?.(s);
    return s;
  }
  const ctx = setup(goalsData());
  const p = getProtagonist(ctx.world);
  p.roles = [def.id === 'first-card' ? 'sympathizer' : def.id === 'first-curva' ? 'season-ticket-holder' : 'curva-fan'];
  if (def.id === 'first-contact') p.career.hubVisits.career = 4;
  tomorrow(ctx);
  return { ctx, p, group: ctx.world.groups[p.career.affiliatedGroupId!]! };
}

export function offerOf({ ctx }: Scene, def: GoalDef): OfferedGoal | null {
  const roleId = def.measure.type === 'role' ? (aimableRoles(ctx.world, ctx.data, def)[0] ?? null) : null;
  return prepareGoal(ctx, def, roleId);
}

/** Puts it among the ones under way, where its scope wants it. */
export function follow(s: Scene, id: string): ActiveGoal {
  const { world, data } = s.ctx;
  const def = goalDef(data, id)!;
  const offer = offerOf(s, def);
  expect(offer, `${id} cannot be proposed`).not.toBeNull();
  const goal = startGoal(s.ctx, def, offer!);
  if (def.scope === 'personal') world.goals.active.push(goal);
  else if (def.scope === 'first') world.goals.first = goal;
  else world.goals.group = { groupId: s.group.id, season: world.season, options: [], decideOn: world.date, ballot: null, active: [goal] };
  return goal;
}

/** Brings what the goal looks at to `n`: the total since its first day, for those that count from there. */
export function bring(s: Scene, def: GoalDef, goal: ActiveGoal, n: number): void {
  const { ctx, p, group } = s;
  const { world, data } = ctx;
  const m = def.measure;
  const trip = (participants: number): void => {
    world.trips.history.push({
      matchId: `m-${world.trips.history.length}`, date: world.date, destinationClubId: 'romula', transport: 'coach', participants,
      status: 'done', bannedBy: null, paidByGroup: 0, clashIds: [], hospitality: [], reputation: 0,
    });
  };
  const others = group.memberIds.filter((id) => id !== p.id);
  switch (m.type) {
    case 'matches':
      p.attendance[m.where === 'home' ? 'home' : 'away'] += n;
      return;
    case 'curvaMatches':
      p.career.curvaMatchesSeason = n;
      return;
    case 'hubVisits':
      p.career.hubVisits.career = n;
      return;
    case 'tasks':
      p.career.taskStats.completed += n;
      return;
    case 'stat':
      if (m.key === 'personalMoney') p.personalMoney = n;
      else if (m.key === 'heat' || m.key === 'respect') p.status[m.key] = n;
      else if (m.key === 'partnerSatisfaction') p.personalLife.partnerSatisfaction = n;
      else if (m.key === 'jobStanding') p.job.standing = n;
      else throw new Error(`bring: ${m.key}`);
      return;
    case 'attribute':
      p.attributes[m.key] = n;
      return;
    case 'relation':
      setRelation(world, p.id, goal.actors[m.actor]!, n);
      return;
    case 'contact':
      setRelation(world, p.id, others[0]!, n);
      return;
    case 'friends':
      others.forEach((id, i) => setRelation(world, p.id, id, i < n ? m.min : 0));
      return;
    case 'level':
      if (n > 0) assignRole(world, data, p.id, 'card-holder', group.id);
      return;
    case 'role':
      if (n > 0) assignRole(world, data, p.id, goal.roleId!, group.id);
      return;
    case 'given':
      p.purse.seasons.push({ season: world.season, lines: { given: -n } });
      return;
    case 'streak':
      for (let i = 0; i < n; i++) matchToday(s, goal, { home: i % 2 === 0 });
      return;
    case 'missed':
      for (let i = 0; i < n; i++) matchToday(s, goal, { attended: false });
      return;
    case 'trouble':
      goalsSystem.init!(ctx);
      for (let i = 0; i < n; i++) ctx.bus.emit('law:case', { memberId: p.id } as never);
      return;
    case 'choreographies':
      for (let i = 0; i < n; i++) matchToday(s, goal, { rival: m.derby, choreography: 'success' });
      return;
    case 'support':
      matchToday(s, goal, { support: n });
      return;
    case 'trips':
      for (let i = 0; i < n; i++) trip(m.min);
      return;
    case 'awayPeople':
      trip(n);
      return;
    case 'groupStat':
      group.stats[m.key] = n;
      return;
    case 'people':
      group.baseMembers = n - group.memberIds.length;
      return;
    case 'treasury':
      group.treasury = n;
      return;
    case 'legalFund':
      group.legalFund = n;
      return;
    case 'followers':
      world.media.social[group.id]!.followers = n;
      return;
    case 'merchSold':
      group.merch.sold.scarf += n;
      return;
    case 'fines':
      for (let i = 0; i < n; i++)
        world.clubs[US]!.sanctions.push({ id: `s-${i}`, date: world.date, kind: 'fine', amount: 1000, matches: 0 });
      return;
    case 'clubRelation':
      world.clubs[US]!.relationWithGroups[group.id] = n;
      return;
  }
}

/** Every param the texts of the messages use is there. */
export function checkTexts({ world }: { world: Readonly<World> }): void {
  const { text } = realData();
  for (const m of [...world.inbox, ...world.news])
    expect(missingParams(paramsOfKeys(text, [m.titleKey, m.bodyKey]), m.params ?? {}), m.bodyKey).toEqual([]);
}
