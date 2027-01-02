/**
 * The members of a group kept out of the stadiums by a DASPO, and how the group treats them (M11). Reads only: who acts is
 * bannedMoves.ts. Rules and numbers: src/data/schemas/bannedBalance.ts. State: Group.banned, absent = nothing done, nobody forgotten.
 *
 *   bannedOf(world, group)                     its members with a DASPO today, the protagonist included
 *   lastGesture(group, m)                      the last thing done for him, or for everybody, since he has the DASPO
 *   treatmentOf(world, data, group, m)         supported, waiting or forgotten; null = no DASPO
 *   neverHelped(world, data, group, m)         forgotten, and nobody has ever been in touch: what the events mean by it
 *   bannedRole(world, data)                    what the protagonist can do for them: decide, propose, or go by himself
 *   gestureBlock(world, data, role, kind, id)  why not today (error.banned.<key>), null = he can
 *   bannedParams(world, group)                 {bannedCount} of the texts: the others, never the protagonist
 */
import { diffDays, type GameDate } from '@/core/date';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { BANNED_GESTURES, type BannedGesture, type BannedTreatment } from '@/data/schemas/bannedBalance';
import { ownerOf } from '@/sim/career/powers';
import { activeGroup, groupLeaderId, groupMembers, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { canPay, getProtagonist, hasActiveDaspo } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';

type ID = string;
type GestureDates = Partial<Record<BannedGesture, GameDate>>;

/** Group.banned. Change it only through bannedMoves.ts. */
export interface BannedState {
  /** Nobody is forgotten for what happened before: the first DASPO, or the day an older save came to know this. */
  since: GameDate;
  /** Last gesture of each kind for all of them, and for each. */
  all: GestureDates;
  people: Record<ID, GestureDates>;
  /** Decided, for the next home match. club false: its weight with the club has been counted already. */
  banner?: { decidedOn: GameDate; club: boolean } | null;
  /** Days of the last gestures, oldest first: each is worth less to the group than the one before. */
  recent: GameDate[];
  /** Last time having forgotten somebody cost honour. */
  forgottenOn?: GameDate;
  /** Last no to a proposal of the protagonist, and his last visit on his own. */
  refusedOn?: GameDate;
  ownVisitOn?: GameDate;
}

export const BANNED_ERRORS = ['notMember', 'role', 'nobody', 'planned', 'resting', 'noMoney', 'refused', 'ownResting', 'noOwnMoney'] as const;
export type BannedError = (typeof BANNED_ERRORS)[number];
export const bannedErrorKey = (e: BannedError): string => `error.banned.${e}`;

export const bannedOf = (world: World, group: Group): Member[] => groupMembers(world, group).filter((m) => hasActiveDaspo(m, world.date));

/** All of them but the protagonist. */
export const otherBanned = (world: World, group: Group): Member[] => bannedOf(world, group).filter((m) => m.id !== world.protagonistId);

export interface GestureDone {
  kind: BannedGesture;
  on: GameDate;
}

/** Of this kind only, when one is given. */
export function lastGesture(group: Pick<Group, 'banned'>, m: Member, only?: BannedGesture): GestureDone | null {
  const from = m.status.daspo?.from;
  const state = group.banned;
  if (!from || !state) return null;
  let last: GestureDone | null = null;
  for (const dates of [state.people[m.id], state.all])
    for (const kind of only ? [only] : BANNED_GESTURES) {
      const on = dates?.[kind];
      if (on && on >= from && (!last || on > last.on)) last = { kind, on };
    }
  return last;
}

const latest = (...dates: (GameDate | null | undefined)[]): GameDate => dates.reduce<GameDate>((a, b) => (b && b > a ? b : a), '');

/** Days without a sign: from the last gesture, or since he has been out and one of them. */
export function daysAlone(world: World, group: Group, m: Member): number {
  const from = latest(m.status.daspo?.from, m.joinedOn, group.banned?.since ?? world.date, lastGesture(group, m)?.on);
  return Math.max(0, diffDays(from, world.date));
}

export function treatmentOf(world: World, data: GameData, group: Group, m: Member): BannedTreatment | null {
  if (!hasActiveDaspo(m, world.date)) return null;
  const { supportedDays, forgottenDays } = data.balance.banned;
  const last = lastGesture(group, m);
  if (last && diffDays(last.on, world.date) <= supportedDays) return 'supported';
  return daysAlone(world, group, m) >= forgottenDays && m.id !== groupLeaderId(group) ? 'forgotten' : 'waiting';
}

export const neverHelped = (world: World, data: GameData, group: Group, m: Member): boolean =>
  treatmentOf(world, data, group, m) === 'forgotten' && lastGesture(group, m) === null;

/** In the group he is in today, whatever it is. */
export function isForgotten(world: World, data: GameData, m: Member): boolean {
  const group = activeGroup(world, m.groupId);
  return group !== null && treatmentOf(world, data, group, m) === 'forgotten';
}

export function bannedParams(world: World, group: Group): TextParams {
  const count = otherBanned(world, group).length;
  return count > 0 ? { bannedCount: count } : {};
}

/* ------------------------------------------------------------------ who */

/** direct: as he says, with the money of the group. ask: he can propose. own: nobody asks him, he can go and see them. */
export type BannedMode = 'direct' | 'ask' | 'own';
export interface BannedRole {
  group: Group;
  mode: BannedMode;
}

export function bannedRole(world: World, data: GameData): BannedRole | 'notMember' {
  const p = getProtagonist(world);
  const group = activeGroup(world, protagonistGroupId(world));
  if (!group) return 'notMember';
  const power = data.balance.powers.areas.banned;
  if (p.groupId !== group.id) return { group, mode: 'own' };
  if (protagonistLeads(world, data, group.id) || p.roles.some((r) => power.direct.includes(r))) return { group, mode: 'direct' };
  return { group, mode: p.roles.some((r) => power.ask.includes(r)) && ownerOf(world, power) ? 'ask' : 'own' };
}

/** Nobody does it for him. */
export function protagonistDecides(world: World, data: GameData, group: Group): boolean {
  const role = bannedRole(world, data);
  return typeof role !== 'string' && role.mode === 'direct' && role.group.id === group.id;
}

/** Nobody needs a yes to go and see a friend: unless he decides for the group, a visit is his own. */
export const visitIsOwn = (mode: BannedMode): boolean => mode !== 'direct';

/* ----------------------------------------------------------------- when */

/** `people`: how many a collection is for, null = for one. */
export function gestureCost(data: GameData, kind: BannedGesture, people: number | null): number {
  const { gestures, collectionForAll } = data.balance.banned;
  return kind === 'collection' && people !== null ? Math.min(collectionForAll.max, collectionForAll.perHead * people) : gestures[kind].cost;
}

const restingSince = (world: World, on: GameDate | undefined, days: number): boolean => on !== undefined && diffDays(on, world.date) < days;

/** For nobody in particular (`m` null) or for him: too soon after the last one of the same kind. */
export function gestureRests(world: World, data: GameData, group: Group, kind: BannedGesture, m: Member | null): boolean {
  const on = m ? lastGesture(group, m, kind)?.on : group.banned?.all[kind];
  return restingSince(world, on, data.balance.banned.gestures[kind].restDays);
}

/** `memberId` null: for all of them (banner, collection). */
export function gestureBlock(world: World, data: GameData, { group, mode }: BannedRole, kind: BannedGesture, memberId: ID | null): BannedError | null {
  const cfg = data.balance.banned;
  const people = otherBanned(world, group);
  const m = memberId === null ? null : people.find((x) => x.id === memberId);
  if (people.length === 0 || m === undefined) return 'nobody';
  const own = kind === 'visit' && visitIsOwn(mode);
  if (mode === 'own' && !own) return 'role';
  if (kind === 'banner' && group.banned?.banner) return 'planned';
  if (gestureRests(world, data, group, kind, m)) return 'resting';
  if (own) {
    if (restingSince(world, group.banned?.ownVisitOn, cfg.own.restDays)) return 'ownResting';
    return canPay(getProtagonist(world), cfg.own.cost) ? null : 'noOwnMoney';
  }
  if (mode === 'ask' && restingSince(world, group.banned?.refusedOn, cfg.proposal.restDays)) return 'refused';
  // Somebody goes to see him also with an empty cash box; an empty envelope is worse than none.
  return kind === 'collection' && group.treasury < gestureCost(data, kind, m ? null : bannedOf(world, group).length) ? 'noMoney' : null;
}
