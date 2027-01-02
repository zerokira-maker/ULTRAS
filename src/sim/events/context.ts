/**
 * What events and tasks can read about the protagonist's world: affiliated group,
 * derived stat values, actor binding and the standard text params.
 */
import { addDays, diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import { personParams } from '@/core/text';
import type { MessagePerson, TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ActorSelector, TrialFilter } from '@/data/schemas/events';
import type { ConditionStatKey } from '@/data/schemas/people';
import { holdsOrImplies, memberLevel, primaryRole } from '@/sim/career/roles';
import { clubDef, hasClub } from '@/sim/football/defs';
import { clubState, findMatch } from '@/sim/football/state';
import { accountsParams } from '@/sim/economy/accountsEvents';
import { merchParams } from '@/sim/economy/merchEvents';
import { equipmentParams } from '@/sim/group/equipmentEvents';
import { hqParams } from '@/sim/group/hqEvents';
import { bestContact, boardMemberIds, groupLeaderId, supervisorFor } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist, hasActiveDaspo } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { dealingsParams } from '@/sim/economy/dealings';
import { bannedParams, neverHelped, treatmentOf } from '@/sim/law/banned';
import { accusedAmong } from '@/sim/law/eventEffects';
import { movementParams } from '@/sim/movement/rules';
import { measureParams } from '@/sim/politics/texts';
import { closestFriend } from '@/sim/rivals/relations';
import { allyCallParams } from '@/sim/rivals/ties';
import { truceParams } from '@/sim/rivals/truces';
import type { Protagonist } from '@/sim/members/types';
import type { EffectScope, ScopeClubs, ScopeGroups, ScopeStrangers } from './types';

/** The protagonist's group (member) or the group whose hub he frequents (level 0). */
export function affiliatedGroup(world: World): Group | null {
  const p = getProtagonist(world);
  const id = p.groupId ?? p.career.affiliatedGroupId;
  return id ? (world.groups[id] ?? null) : null;
}

export function statValue(world: World, data: GameData, key: ConditionStatKey): number {
  const p = getProtagonist(world);
  switch (key) {
    case 'respect':
    case 'morale':
    case 'heat':
    case 'condition':
    case 'availability':
      return p.status[key];
    case 'partnerSatisfaction':
    case 'familyPressure':
      return p.personalLife[key];
    case 'jobStanding':
      return p.job.standing;
    case 'personalMoney':
      return p.personalMoney;
    case 'treasury':
      return affiliatedGroup(world)?.treasury ?? 0;
    case 'age':
      return p.age;
    case 'level':
      return memberLevel(data, p);
    case 'daysInGroup':
      return p.joinedOn ? diffDays(p.joinedOn, world.date) : 0;
    case 'curvaMatchesSeason':
      return p.career.curvaMatchesSeason;
    case 'hubVisitsSeason':
      return p.career.hubVisits.season;
    case 'attendanceSeason':
      return p.attendance.season.home + p.attendance.season.away;
    case 'attendanceCareer':
      return p.attendance.career;
    case 'groupRespect':
      return affiliatedGroup(world)?.stats.respect ?? 0;
    case 'legalFund':
      return affiliatedGroup(world)?.legalFund ?? 0;
    case 'groupCohesion':
      return affiliatedGroup(world)?.stats.cohesion ?? 0;
    case 'groupPeople': {
      const group = affiliatedGroup(world);
      return group ? group.memberIds.length + group.baseMembers : 0;
    }
    case 'tasksCompleted':
      return p.career.taskStats.completed;
    case 'tasksFailed':
      return p.career.taskStats.failed;
  }
}

const nameOf = (person: { firstName: string; lastName: string }): string => `${person.firstName} ${person.lastName}`;

export interface FollowedMatchRef {
  matchId: string;
  date: string;
  kickoff: string;
  /** Opponent club id. */
  clubId: string;
  /** Club of the home side: the match is in its city. */
  hostId: string;
  home: boolean;
  played: boolean;
}

function followedRef(world: World, data: GameData, matchId: string): FollowedMatchRef | null {
  const loc = findMatch(world, matchId);
  if (!loc) return null;
  const m = loc.match;
  const home = m.home === world.followedClubId;
  const clubId = home ? m.away : m.home;
  if (!clubId || !hasClub(data, clubId)) return null; // undrawn cup slot
  return { matchId: m.id, date: m.date, kickoff: m.kickoff, clubId, hostId: m.home, home, played: m.result !== null };
}

/** The followed club's match scheduled today (played or not), from the agenda. */
export function todaysMatch(world: World, data: GameData): FollowedMatchRef | null {
  for (const e of world.agenda) {
    if (e.date > world.date) break;
    if (e.date === world.date && e.kind === 'match' && e.refId) {
      const ref = followedRef(world, data, e.refId);
      if (ref) return ref;
    }
  }
  return null;
}

/** Next followed-club match still to play, from `fromDays` days from now (0: today's counts, before it is played); `home`: only home (true) or away (false) ones. */
export function nextMatch(world: World, data: GameData, fromDays = 0, home?: boolean): FollowedMatchRef | null {
  const from = fromDays === 0 ? world.date : addDays(world.date, fromDays);
  for (const e of world.agenda) {
    if (e.date < from || e.kind !== 'match' || !e.refId) continue;
    const ref = followedRef(world, data, e.refId);
    if (ref && !ref.played && (home === undefined || ref.home === home)) return ref;
  }
  return null;
}

/** The match an effect skipMatch / attendMatch is about, null when there is none. */
export function matchOfEffect(
  world: World,
  data: GameData,
  e: { which: 'today' | 'next'; home?: boolean | undefined },
): FollowedMatchRef | null {
  const next = nextMatch(world, data, 0, e.home);
  return next && e.which === 'today' && next.date !== world.date ? null : next;
}

/**
 * Which match {opponent} refers to:
 *   last  the protagonist's career.lastMatch (post-match events)
 *   next  nextMatch()
 *   auto  last if that match was played today, else next (default for tasks and events)
 */
export type OpponentSource = 'last' | 'next' | 'auto';

/** Opponent club id for `source`, or null when there is no such match. */
export function resolveOpponent(world: World, data: GameData, source: OpponentSource): string | null {
  const last = getProtagonist(world).career.lastMatch;
  const useLast = source === 'last' || (source === 'auto' && last !== null && last.date === world.date);
  if (useLast) {
    const id = last?.opponentId;
    return id && hasClub(data, id) ? id : null;
  }
  return nextMatch(world, data)?.clubId ?? null;
}

function matchesFilters(ctx: SimContext, p: Protagonist, id: string, sel: ActorSelector): boolean {
  const m = ctx.world.members[id];
  if (!m) return false;
  const rel = getRelation(ctx.world, p.id, id);
  if (sel.minRelation !== undefined && rel < sel.minRelation) return false;
  if (sel.maxRelation !== undefined && rel > sel.maxRelation) return false;
  const level = memberLevel(ctx.data, m);
  if (sel.minLevel !== undefined && level < sel.minLevel) return false;
  if (sel.maxLevel !== undefined && level > sel.maxLevel) return false;
  if (sel.minYears !== undefined && m.yearsInGroup < sel.minYears) return false;
  if (sel.maxYears !== undefined && m.yearsInGroup > sel.maxYears) return false;
  if (sel.banned !== undefined && hasActiveDaspo(m, ctx.world.date) !== sel.banned) return false;
  if (sel.bannedState) {
    const group = affiliatedGroup(ctx.world);
    if (!group) return false;
    if (!(sel.bannedState === 'forgotten' ? neverHelped(ctx.world, ctx.data, group, m) : treatmentOf(ctx.world, ctx.data, group, m) === 'supported')) return false;
  }
  if (sel.roles && !sel.roles.some((r) => holdsOrImplies(ctx.data, m, r))) return false;
  return true;
}

/**
 * Binds actor names to member ids. Inherited bindings (chained events, tasks)
 * are kept when the member still exists. Returns null if an actor cannot be bound.
 * Consumes the RNG only for random picks (groupMember, boardMember). `trial`: the one an accused must have.
 */
export function bindActors(
  ctx: SimContext,
  selectors: Record<string, ActorSelector>,
  inherited: Record<string, string> = {},
  trial: TrialFilter = {},
): Record<string, string> | null {
  const names = Object.keys(selectors);
  if (names.length === 0) return {};
  const group = affiliatedGroup(ctx.world);
  if (!group) return null;
  const p = getProtagonist(ctx.world);
  const bound: Record<string, string> = {};
  const used = new Set<string>([p.id]);
  for (const name of names) {
    const prev = inherited[name];
    if (prev && ctx.world.members[prev]) {
      bound[name] = prev;
      used.add(prev);
    }
  }
  for (const name of names) {
    if (bound[name]) continue;
    const sel = selectors[name] as ActorSelector;
    const pool = group.memberIds.filter((id) => !used.has(id) && matchesFilters(ctx, p, id, sel));
    let picked: string | null = null;
    switch (sel.pick) {
      case 'groupMember':
        picked = pool.length > 0 ? ctx.rng.pick(pool) : null;
        break;
      case 'boardMember': {
        const board = new Set(boardMemberIds(ctx.world, ctx.data, group));
        const candidates = pool.filter((id) => board.has(id));
        picked = candidates.length > 0 ? ctx.rng.pick(candidates) : null;
        break;
      }
      case 'leader': {
        const leader = groupLeaderId(group);
        picked = leader && pool.includes(leader) ? leader : null;
        break;
      }
      case 'supervisor': {
        const role = memberLevel(ctx.data, p) >= 1 ? primaryRole(p) : null;
        const sup = supervisorFor(ctx.data, group, role, [p.id]);
        picked = sup && pool.includes(sup) ? sup : null;
        break;
      }
      case 'contact': {
        const best = bestContact(ctx.world, { ...group, memberIds: pool }, p.id);
        picked = best;
        break;
      }
      case 'accused':
        picked = accusedAmong(ctx.world, pool, trial);
        break;
    }
    if (!picked) return null;
    bound[name] = picked;
    used.add(picked);
  }
  return bound;
}

/** dealingsParams: asked for only by the texts that name one. */
const DEALINGS_PARAMS = ['broker', 'offerMonthly', 'exitCost'] as const;

export interface ParamOptions {
  /** Actor whose gender drives i18next `context` (default the protagonist). */
  subject?: string;
  /** Match {opponent} refers to (default 'auto'). */
  opponent?: OpponentSource;
  /** Clubs already bound to {opponent} and {friend}: not looked up again. */
  clubs?: ScopeClubs;
  /** Groups of our curva bound to {otherGroup}, {otherLeader} and {thirdGroup}. */
  groups?: ScopeGroups;
  /** People he has just met, bound to {woman} and {man}. */
  strangers?: ScopeStrangers;
  /** Place offered to our group, bound to {newPlace}, {newRent} and {newCost}. */
  place?: EffectScope['place'];
  /** Who or what a condition `past` is about: {former}, {pastClub}. */
  past?: TextParams;
  /** Params the texts actually use: lets expensive ones ({opponent}, {friend}) be skipped. Omit = all. */
  needs?: readonly string[];
}

/**
 * Standard params of every event/task text: {protagonist} {protagonistFirst} {club}
 * {city} {group} {leader} {opponent} {friend} (closest friendly fanbase), {otherGroup} {otherLeader}
 * {thirdGroup} (condition curvaGroup), {rent} {owed} {newPlace} {newRent} {newCost} (condition hq),
 * {missing} {missingCost} (condition equipment), {scarfCost} {hoodieCost} {tshirtCost} {pieces} {oldPieces} (condition merch),
 * {partyDay} (condition fundraiser), {noReceipt} {stolen} (condition accounts), {measure} (condition measure), {callDay} {callCost} (a fanbase asks for help: sim/rivals/allyCall.ts), {honourClub} (condition honourReason), {bannedCount} (condition banned), {broker} {offerMonthly} {exitCost} (condition dealings), {president} {coach} {slo} of the followed club, {partner} (first name) while he
 * has one, {former} {former_g} {pastClub} (condition past), {woman} {man} (first names of the strangers), actor params ({name}, {name_g}) and
 * `context` = gender of the subject (default the protagonist).
 * Params that cannot be resolved (no group, no match) are left out: callers check
 * the texts' needs with missingParams() before showing anything.
 */
export function buildParams(
  ctx: SimContext,
  actors: Record<string, string>,
  opts: ParamOptions = {},
): TextParams {
  const { subject, opponent = 'auto', clubs, groups, strangers, place, past, needs } = opts;
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const club = clubDef(data, world.followedClubId);
  const { president, coach } = clubState(world, world.followedClubId);
  const group = affiliatedGroup(world);
  const params: TextParams = {
    ...personParams('protagonist', fullName(p), p.gender),
    protagonistFirst: p.firstName,
    club: club.name,
    city: club.city,
    context: p.gender,
    president: nameOf(president),
    coach: nameOf(coach),
    ...(world.clubAffairs && { slo: nameOf(world.clubAffairs.slo) }),
  };
  if (group) {
    params.group = group.name;
    const leaderId = groupLeaderId(group);
    const leader = leaderId ? world.members[leaderId] : undefined;
    if (leader) Object.assign(params, personParams('leader', fullName(leader), leader.gender));
    Object.assign(params, hqParams(data, group, place), equipmentParams(data, group), merchParams(data, group), accountsParams(world, data, group));
    if (!needs || needs.includes('bannedCount')) Object.assign(params, bannedParams(world, group));
    if (!needs || DEALINGS_PARAMS.some((n) => needs.includes(n))) Object.assign(params, dealingsParams(world, data, group));
  }
  if (!needs || needs.includes('opponent')) {
    const opp = clubs?.opponent ?? resolveOpponent(world, data, opponent);
    if (opp) params.opponent = clubDef(data, opp).name;
  }
  if (!needs || needs.includes('friend')) {
    const friend = clubs?.friend ?? closestFriend(world, world.followedClubId);
    if (friend) params.friend = clubDef(data, friend).name;
  }
  const other = world.groups[groups?.other ?? ''];
  if (other) {
    params.otherGroup = other.name;
    const leader = world.members[groupLeaderId(other) ?? ''];
    if (leader) Object.assign(params, personParams('otherLeader', fullName(leader), leader.gender));
  }
  const third = world.groups[groups?.third ?? ''];
  if (third) params.thirdGroup = third.name;
  const { person } = p.personalLife;
  if (person) Object.assign(params, personParams('partner', person.firstName, person.gender));
  Object.assign(params, measureParams(world), allyCallParams(world), movementParams(world), truceParams(world, data));
  if (past) Object.assign(params, past);
  if (strangers) Object.assign(params, { woman: strangers.woman.firstName, man: strangers.man.firstName });
  for (const [name, id] of Object.entries(actors)) {
    const m = world.members[id];
    if (!m) continue;
    Object.assign(params, personParams(name, fullName(m), m.gender));
    if (name === subject) params.context = m.gender;
  }
  return params;
}

/** The characters a text built with this scope can name (never the protagonist). */
export function peopleNamed(
  world: World,
  { actors, params, groups }: Pick<EffectScope, 'actors' | 'params' | 'groups'>,
): MessagePerson[] {
  const ids = new Set(Object.values(actors));
  const addLeader = (group: Group | null | undefined, named: TextParams[string] | undefined): void => {
    const leader = group ? world.members[groupLeaderId(group) ?? ''] : undefined;
    if (leader && named === fullName(leader)) ids.add(leader.id);
  };
  addLeader(affiliatedGroup(world), params.leader);
  addLeader(world.groups[groups?.other ?? ''], params.otherLeader);
  ids.delete(world.protagonistId);
  const left = world.formerMembers?.findLast((f) => f.name === params.former);
  return [...ids].flatMap((id) => {
    const m = world.members[id];
    return m ? [{ id, name: fullName(m) }] : [];
  }).concat(left ? [{ id: left.memberId, name: left.name }] : []);
}

/** Names in `needs` that `params` does not provide (empty = every text can be rendered). */
export function missingParams(needs: readonly string[], params: TextParams): string[] {
  return needs.filter((n) => params[n] === undefined);
}
