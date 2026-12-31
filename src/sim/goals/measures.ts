/**
 * What a goal looks at (sez. 8.4). Kinds and meaning: src/data/schemas/goals.ts GoalMeasure.
 *
 *   levelOf(world, data, measure, goal)   the number as the world shows it now (totals for the "since" ones)
 *   valueOf(world, data, def, goal)       what counts for the goal: the total less the one of the first day
 *   countToday(world, data, measure, goal) end of the day: what the world does not keep (matches in a row, missed
 *                                         ones, choreographies, support)
 */
import { addDays, DAYS_PER_YEAR, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { GoalDef, GoalMeasure, GoalMeasureType } from '@/data/schemas/goals';
import { shutOutOf } from '@/sim/career/attendance';
import { rightOf } from '@/sim/career/powers';
import { holdsOrImplies, memberLevel } from '@/sim/career/roles';
import { homeSchedule, sectorClosed } from '@/sim/club/sector';
import { affiliatedGroup, statValue } from '@/sim/events/context';
import { round1 } from '@/sim/football/math';
import { clubState, findMatch } from '@/sim/football/state';
import { activeGroup, bestContact } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { getRivalry } from '@/sim/rivals/relations';
import { clubRelation } from '@/sim/support/planBase';
import type { ActiveGoal, OfferedGoal } from './types';

type Subject = Pick<OfferedGoal, 'actors' | 'roleId' | 'groupId' | 'offeredOn'> & Partial<Pick<ActiveGoal, 'startedOn' | 'count'>>;

/** Totals that only grow: the goal counts what comes after its first day. */
const SINCE: readonly GoalMeasureType[] = ['matches', 'tasks', 'given', 'merchSold'];
/** Read from a dated register, from the first day on. */
const DATED: readonly GoalMeasureType[] = ['trips', 'awayPeople', 'fines'];
/** Counted day by day in the goal itself (`count`). */
const COUNTED: readonly GoalMeasureType[] = ['streak', 'missed', 'trouble', 'choreographies', 'support'];

export const countsByItself = (m: GoalMeasure): boolean => COUNTED.includes(m.type);
/** Nothing done before the first day counts. */
export const countsFromStart = (m: GoalMeasure): boolean => SINCE.includes(m.type) || DATED.includes(m.type) || countsByItself(m);

const groupOf = (world: World, goal: Subject): Group | null => activeGroup(world, goal.groupId) ?? affiliatedGroup(world);

function matchesOf(p: Protagonist, where: 'home' | 'away' | 'any'): number {
  return where === 'any' ? p.attendance.home + p.attendance.away : p.attendance[where];
}

/** Euro given to his group in this season and the last ones the register keeps. */
const givenSoFar = (p: Protagonist): number => -p.purse.seasons.reduce((sum, s) => sum + (s.lines.given ?? 0), 0);

function tripsSince(world: World, from: GameDate): number[] {
  return world.trips.history.filter((t) => t.date >= from && t.status === 'done').map((t) => t.participants);
}

/** Does he hold the role, or one that includes it? */
const holds = (data: GameData, p: Protagonist, roleId: string | null): boolean => roleId !== null && holdsOrImplies(data, p, roleId);

export function levelOf(world: World, data: GameData, m: GoalMeasure, goal: Subject): number {
  const p = getProtagonist(world);
  const group = groupOf(world, goal);
  const from = goal.startedOn ?? goal.offeredOn;
  switch (m.type) {
    case 'matches':
      return matchesOf(p, m.where);
    case 'curvaMatches':
      return p.career.curvaMatchesSeason;
    case 'hubVisits':
      return p.career.hubVisits.career;
    case 'tasks':
      return p.career.taskStats.completed;
    case 'stat':
      return statValue(world, data, m.key);
    case 'attribute':
      return p.attributes[m.key];
    case 'relation':
      return getRelation(world, p.id, goal.actors[m.actor] ?? '');
    case 'contact': {
      const best = group ? bestContact(world, group, p.id) : null;
      return best ? getRelation(world, p.id, best) : 0;
    }
    case 'friends':
      return group ? group.memberIds.filter((id) => id !== p.id && getRelation(world, p.id, id) >= m.min).length : 0;
    case 'level':
      return memberLevel(data, p);
    case 'role':
      return holds(data, p, goal.roleId) ? 1 : 0;
    case 'given':
      return givenSoFar(p);
    case 'streak':
    case 'missed':
    case 'trouble':
    case 'choreographies':
    case 'support':
      return goal.count ?? 0;
    case 'trips':
      return tripsSince(world, from).filter((people) => people >= m.min).length;
    case 'awayPeople':
      return Math.max(0, ...tripsSince(world, from));
    case 'groupStat':
      return group?.stats[m.key] ?? 0;
    case 'people':
      return group ? group.memberIds.length + group.baseMembers : 0;
    case 'treasury':
      return group?.treasury ?? 0;
    case 'legalFund':
      return group?.legalFund ?? 0;
    case 'followers':
      return world.media.social[group?.id ?? '']?.followers ?? 0;
    case 'merchSold':
      return group ? Object.values(group.merch.sold).reduce((sum, n) => sum + n, 0) : 0;
    case 'fines':
      return clubState(world, world.followedClubId).sanctions.filter((s) => s.kind === 'fine' && s.date >= from).length;
    case 'clubRelation':
      return group ? clubRelation(world, group.id) : 0;
  }
}

export function valueOf(world: World, data: GameData, def: Pick<GoalDef, 'measure'>, goal: Subject & Pick<OfferedGoal, 'baseline'>): number {
  const now = levelOf(world, data, def.measure, goal);
  return round1(SINCE.includes(def.measure.type) ? Math.max(0, now - goal.baseline) : now);
}

/** What the last season was like, for targets that start from it; null: the number of the day does. */
export function usual(world: World, m: GoalMeasure): number | null {
  if (m.type === 'awayPeople') return Math.max(0, ...tripsSince(world, addDays(world.date, -DAYS_PER_YEAR)));
  if (m.type !== 'support') return null;
  const home = world.matchReports.filter((r) => r.homeId === world.followedClubId).map((r) => r.support.home);
  return home.length > 0 ? home.reduce((a, b) => a + b, 0) / home.length : 0;
}

/**
 * There is still a chance: a rival has to come for a derby, the group must be big enough for the trip or the friends,
 * and shows are asked to who decides them (the others can only offer, match by match).
 */
export function possible(world: World, data: GameData, m: GoalMeasure, target: number): boolean {
  const group = affiliatedGroup(world);
  const cfg = data.balance.goals.possible;
  const travellers = (group ? group.memberIds.length + group.baseMembers : 0) * cfg.awayShare;
  if (m.type === 'trips') return m.min <= travellers;
  if (m.type === 'awayPeople') return target <= travellers;
  if (m.type === 'friends') return group !== null && target <= group.memberIds.length * cfg.friendsShare;
  if (m.type !== 'choreographies') return true;
  if (rightOf(data, getProtagonist(world), data.balance.powers.match.choreography) !== 'direct') return false;
  return !m.derby || homeSchedule(world).some((x) => x.result === null && x.away && isRival(world, data, x.away));
}

const isRival = (world: World, data: GameData, clubId: string): boolean =>
  ['rival', 'hatred'].includes(getRivalry(world, data, world.followedClubId, clubId).type);

/** Match of the followed club played today, as he and the curva lived it. */
function playedToday(world: World): Protagonist['career']['lastMatch'] {
  const last = getProtagonist(world).career.lastMatch;
  return last?.date === world.date ? last : null;
}

export function countToday(world: World, data: GameData, m: GoalMeasure, goal: ActiveGoal): void {
  const last = playedToday(world);
  if (!last) return;
  const match = findMatch(world, last.matchId)?.match;
  if (!match) return;
  if (m.type === 'streak' || m.type === 'missed') {
    if (m.where !== 'any' && (m.where === 'home') !== last.home) return;
    // Nobody could be there, or he could not: it neither counts nor breaks the row.
    if (!last.attended && (sectorClosed(world, match) || shutOutOf(world, data, getProtagonist(world), match))) return;
    if (m.type === 'missed') goal.count += last.attended ? 0 : 1;
    else {
      goal.run = last.attended ? goal.run + 1 : 0;
      goal.count = Math.max(goal.count, goal.run);
    }
  }
  if (m.type === 'choreographies') {
    const plan = world.matchdayPlans[last.matchId];
    if (plan?.prematch?.choreography?.result !== 'success') return;
    if (m.derby && !isRival(world, data, last.opponentId)) return;
    goal.count += 1;
  }
  if (m.type === 'support' && last.home) {
    const report = world.matchReports.find((r) => r.matchId === last.matchId);
    if (!report) return;
    // Running average: `run` is how many matches it is made of.
    goal.count = round1((goal.count * goal.run + report.support.home) / (goal.run + 1));
    goal.run += 1;
  }
}
