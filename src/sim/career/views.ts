/**
 * View models for the UI (worker queries). Read-only over the World; never
 * consume the engine RNG (queryContext uses a throwaway RNG).
 *
 *   getProtagonistView(world, data)        profile: attributes, status, private life, career summary
 *   getCareerOptions(world, data)          roles with blockers/chance + level 0 actions
 *   getMatchPlans(world, data, limit)      upcoming followed-club matches with attend plan and cost
 *   getTasksView(world, data)              active tasks with approaches, recent history
 *   getGroupView(world, data, groupId?)    group identity, stats, member rows (default: affiliated group)
 *   getMemberView(world, data, memberId)   one member (visible attributes, relation with protagonist)
 * Hidden attributes are never exposed (sez. 10: revealed over time, M3).
 */
import { addDays, diffDays, type GameDate } from '@/core/date';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { AttributeKey, Gender, Ideology, MatchSlot, RiskHint } from '@/data/schemas/people';
import { affiliatedGroup } from '@/sim/events/context';
import { checkChance, chanceHint } from '@/sim/events/checks';
import { conditionsHold } from '@/sim/events/conditions';
import { queryContext } from '@/sim/events/views';
import { clubDef } from '@/sim/football/defs';
import { allMatches } from '@/sim/football/state';
import { groupLeaderId, supervisorFor } from '@/sim/group/queries';
import type { GroupStats, Headquarters } from '@/sim/group/types';
import { currentInjury, type InjuryView } from './condition';
import { canPay, fullName, getMember, getProtagonist, isInjured } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import type { Attendance, Job, LegalCase, MemberStatus, PersonalLife, Residence } from '@/sim/members/types';
import { matchWeatherView, type WeatherView } from '@/sim/weather/views';
import { matchCost, isHomeMatch, plansToAttend } from './attendance';
import { bossWarningAt, matchSlot, occupationOf } from './job';
import { clashHours, commitmentOf, leaveOpensOn, matchSpan, mondayOf, workOn, type Commitment, type Hours, type MatchSpan } from './work';
import { seasonTicketPrice, seasonTicketTarget } from './level0';
import { applicationBlockers, candidacyScore, pastOffices, trustPoints, type ApplicationBlocker } from './promotion';
import { approachTextKey, taskDef } from './tasks';
import { memberLevel, officeLeftFor } from './roles';
import { trustLevel, trustOf, type TrustLevel } from './trust';
import { weakTerms } from './verdict';
import type { CandidacyVerdict, RoleApplication, RoleSpell, ScoreTerm, TaskRecord } from './types';

type Chance = 'low' | 'medium' | 'high';

export interface PersonRef {
  id: string;
  name: string;
  gender: Gender;
  age: number;
}

export interface ProtagonistView {
  id: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  residence: Residence;
  attributes: Record<AttributeKey, number>;
  status: MemberStatus;
  /** The injury he has now and how it happened. */
  injury: InjuryView | null;
  job: Job;
  personalMoney: number;
  personalLife: PersonalLife;
  legalRecord: LegalCase[];
  ideology: Ideology;
  roles: string[];
  level: number;
  group: { id: string; name: string } | null;
  joinedOn: GameDate | null;
  attendance: Attendance;
  career: {
    startedOn: GameDate;
    seasonTicket: boolean;
    standPosition: string;
    curvaMatchesSeason: number;
    hubVisits: { season: number; career: number };
    roleHistory: RoleSpell[];
    applications: RoleApplication[];
    taskStats: { completed: number; failed: number };
  };
}

export function personRef(world: World, id: string | null): PersonRef | null {
  const m = id ? world.members[id] : undefined;
  return m ? { id: m.id, name: fullName(m), gender: m.gender, age: m.age } : null;
}

export function getProtagonistView(world: World, data: GameData): ProtagonistView {
  const p = getProtagonist(world);
  const group = affiliatedGroup(world);
  return structuredClone({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    gender: p.gender,
    age: p.age,
    residence: p.residence,
    attributes: p.attributes,
    // injuryUntil stays in the save after recovery: only a running injury is shown.
    status: { ...p.status, injuryUntil: isInjured(p, world.date) ? p.status.injuryUntil : null },
    injury: currentInjury(world, data),
    job: p.job,
    personalMoney: p.personalMoney,
    personalLife: p.personalLife,
    legalRecord: p.legalRecord,
    ideology: p.ideology,
    roles: p.roles,
    level: memberLevel(data, p),
    group: p.groupId && group ? { id: group.id, name: group.name } : null,
    joinedOn: p.joinedOn,
    attendance: p.attendance,
    career: {
      startedOn: p.career.startedOn,
      seasonTicket: p.career.seasonTicketSeason === world.season,
      standPosition: p.career.standPosition,
      curvaMatchesSeason: p.career.curvaMatchesSeason,
      hubVisits: { season: p.career.hubVisits.season, career: p.career.hubVisits.career },
      roleHistory: p.career.roleHistory,
      applications: p.career.applications,
      taskStats: p.career.taskStats,
    },
  });
}

/* ------------------------------------------------------------ career options */

export interface RoleOptionView {
  roleId: string;
  level: number;
  order: number;
  held: boolean;
  /** Held by name, not only implied by a higher one. */
  current: boolean;
  /** Held once, not now: it still opens the roles that ask for it. */
  past: boolean;
  applied: boolean;
  /** The office he would have to leave for it (two at most). */
  leaves: string | null;
  /** Empty = the protagonist can apply now. Labels: error.career.<code>. */
  blockers: ApplicationBlocker[];
  /** Qualitative chance vs the role threshold (null for level 0 / held roles). */
  chance: Chance | null;
  /** What would help him most, when the chance is not high. */
  weak: ScoreTerm[];
}

export interface CareerOptionsView {
  roles: RoleOptionView[];
  /** Where he stands against what the roles ask for. */
  respect: number;
  daysInGroup: number;
  seasonTicket: { open: boolean; owned: boolean; price: number; season: number };
  /** `raises`: attributes trained by a visit. */
  hub: { available: boolean; visitedToday: boolean; cost: number; raises: string[] };
  /** The group he frequents while he is in none, and how well they know him there. Null: he is in a group. */
  joining: { groupId: string; groupName: string; visits: number; visitsNeeded: number; known: boolean } | null;
  /** What each place in the stadium gives at every match, and whether it draws attention. */
  stands: { position: string; respect: number; relation: number; heat: number; raises: string[] }[];
  standPositions: string[];
  standPosition: string;
  /** How the last candidacies went, newest first. */
  verdicts: CandidacyVerdict[];
}

export function getCareerOptions(world: World, data: GameData): CareerOptionsView {
  const p = getProtagonist(world);
  const group = affiliatedGroup(world);
  const cfg = data.balance.career;
  const past = pastOffices(world, data);
  const roles = data.content.roles.roles
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((def): RoleOptionView => {
      const blockers = applicationBlockers(world, data, def.id);
      const held = blockers.includes('alreadyHeld');
      let chance: Chance | null = null;
      let weak: ScoreTerm[] = [];
      if (!held && !def.auto && group) {
        const decider = supervisorFor(data, group, def.id, [p.id]);
        const score = candidacyScore(world, data, p.id, def.id, decider);
        const margin =
          score.total + trustPoints(world, data, decider) -
          (cfg.candidacy.thresholdByLevel[def.level] ?? 100);
        chance = margin >= cfg.candidacy.noise ? 'high' : margin >= -cfg.candidacy.noise ? 'medium' : 'low';
        if (chance !== 'high') weak = weakTerms(data, score);
      }
      return {
        roleId: def.id,
        level: def.level,
        order: def.order,
        held,
        current: p.roles.includes(def.id),
        past: past.has(def.id) && !p.roles.includes(def.id),
        leaves: held || def.auto ? null : officeLeftFor(data, p, def.id),
        applied: p.career.applications.some((a) => a.roleId === def.id),
        blockers,
        chance,
        weak,
      };
    });
  const target = seasonTicketTarget(world, data);
  return {
    roles,
    respect: Math.round(p.status.respect),
    daysInGroup: p.joinedOn ? diffDays(p.joinedOn, world.date) : 0,
    seasonTicket: {
      open: cfg.seasonTicket.months.includes(Number(world.date.slice(5, 7))),
      owned: p.career.seasonTicketSeason === target,
      price: seasonTicketPrice(world, data),
      season: target,
    },
    hub: {
      available: group?.hq !== null && group !== null,
      visitedToday: p.career.hubVisits.lastOn === world.date,
      cost: cfg.hub.cost,
      raises: Object.keys(cfg.hub.practice),
    },
    joining:
      group && p.groupId === null
        ? {
            groupId: group.id,
            groupName: group.name,
            visits: p.career.hubVisits.career,
            visitsNeeded: cfg.level0.sympathizerMinHubVisits,
            known: p.roles.includes(ROLE.sympathizer),
          }
        : null,
    stands: Object.entries(cfg.standPositions).map(([position, s]) => ({
      position,
      respect: s.respect,
      relation: s.relation,
      heat: s.heat,
      raises: Object.keys(s.practice),
    })),
    standPositions: Object.keys(cfg.standPositions),
    standPosition: p.career.standPosition,
    verdicts: structuredClone(p.career.verdicts ?? []).reverse(),
  };
}

/* --------------------------------------------------------------- match plans */

export interface MatchPlanView {
  matchId: string;
  date: GameDate;
  kickoff: string;
  opponentId: string;
  opponentName: string;
  home: boolean;
  attend: boolean;
  /** True if set by planMatch, false if it is the default rule. */
  explicit: boolean;
  cost: number;
  slot: MatchSlot;
  /** What it costs him at work. */
  commitment: Commitment;
  opponentColors: [string, string];
  /** Null: too early for a forecast. */
  weather: WeatherView | null;
}

/** The followed club plays today and the match has no result yet: time waits for Play or Simulate. */
export function matchToPlay(world: World): boolean {
  const { followedClubId: club, date } = world;
  return allMatches(world).some(({ match: m }) => m.date === date && m.result === null && (m.home === club || m.away === club));
}

export function getMatchPlans(world: World, data: GameData, limit = 10): MatchPlanView[] {
  const p = getProtagonist(world);
  const out: MatchPlanView[] = [];
  for (const { match: m } of allMatches(world)) {
    if (m.result !== null || m.date < world.date) continue;
    if (m.home !== world.followedClubId && m.away !== world.followedClubId) continue;
    const opponentId = m.home === world.followedClubId ? m.away : m.home;
    const slot = matchSlot(data, m.date, m.kickoff);
    out.push({
      matchId: m.id,
      date: m.date,
      kickoff: m.kickoff,
      opponentId,
      opponentName: clubDef(data, opponentId).name,
      opponentColors: clubDef(data, opponentId).colors,
      home: isHomeMatch(world, m),
      attend: plansToAttend(world, p, m),
      explicit: p.career.matchPlan[m.id] !== undefined,
      cost: matchCost(world, data, p, m),
      slot,
      commitment: commitmentOf(world, data, p, m),
      weather: matchWeatherView(world, data, m),
    });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(0, limit);
}

/* ---------------------------------------------------------------------- work */

export interface WorkMatchView {
  matchId: string;
  date: GameDate;
  kickoff: string;
  opponentName: string;
  home: boolean;
  played: boolean;
  attend: boolean;
  /** Hours from the midnight of `date`. */
  span: MatchSpan;
  /** It falls on his work, whatever the answer to the leave. */
  clashes: boolean;
  commitment: Commitment;
  /** First day he can ask for the leave. */
  opensOn: GameDate;
}

/** The week of `date`: his hours, and the matches of his club with the journey. */
export interface WorkWeekView {
  occupation: string;
  standing: number;
  absences: number;
  /** Standing at which the boss calls him in, and under which he is out of a job; null when he cannot be fired. */
  limits: { warnAt: number; firedBelow: number } | null;
  /** Leaves he has had this season; null when his job does not need them. */
  leaves: number | null;
  days: { date: GameDate; work: Hours | null }[];
  matches: WorkMatchView[];
  /** Mondays of the first and last week with something to show. */
  first: GameDate;
  last: GameDate;
}

export function getWorkWeek(world: World, data: GameData, date: GameDate = world.date): WorkWeekView {
  const p = getProtagonist(world);
  const occupation = occupationOf(data, p);
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const club = world.followedClubId;
  const ours = [...allMatches(world)].map((l) => l.match).filter((m) => m.home === club || m.away === club);
  const mondays = [world.date, ...ours.map((m) => m.date)].map(mondayOf).sort();
  return {
    occupation: p.job.kind,
    standing: Math.round(p.job.standing),
    absences: p.job.absences,
    limits: occupation.firedBelow > 0 ? { warnAt: bossWarningAt(data), firedBelow: occupation.firedBelow } : null,
    leaves: occupation.clash?.kind === 'leave' ? (p.job.leave?.granted ?? 0) : null,
    days: [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const day = addDays(monday, i);
      return { date: day, work: workOn(world, data, p, day) };
    }),
    matches: ours
      .filter((m) => m.date >= monday && m.date <= sunday)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((m) => ({
        matchId: m.id,
        date: m.date,
        kickoff: m.kickoff,
        opponentName: clubDef(data, m.home === club ? m.away : m.home).name,
        home: isHomeMatch(world, m),
        played: m.result !== null,
        attend: plansToAttend(world, p, m),
        span: matchSpan(world, data, m),
        clashes: clashHours(world, data, p, m) > 0,
        commitment: commitmentOf(world, data, p, m),
        opensOn: leaveOpensOn(data, m),
      })),
    first: mondays[0] ?? monday,
    last: mondays.at(-1) ?? monday,
  };
}

/* --------------------------------------------------------------------- tasks */

export interface TaskApproachView {
  id: string;
  textKey: string;
  riskHint: RiskHint | null;
  cost: number;
  available: boolean;
  successHint: Chance;
}

export interface TaskView {
  id: string;
  taskId: string;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  assignedBy: PersonRef | null;
  assignedOn: GameDate;
  dueOn: GameDate;
  approachId: string | null;
  /** How much who gave it counts on him. */
  trust: TrustLevel | null;
  important: boolean;
  approaches: TaskApproachView[];
}

export interface TasksView {
  active: TaskView[];
  /** Newest first. */
  history: (TaskRecord & { by: string | null })[];
}

export function getTasksView(world: World, data: GameData): TasksView {
  const p = getProtagonist(world);
  const ctx = queryContext(world, data);
  const active = p.career.tasks.map((t): TaskView => {
    const def = taskDef(data, t.taskId);
    const msg = world.inbox.find((m) => m.id === t.messageId);
    const actors: Record<string, string> = t.assignedBy ? { supervisor: t.assignedBy } : {};
    const scope = { actors, params: {} };
    return {
      id: t.id,
      taskId: t.taskId,
      titleKey: msg?.titleKey ?? def?.titleKey ?? `task.${t.taskId}.title`,
      bodyKey: msg?.bodyKey ?? def?.bodyKey ?? `task.${t.taskId}.body`,
      params: { ...(msg?.params ?? {}) },
      assignedBy: personRef(world, t.assignedBy),
      assignedOn: t.assignedOn,
      dueOn: t.dueOn,
      approachId: t.approachId,
      trust: t.assignedBy ? trustLevel(data, trustOf(world, data, t.assignedBy)) : null,
      important: t.stakes === 'high',
      approaches: (def?.approaches ?? []).map((a) => ({
        id: a.id,
        textKey: def ? approachTextKey(def, a.id) : '',
        riskHint: a.riskHint ?? null,
        cost: a.cost,
        available:
          t.approachId === null && canPay(p, a.cost) && conditionsHold(ctx, a.requires, scope),
        successHint: chanceHint(data, checkChance(data, p, a.check)),
      })),
    };
  });
  return { active, history: p.career.taskHistory.map((h) => ({ ...h, by: personRef(world, h.assignedBy ?? null)?.name ?? null })).reverse() };
}

/* ------------------------------------------------------------ group, members */

export interface MemberRowView extends PersonRef {
  age: number;
  roles: string[];
  level: number;
  respect: number;
  /** Relation with the protagonist. */
  relation: number;
  isProtagonist: boolean;
}

export interface GroupView {
  id: string;
  name: string;
  founded: number;
  colors: [string, string];
  stats: GroupStats;
  hq: Headquarters | null;
  leader: PersonRef | null;
  /** Sorted by level desc, then respect desc. */
  members: MemberRowView[];
  /** The protagonist is a member (level >= 1). */
  isMember: boolean;
}

export interface MemberView extends MemberRowView {
  attributes: Record<AttributeKey, number>;
  morale: number;
  condition: number;
  attendance: Attendance;
  yearsInGroup: number;
  joinedOn: GameDate | null;
  residence: Residence;
}

function memberRow(world: World, data: GameData, id: string): MemberRowView {
  const m = getMember(world, id);
  return {
    id: m.id,
    name: fullName(m),
    gender: m.gender,
    age: m.age,
    roles: [...m.roles],
    level: memberLevel(data, m),
    respect: Math.round(m.status.respect),
    relation: Math.round(getRelation(world, world.protagonistId, id)),
    isProtagonist: id === world.protagonistId,
  };
}

export function getGroupView(world: World, data: GameData, groupId?: string): GroupView {
  const group = groupId ? world.groups[groupId] : affiliatedGroup(world);
  if (!group) throw Object.assign(new Error('No group'), { errorKey: groupId ? 'error.group.unknown' : 'error.group.none' });
  const members = group.memberIds
    .map((id) => memberRow(world, data, id))
    .sort((a, b) => b.level - a.level || b.respect - a.respect);
  return {
    id: group.id,
    name: group.name,
    founded: group.founded,
    colors: [group.colors[0], group.colors[1]],
    stats: { ...group.stats },
    hq: group.hq ? { ...group.hq } : null,
    leader: personRef(world, groupLeaderId(group)),
    members,
    isMember: getProtagonist(world).groupId === group.id,
  };
}

export function getMemberView(world: World, data: GameData, memberId: string): MemberView {
  const m = getMember(world, memberId);
  return {
    ...memberRow(world, data, memberId),
    attributes: { ...m.attributes },
    morale: Math.round(m.status.morale),
    condition: Math.round(m.status.condition),
    attendance: structuredClone(m.attendance),
    yearsInGroup: m.yearsInGroup,
    joinedOn: m.joinedOn,
    residence: { ...m.residence },
  };
}

