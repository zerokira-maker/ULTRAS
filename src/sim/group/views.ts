/**
 * View models of the M3 screens (group, members, member profile, org chart, curva).
 * Read-only over the World, no RNG.
 *
 *   getGroupDetail(world, data, groupId?)   identity, stats, board, factions, cash, permissions, offers
 *   getMembersTable(world, data, groupId?)  one row per member (sortable table)
 *   getMemberProfile(world, data, id)       attributes, hidden attributes ("?" ranges), relations, actions
 *   getOrgChart(world, data, groupId?)      roles by level with holders and vacancies
 *   getCurvaView(world, clubId?)      groups, hegemon, relations between groups
 */
import type { LedgerMonth } from '@/sim/economy/ledger';
import { diffDays, toDayNumber } from '@/core/date';
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { HonourKind } from '@/data/schemas/honourBalance';
import { HIDDEN_KEYS, type HiddenKey, type Ideology, type RelationLabel } from '@/data/schemas/people';
import { isEligible, hasVacancyFor } from '@/sim/career/appointments';
import { getMemberView, personRef, type MemberView, type PersonRef } from '@/sim/career/views';
import { memberLevel, officeLeftFor, roleCapacity, roleDef, roleHolders } from '@/sim/career/roles';
import { affiliatedGroup } from '@/sim/events/context';
import { financeBreakdown, groupSize, type FinanceBreakdown } from '@/sim/economy/groupFinance';
import { clubDef } from '@/sim/football/defs';
import { curvaGroups, getFanbase } from '@/sim/curva/queries';
import { pairIds, relationsOf } from '@/sim/members/relations';
import { hiddenAttributeView, type HiddenAttributeView } from '@/sim/members/knowledge';
import { getProtagonist, isInjured } from '@/sim/members/people';
import type { CurvaRelationType } from '@/sim/curva/types';
import { DISCIPLINE_ACTIONS, MOTION_FLAG, SUSPENDED_FLAG_PREFIX, type DisciplineAction } from './commands';
import { boardMemberIds, groupLeaderId, protagonistGroupId } from './queries';
import type { FormerMember } from '@/sim/members/types';
import { moodOf } from './demands';
import { honourOf } from './honour';
import type { SolidarityDeed } from './solidarity';
import type { CohesionTerms, FactionKind, FactionMood, Group, GroupStats, Headquarters } from './types';
import { month as monthOf } from '@/core/date';

function groupOf(world: World, groupId?: string): Group {
  const g = groupId ? world.groups[groupId] : affiliatedGroup(world);
  if (!g) throw Object.assign(new Error('No group'), { errorKey: groupId ? 'error.group.unknown' : 'error.group.none' });
  return g;
}

/* ------------------------------------------------------------------ permissions */

export interface PermissionsView {
  level: number;
  /** The protagonist is a member of this group (otherwise nothing can be done). */
  member: boolean;
  proposeAppointment: boolean;
  assignRole: boolean;
  setLine: boolean;
  discipline: Record<DisciplineAction, boolean>;
}

function permissions(world: World, data: GameData, group: Group): PermissionsView {
  const p = getProtagonist(world);
  const level = memberLevel(data, p);
  const member = p.groupId === group.id;
  const c = data.balance.group.commands;
  const ok = (min: number): boolean => member && level >= min;
  return {
    level,
    member,
    proposeAppointment: ok(c.proposeAppointment.minLevel),
    assignRole: ok(c.directAppointment.minLevel),
    setLine: ok(c.setLine.minLevel),
    discipline: {
      warn: ok(c.discipline.minLevel.warn),
      suspend: ok(c.discipline.minLevel.suspend),
      demote: ok(c.discipline.minLevel.demote),
      expel: ok(c.discipline.minLevel.expel),
    },
  };
}

/* ------------------------------------------------------------------ group detail */

export interface BoardEntryView extends PersonRef {
  roles: string[];
  respect: number;
}

export interface FactionView {
  id: string;
  kind: FactionKind;
  /** Only in his own group. */
  mood: FactionMood | null;
  leader: PersonRef | null;
  size: number;
  /** 0-100 share of the group's influence. */
  strength: number;
  meanAge: number;
  withProtagonist: boolean;
}

export interface RoleProposalView {
  id: string;
  roleId: string;
  proposedBy: PersonRef | null;
  expiresOn: GameDate;
  /** The office he would have to leave for it. */
  leaves: string | null;
}

export interface SplitOfferView {
  fromGroupId: string;
  newGroupName: string | null;
  asLeader: boolean;
  expiresOn: GameDate;
}

export interface VoteRecordView {
  roleId: string;
  date: GameDate;
  body: string;
  won: boolean;
}

/** Last deeds the page of the group lists. */
const HONOUR_SHOWN = 4;

export interface GroupDetailView {
  id: string;
  name: string;
  founded: number;
  colors: [string, string];
  hq: Headquarters | null;
  stats: GroupStats;
  /** How it behaves towards the others, and the last things it did, newest first (sim/group/honour.ts). */
  honour: { value: number; reasons: { kind: HonourKind; delta: number; date: GameDate; club: string | null }[] };
  /** The last people outside the curva it helped, null = nobody yet (sim/group/solidarity.ts). */
  solidarity: SolidarityDeed | null;
  cohesionTerms: CohesionTerms | null;
  ideology: Ideology & { position: number };
  push: { position: number; intensity: number; onCooldown: boolean };
  size: { detailed: number; base: number; total: number };
  /** The group the protagonist belongs to or frequents: its cash is in the top bar. */
  ours: boolean;
  isHegemon: boolean;
  dissolved: boolean;
  leader: PersonRef | null;
  board: BoardEntryView[];
  factions: FactionView[];
  factionTension: number;
  finance: {
    treasury: number;
    legalFund: number;
    monthly: FinanceBreakdown;
    /** Real cash movements, newest month first (this one and the previous). */
    ledger: LedgerMonth[];
  };
  permissions: PermissionsView;
  proposals: RoleProposalView[];
  splitOffer: SplitOfferView | null;
  /** Last votes on the protagonist's candidacies, newest last. */
  votes: VoteRecordView[];
  /** Days until the next motion can be proposed (0 = now). */
  motionCooldownDays: number;
}

export function getGroupDetail(world: World, data: GameData, groupId?: string): GroupDetailView {
  const group = groupOf(world, groupId);
  const p = getProtagonist(world);
  const fb = getFanbase(world, group.clubId);
  const cfg = data.balance.ideology.push;
  const pushWait =
    group.ideologyPush.lastOn !== null && diffDays(group.ideologyPush.lastOn, world.date) < cfg.cooldownDays;
  const own = p.groupId === group.id;
  const board = boardMemberIds(world, data, group).map((id) => {
    const m = world.members[id]!;
    return { ...personRef(world, id)!, roles: [...m.roles], respect: Math.round(m.status.respect) };
  });
  const offer = own || p.career.affiliatedGroupId === group.id ? p.career.splitOffer : null;
  const detailed = group.memberIds.length;
  return {
    id: group.id,
    name: group.name,
    founded: group.founded,
    colors: [group.colors[0], group.colors[1]],
    hq: group.hq ? { ...group.hq } : null,
    stats: { ...group.stats },
    honour: {
      value: Math.round(honourOf(data, group)),
      reasons: (group.honour?.reasons ?? [])
        .slice(-HONOUR_SHOWN)
        .reverse()
        .map(({ kind, delta, date, clubId }) => ({ kind, delta, date, club: clubId ? clubDef(data, clubId).name : null })),
    },
    solidarity: group.solidarity?.deeds.at(-1) ?? null,
    cohesionTerms: group.cohesionTerms ? { ...group.cohesionTerms } : null,
    ideology: { ...group.ideology, position: group.ideologyPosition },
    push: { ...group.ideologyPush, onCooldown: pushWait } as GroupDetailView['push'],
    size: { detailed, base: group.baseMembers, total: groupSize(group) },
    ours: protagonistGroupId(world) === group.id,
    isHegemon: fb?.hegemonGroupId === group.id,
    dissolved: group.dissolvedOn !== null,
    leader: personRef(world, groupLeaderId(group)),
    board,
    factions: group.factionIds
      .map((id) => world.factions[id])
      .filter((f) => f !== undefined)
      .map((f) => ({
        id: f.id,
        kind: f.kind,
        leader: personRef(world, f.leaderId),
        size: f.memberIds.length,
        strength: Math.round(f.strength * 100),
        meanAge: Math.round(f.meanAge),
        withProtagonist: f.memberIds.includes(p.id),
        mood: own ? moodOf(data, f) : null,
      })),
    factionTension: Math.round(group.factionTension),
    finance: {
      treasury: Math.round(group.treasury),
      legalFund: Math.round(group.legalFund),
      monthly: financeBreakdown(data, group, monthOf(world.date)),
      ledger: group.ledger.slice(-2).reverse(),
    },
    permissions: permissions(world, data, group),
    proposals: own || p.career.affiliatedGroupId === group.id
      ? p.career.proposals
          .filter((x) => x.groupId === group.id)
          .map((x) => ({
            id: x.id,
            roleId: x.roleId,
            proposedBy: personRef(world, x.proposedBy),
            expiresOn: x.expiresOn,
            leaves: officeLeftFor(data, p, x.roleId),
          }))
      : [],
    splitOffer: offer
      ? {
          fromGroupId: offer.fromGroupId,
          newGroupName: offer.toGroupId ? (world.groups[offer.toGroupId]?.name ?? null) : null,
          asLeader: offer.asLeader,
          expiresOn: offer.expiresOn,
        }
      : null,
    votes: p.career.votes.map((v) => ({
      roleId: v.roleId,
      date: v.date,
      body: v.body,
      won: v.winnerId === p.id,
    })),
    motionCooldownDays: Math.max(0, (world.flags[MOTION_FLAG] ?? 0) - toDayNumber(world.date)),
  };
}

/* ------------------------------------------------------------------ members table */

export interface MemberRowView2 extends PersonRef {
  age: number;
  roleId: string | null;
  level: number;
  respect: number;
  morale: number;
  attachment: number;
  availability: number;
  /** Relation with the protagonist, -100..100. */
  relation: number;
  factionKind: FactionKind | null;
  axis: Ideology['axis'];
  yearsInGroup: number;
  homeAttendance: number;
  injured: boolean;
  suspended: boolean;
  historic: boolean;
  isProtagonist: boolean;
}

export interface MembersTableView {
  groupId: string;
  groupName: string;
  rows: MemberRowView2[];
}

export function getMembersTable(world: World, data: GameData, groupId?: string): MembersTableView {
  const group = groupOf(world, groupId);
  const today = toDayNumber(world.date);
  const rows: MemberRowView2[] = [];
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (!m) continue;
    const ref = personRef(world, id)!;
    rows.push({
      ...ref,
      age: m.age,
      roleId: m.roles[0] ?? null,
      level: memberLevel(data, m),
      respect: Math.round(m.status.respect),
      morale: Math.round(m.status.morale),
      attachment: Math.round(m.status.attachment),
      availability: Math.round(m.status.availability),
      relation: Math.round(relationValue(world, id)),
      factionKind: m.factionId ? (world.factions[m.factionId]?.kind ?? null) : null,
      axis: m.ideology.axis,
      yearsInGroup: m.yearsInGroup,
      homeAttendance: m.attendance.career,
      injured: isInjured(m, world.date),
      suspended: (world.flags[SUSPENDED_FLAG_PREFIX + id] ?? 0) > today,
      historic: m.historic,
      isProtagonist: id === world.protagonistId,
    });
  }
  return { groupId: group.id, groupName: group.name, rows };
}

function relationValue(world: World, id: string): number {
  if (id === world.protagonistId) return 0;
  const e = world.relations[id < world.protagonistId ? `${id}|${world.protagonistId}` : `${world.protagonistId}|${id}`];
  return e?.value ?? 0;
}

/* ------------------------------------------------------------------ former members */

export interface FormerMemberView extends FormerMember {
  /** Name of the group they moved to, null when they left the curva. */
  toGroupName: string | null;
}

export interface FormerMembersView {
  /** The protagonist's current group: the only one that keeps cards. */
  own: boolean;
  /** Latest exit first. */
  rows: FormerMemberView[];
}

export function getFormerMembers(world: World, _data: GameData, groupId?: string): FormerMembersView {
  const group = groupOf(world, groupId);
  const rows = (world.formerMembers ?? [])
    .filter((f) => f.groupId === group.id && world.members[f.memberId]?.groupId !== group.id)
    .map((f) => ({
      ...structuredClone(f),
      toGroupName: f.toGroupId ? (world.groups[f.toGroupId]?.name ?? null) : null,
    }))
    .reverse();
  return { own: group.id === protagonistGroupId(world), rows };
}

/* ------------------------------------------------------------------ member profile */

export interface RelationEntryView {
  person: PersonRef;
  value: number;
  label: RelationLabel | null;
  isMentor: boolean;
}

export interface AppointableRoleView {
  roleId: string;
  /** Direct assignment (level 5) vs motion voted by the body. */
  direct: boolean;
}

export interface MemberProfileView extends MemberView {
  groupId: string | null;
  attachment: number;
  availability: number;
  historic: boolean;
  ideology: Ideology;
  faction: { id: string; kind: FactionKind } | null;
  hidden: Record<HiddenKey, HiddenAttributeView>;
  /** Strongest relations first (max `relationsShown`). */
  relations: RelationEntryView[];
  injuredUntil: GameDate | null;
  suspendedDays: number;
  /** Actions the protagonist can take on this member right now. */
  actions: {
    discipline: Record<DisciplineAction, boolean>;
    appointable: AppointableRoleView[];
    removable: string[];
  };
  permissions: PermissionsView | null;
}

const RELATIONS_SHOWN = 12;

export function getMemberProfile(world: World, data: GameData, memberId: string): MemberProfileView {
  const base = getMemberView(world, data, memberId);
  const m = world.members[memberId]!;
  const p = getProtagonist(world);
  const group = m.groupId ? world.groups[m.groupId] : undefined;
  const perms = group ? permissions(world, data, group) : null;
  const hidden = {} as Record<HiddenKey, HiddenAttributeView>;
  for (const k of HIDDEN_KEYS) hidden[k] = hiddenAttributeView(world, data, memberId, k);
  const relations = relationsOf(world, memberId)
    .map((r) => ({ r, person: personRef(world, r.otherId) }))
    .filter((x): x is { r: (typeof x)['r']; person: PersonRef } => x.person !== null)
    .sort((a, b) => Math.abs(b.r.value) - Math.abs(a.r.value))
    .slice(0, RELATIONS_SHOWN)
    .map(({ r, person }) => ({ person, value: Math.round(r.value), label: r.label, isMentor: r.isMentor ?? false }));
  const targetable = !!group && !!perms?.member && memberId !== p.id && memberLevel(data, m) < perms.level;
  const discipline = {} as Record<DisciplineAction, boolean>;
  for (const a of DISCIPLINE_ACTIONS) discipline[a] = targetable && (perms?.discipline[a] ?? false);
  const appointable: AppointableRoleView[] = [];
  const removable: string[] = [];
  if (group && perms?.member && memberId !== p.id) {
    const cmd = data.balance.group.commands;
    const maxProposal = Math.min(cmd.proposeAppointment.maxTargetLevel, perms.level - 1);
    const maxDirect = Math.min(cmd.directAppointment.maxTargetLevel, perms.level - 1);
    for (const def of data.content.roles.roles) {
      if (def.base || def.auto || def.scope !== 'group' || def.level < 1) continue;
      if (perms.assignRole && def.level <= maxDirect && m.roles.includes(def.id)) removable.push(def.id);
      if (m.roles.includes(def.id) || !isEligible(world, data, memberId, def.id)) continue;
      if (!hasVacancyFor(world, data, group, def.id)) continue;
      if (perms.assignRole && def.level <= maxDirect) appointable.push({ roleId: def.id, direct: true });
      else if (perms.proposeAppointment && def.level <= maxProposal)
        appointable.push({ roleId: def.id, direct: false });
    }
  }
  return {
    ...base,
    groupId: m.groupId,
    attachment: Math.round(m.status.attachment),
    availability: Math.round(m.status.availability),
    historic: m.historic,
    ideology: { ...m.ideology },
    faction: m.factionId && world.factions[m.factionId] ? { id: m.factionId, kind: world.factions[m.factionId]!.kind } : null,
    hidden,
    relations,
    injuredUntil: isInjured(m, world.date) ? m.status.injuryUntil : null,
    suspendedDays: Math.max(0, (world.flags[SUSPENDED_FLAG_PREFIX + memberId] ?? 0) - toDayNumber(world.date)),
    actions: { discipline, appointable, removable },
    permissions: perms,
  };
}

/* ------------------------------------------------------------------ org chart */

export interface OrgRoleView {
  roleId: string;
  level: number;
  holders: PersonRef[];
  /** null = unlimited. */
  capacity: number | null;
  vacant: number;
  curvaScope: boolean;
}

export interface OrgChartView {
  groupId: string;
  groupName: string;
  /** Highest level first, then role order. */
  roles: OrgRoleView[];
}

export function getOrgChart(world: World, data: GameData, groupId?: string): OrgChartView {
  const group = groupOf(world, groupId);
  const roles: OrgRoleView[] = [];
  for (const def of data.content.roles.roles) {
    if (def.base || def.auto || def.level < 1) continue;
    const curvaScope = def.scope === 'curva';
    const ids: string[] = curvaScope
      ? (getFanbase(world, group.clubId)?.groupIds ?? []).flatMap((gid) => {
          const g = world.groups[gid];
          return g ? roleHolders(g, def.id) : [];
        })
      : roleHolders(group, def.id);
    const capacity = curvaScope ? (def.capacity?.base ?? 1) : roleCapacity(def, group);
    roles.push({
      roleId: def.id,
      level: def.level,
      holders: ids.map((id) => personRef(world, id)).filter((x): x is PersonRef => x !== null),
      capacity,
      vacant: capacity === null ? 0 : Math.max(0, capacity - ids.length),
      curvaScope,
    });
  }
  roles.sort((a, b) => b.level - a.level || roleDef(data, a.roleId).order - roleDef(data, b.roleId).order);
  return { groupId: group.id, groupName: group.name, roles };
}

/* ------------------------------------------------------------------ curva */

export interface CurvaGroupRowView {
  id: string;
  name: string;
  detailed: boolean;
  size: number;
  respect: number;
  ideology: Ideology;
  hegemon: boolean;
  own: boolean;
  leader: PersonRef | null;
}

export interface CurvaRelationView {
  a: string;
  b: string;
  value: number;
  type: CurvaRelationType;
}

export interface CurvaView {
  clubId: string;
  groups: CurvaGroupRowView[];
  relations: CurvaRelationView[];
  aggregate: { numbers: number; respect: number; ideology: Ideology };
}

export function getCurvaView(world: World, clubId?: string): CurvaView {
  const id = clubId ?? world.followedClubId;
  const fb = getFanbase(world, id);
  if (!fb) throw Object.assign(new Error('No curva'), { errorKey: 'error.group.unknown' });
  const own = affiliatedGroup(world)?.id ?? null;
  const groups = curvaGroups(world, id).map((g) => ({
    id: g.id,
    name: g.name,
    detailed: g.detailed,
    size: g.size,
    respect: Math.round(g.respect),
    ideology: { ...g.ideology },
    hegemon: fb.hegemonGroupId === g.id,
    own: g.id === own,
    leader: g.detailed ? personRef(world, groupLeaderId(world.groups[g.id]!)) : null,
  }));
  const present = new Set(groups.map((g) => g.id));
  const relations: CurvaRelationView[] = [];
  for (const [key, r] of Object.entries(fb.groupRelations)) {
    const [a, b] = pairIds(key);
    if (present.has(a) && present.has(b)) relations.push({ a, b, value: Math.round(r.value), type: r.type });
  }
  relations.sort((x, y) => x.value - y.value);
  return {
    clubId: id,
    groups,
    relations,
    aggregate: {
      numbers: fb.aggregate.numbers,
      respect: fb.aggregate.respect,
      ideology: { ...fb.aggregate.ideology },
    },
  };
}
