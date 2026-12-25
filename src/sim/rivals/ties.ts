/**
 * Ties of the followed fanbase: what can be done, how the board leans, what the others would
 * answer. Pure reads, no RNG: diplomacy.ts acts on them, views.ts shows them. Formulas in
 * src/data/schemas/rivalsBalance.ts (`twinning`); orientation enters only as distance x intensity.
 *
 *   tieProposer(world, data, group)     who speaks for a group: head of external relations, else leader
 *   tieAuthority(world, data)           can the protagonist propose, and does he decide alone
 *   tieBlock(...)                       why a motion is not possible now (error.rivals.<key>), null = it is
 *   tieConflict(world, data, clubId)    friends of one side who are enemies of the other
 *   boardLeaning(world, data, p)        utility of each voter without noise, >= 0 is a yes
 *   answerTerms / answerOdds            sum of the terms = s, P(they accept)
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { memberLevel } from '@/sim/career/roles';
import { votersFor } from '@/sim/career/votes';
import { curvaGroups } from '@/sim/curva/queries';
import { hasClub } from '@/sim/football/defs';
import { findRoleHolder, groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { axisPosition, ideologyDistance, MAX_DISTANCE } from '@/sim/ideology/math';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { getRivalry, twinnedClubs } from './relations';
import { TIE_FACTORS, type RivalryType, type TieAction, type TieFactorKey } from './types';

/** Neutral value of an attribute and of a 0-100 stat in the answer. */
const AVERAGE_ATTRIBUTE = 10;
const AVERAGE_REPUTATION = 50;
/** Level of the leader (group leader, spokesperson, capo ultras). */
const LEADER_LEVEL = 5;

export interface TieProposal {
  action: TieAction;
  clubId: string;
  groupId: string;
  proposerId: string;
}

export const TIE_ERRORS = [
  'notMember',
  'role',
  'unknownFanbase',
  'hostile',
  'notFriendly',
  'alreadyTwinned',
  'nothingToBreak',
  'tooMany',
  'motionPending',
  'cooldown',
  'rest',
] as const;
export type TieError = (typeof TIE_ERRORS)[number];
export const tieErrorKey = (key: TieError): string => `error.rivals.${key}`;

export const isFriend = (type: RivalryType): type is 'twinned' | 'friendly' => type === 'twinned' || type === 'friendly';
export const isEnemy = (type: RivalryType): type is 'rival' | 'hatred' => type === 'rival' || type === 'hatred';

/* ------------------------------------------------------------------ who */

/** A group that still exists. */
export function activeGroup(world: World, groupId: string | null | undefined): Group | null {
  const group = groupId ? world.groups[groupId] : undefined;
  return group && !group.dissolvedOn ? group : null;
}

/** The group that deals with our ties: the protagonist's, or the hegemon of the curva when he is in none. */
export function actingGroup(world: World): Group | null {
  return (
    activeGroup(world, getProtagonist(world).groupId) ??
    activeGroup(world, world.fanbases[world.followedClubId]?.hegemonGroupId)
  );
}

export function tieProposer(group: Group): string | null {
  return findRoleHolder(group, [ROLE.externalRelationsHead]) ?? groupLeaderId(group);
}

/** Is the protagonist the leader, who decides for this group? */
export function protagonistLeads(world: World, data: GameData, groupId: string): boolean {
  const p = getProtagonist(world);
  return p.groupId === groupId && memberLevel(data, p) >= LEADER_LEVEL;
}

/** Can the protagonist propose: his group and whether he decides alone, or the reason why not. */
export function tieAuthority(world: World, data: GameData): { group: Group; alone: boolean } | TieError {
  const p = getProtagonist(world);
  const group = activeGroup(world, p.groupId);
  if (!group) return 'notMember';
  if (protagonistLeads(world, data, group.id)) return { group, alone: true };
  return p.roles.includes(ROLE.externalRelationsHead) ? { group, alone: false } : 'role';
}

/* ----------------------------------------------------------------- when */

/** Whatever the proposer: fanbase, type of the relation, motions in progress and pauses. */
export function tieBlock(world: World, data: GameData, action: TieAction, clubId: string): TieError | null {
  const us = world.followedClubId;
  if (clubId === us || !hasClub(data, clubId) || !world.clubs[clubId]) return 'unknownFanbase';
  const { type } = getRivalry(world, data, us, clubId);
  if (isEnemy(type)) return 'hostile';
  if (action === 'break') {
    if (type === 'neutral') return 'nothingToBreak';
  } else {
    if (type === 'neutral') return 'notFriendly';
    if (type === 'twinned') return 'alreadyTwinned';
    if (twinnedClubs(world, us).length >= data.balance.rivals.twinning.maxOwn) return 'tooMany';
  }
  const d = world.diplomacy;
  if (d?.motion) return 'motionPending';
  if (d?.nextMotionOn && world.date < d.nextMotionOn) return 'cooldown';
  const rest = d?.restUntil[clubId];
  return rest !== undefined && world.date < rest ? 'rest' : null;
}

/* -------------------------------------------------------------- formulas */

export interface TieConflict {
  /** 0..1 */
  value: number;
  /** The fanbases in between, by id. */
  clubs: string[];
}

export function tieConflict(world: World, data: GameData, clubId: string): TieConflict {
  const us = world.followedClubId;
  const clubs: string[] = [];
  let sum = 0;
  for (const id of Object.keys(world.clubs).sort()) {
    if (id === us || id === clubId) continue;
    const ours = getRivalry(world, data, us, id).type;
    const theirs = getRivalry(world, data, clubId, id).type;
    const enemy = isFriend(ours) ? theirs : isFriend(theirs) ? ours : null;
    if (!enemy || !isEnemy(enemy)) continue;
    sum += data.balance.rivals.twinning.conflictWeights[enemy];
    clubs.push(id);
  }
  return { value: Math.min(1, sum), clubs };
}

/** distance/4 * sqrt(Ix * Ithem)/100 between a person or a group of ours and their fanbase. */
export function tieFriction(world: World, x: { position: number; intensity: number }, clubId: string): number {
  const them = world.fanbases[clubId]?.aggregate;
  if (!them) return 0;
  const distance = ideologyDistance(x.position, them.ideologyPosition) / MAX_DISTANCE;
  return distance * (Math.sqrt(x.intensity * them.ideology.intensity) / 100);
}

export function memberFriction(world: World, memberId: string, clubId: string): number {
  const ideology = world.members[memberId]?.ideology;
  if (!ideology) return 0;
  return tieFriction(world, { position: axisPosition(ideology.axis), intensity: ideology.intensity }, clubId);
}

/** One head, one vote: the weights of the other votes do not count here. */
export interface LeaningVoter {
  id: string;
  /** >= 0: for the motion. */
  utility: number;
}

/** The board on a motion, without noise. The proposer, when he sits in it, is always for. */
export function boardLeaning(world: World, data: GameData, p: TieProposal): LeaningVoter[] {
  const cfg = data.balance.rivals.twinning.vote;
  const sign = p.action === 'twin' ? 1 : -1;
  const bond = cfg.bond * (getRivalry(world, data, world.followedClubId, p.clubId).value / 100);
  const conflict = cfg.conflict * tieConflict(world, data, p.clubId).value;
  return votersFor(world, data, p.groupId, ROLE.externalRelationsHead, 'board').map(({ id }) => {
    if (id === p.proposerId) return { id, utility: Infinity };
    const forTheTie = bond - cfg.ideology * memberFriction(world, id, p.clubId) - conflict;
    const trust = cfg.relation * (getRelation(world, id, p.proposerId) / 100);
    return { id, utility: cfg[p.action] + sign * forTheTie + trust };
  });
}

/** Share of the voters who lean for the motion, leaving out one of them. 1 without voters. */
export function shareFor(voters: LeaningVoter[], leaveOut: string | null): number {
  const list = voters.filter((v) => v.id !== leaveOut);
  return list.length === 0 ? 1 : list.filter((v) => v.utility >= 0).length / list.length;
}

/** What makes them accept (> 0) or refuse (< 0) a twinning. `bond` includes the starting reluctance. */
export function answerTerms(world: World, data: GameData, p: TieProposal): Record<TieFactorKey, number> {
  const cfg = data.balance.rivals.twinning.answer;
  const us = world.followedClubId;
  const group = world.groups[p.groupId];
  const attributes = world.members[p.proposerId]?.attributes;
  const top = Math.max(0, ...curvaGroups(world, us).map((g) => g.respect));
  const skill = attributes ? (attributes.negotiation + attributes.contacts) / 2 : AVERAGE_ATTRIBUTE;
  return {
    bond: cfg.base + cfg.bond * (getRivalry(world, data, us, p.clubId).value / 100),
    ideology: group
      ? -cfg.ideology * tieFriction(world, { position: group.ideologyPosition, intensity: group.ideology.intensity }, p.clubId)
      : 0,
    conflict: -cfg.conflict * tieConflict(world, data, p.clubId).value,
    reputation: group ? cfg.reputation * ((group.stats.reputation - AVERAGE_REPUTATION) / 100) : 0,
    standing: group && top > 0 ? cfg.standing * (group.stats.respect / top - 1) : 0,
    negotiation: cfg.negotiation * ((skill - AVERAGE_ATTRIBUTE) / AVERAGE_ATTRIBUTE),
    twins: -cfg.perTwin * twinnedClubs(world, p.clubId).length,
  };
}

export function answerOdds(world: World, data: GameData, p: TieProposal): number {
  const s = Object.values(answerTerms(world, data, p)).reduce((sum, term) => sum + term, 0);
  return 1 / (1 + Math.exp(-data.balance.rivals.twinning.answer.slope * s));
}

/** Terms worth telling, the heaviest first. */
export function answerFactors(data: GameData, terms: Record<TieFactorKey, number>): TieFactorKey[] {
  const from = data.balance.rivals.twinning.factorFrom;
  return TIE_FACTORS.filter((k) => Math.abs(terms[k]) >= from).sort((a, b) => Math.abs(terms[b]) - Math.abs(terms[a]));
}

/** The term that weighed most against us; the bond when nothing did. */
export function refusalReason(data: GameData, terms: Record<TieFactorKey, number>): TieFactorKey {
  return answerFactors(data, terms).find((k) => terms[k] < 0) ?? 'bond';
}

/** Enemies of a fanbase we side with, and how hard each takes it (scale of events.sided), worst first. */
export function sidedFanbases(world: World, data: GameData, clubId: string): { id: string; scale: number }[] {
  const cfg = data.balance.rivals.twinning.sided;
  const us = world.followedClubId;
  return Object.keys(world.clubs)
    .sort()
    .flatMap((id) => {
      if (id === us || id === clubId) return [];
      const { type } = getRivalry(world, data, clubId, id);
      if (!isEnemy(type)) return [];
      return [{ id, scale: cfg[type] * (isFriend(getRivalry(world, data, us, id).type) ? cfg.ourFriend : 1) }];
    })
    .sort((a, b) => b.scale - a.scale);
}
