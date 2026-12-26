/**
 * The place of a group (sez. 12): what it gives, what it costs, whether a sensible leader would take
 * another one, and why somebody cannot decide (error.hq.<key>). Formulas: header of
 * src/data/schemas/hqBalance.ts, the same for every group of the curva. Pure reads, no RNG:
 * hqMoves.ts acts on them, hqViews.ts shows them.
 */
import { diffDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { HQ_LEVELS, type HqLevel } from '@/data/schemas/hqBalance';
import { financeBreakdown } from '@/sim/economy/groupFinance';
import { clamp, round1 } from '@/sim/football/math';
import { getRelation } from '@/sim/members/relations';
import { groupLeaderId, groupRunBy, protagonistLeads } from './queries';
import { newHq, type Group } from './types';

/** A place, or none. */
export type Place = HqLevel | null;

export const HQ_ERRORS = ['notMember', 'role', 'same', 'noMoney', 'refused'] as const;
export type HqError = (typeof HQ_ERRORS)[number];
export const hqErrorKey = (e: HqError): string => `error.hq.${e}`;

const AVERAGE_ATTRIBUTE = 10;
const MONTHS = 12;

/** 0 = none, then from the smallest up. */
export const placeRank = (place: Place): number => (place ? HQ_LEVELS.indexOf(place) + 1 : 0);
export const placeOf = (group: Pick<Group, 'hq'>): Place => group.hq?.level ?? null;
export const placeKey = (place: Place): HqLevel | 'none' => place ?? 'none';

/* ------------------------------------------------------- what it gives */

/** Units of material that fit in it. */
export const capacityOf = (data: GameData, place: Place): number => (place ? data.balance.hq.capacity[place] : 0);

/** Days to prepare a choreography, with the workshop the group has. */
export function workshopDays(data: GameData, group: Pick<Group, 'hq'> | null, days: number): number {
  const factor = data.balance.hq.workshop[placeKey(group && placeOf(group))];
  // Rounded first: 10 x 0.7 must not become 8 for a decimal of the machine.
  return Math.ceil(Math.round(days * factor * 1000) / 1000);
}

/* ------------------------------------------------------- what it costs */

export const rentOf = (data: GameData, place: Place): number => data.balance.economy.group.rent[placeKey(place)];

/** Euro to move there: the months in advance and the rent still owed for the place it has. */
export const moveCost = (data: GameData, group: Pick<Group, 'hq'>, place: Place): number =>
  round1((group.hq?.owed ?? 0) + data.balance.hq.advanceMonths * rentOf(data, place));

/** What the group can owe before it is thrown out. */
export const owedLimit = (data: GameData, place: Place): number => data.balance.hq.evictionMonths * rentOf(data, place);

/** Mean monthly balance of the fixed lines, with the people of today and that place. */
export function steadyBalance(data: GameData, group: Group, place: Place): number {
  const there = { ...group, hq: place && newHq(place) };
  let year = 0;
  for (let month = 1; month <= MONTHS; month++) year += financeBreakdown(data, there, month).net;
  return year / MONTHS;
}

/* --------------------------------------------- what a sensible leader does */

const rested = (world: World, data: GameData, group: Group): boolean =>
  !group.hqChangedOn || diffDays(group.hqChangedOn, world.date) >= data.balance.hq.npc.restDays;

/** The place it has is more than it can keep. */
export function tooMuch(data: GameData, group: Group): boolean {
  const place = placeOf(group);
  if (!place || steadyBalance(data, group, place) >= 0) return false;
  return (group.hq?.owed ?? 0) > 0 || group.treasury < data.balance.hq.npc.worryMonths * rentOf(data, place);
}

/** The next place up, when the group can take it without risking it. */
export function biggerPlace(world: World, data: GameData, group: Group): HqLevel | null {
  const next = HQ_LEVELS[placeRank(placeOf(group))];
  if (!next || !rested(world, data, group)) return null;
  const { spare, keepMonths } = data.balance.hq.npc;
  const rent = rentOf(data, next);
  if (steadyBalance(data, group, next) < spare * rent) return null;
  const needed = moveCost(data, group, next) + keepMonths * rent;
  return group.treasury >= needed ? next : null;
}

/** Where to go when today's place is too much: the best one it can pay and keep, else none. Undefined: it stays. */
export function cheaperPlace(data: GameData, group: Group): Place | undefined {
  if (!tooMuch(data, group)) return undefined;
  const open: Place[] = [...HQ_LEVELS.slice(0, placeRank(placeOf(group)) - 1).reverse(), null];
  return open.find((p) => moveCost(data, group, p) <= group.treasury && (!p || steadyBalance(data, group, p) >= 0));
}

/* ------------------------------------------------------------------ who */

/** The protagonist's group and whether he decides alone or asks the leader; else why it is not up to him. */
export function hqAuthority(world: World, data: GameData): { group: Group; alone: boolean } | HqError {
  const group = groupRunBy(world, data, [ROLE.hqManager]);
  if (typeof group === 'string') return group;
  const alone = protagonistLeads(world, data, group.id);
  // Nobody to ask: he waits for a leader.
  return alone || groupLeaderId(group) ? { group, alone } : 'role';
}

export function hqBlock(world: World, data: GameData, group: Group, place: Place, alone: boolean): HqError | null {
  if (placeOf(group) === place) return 'same';
  if (group.treasury < moveCost(data, group, place)) return 'noMoney';
  if (alone || !group.hqRefusedOn) return null;
  return diffDays(group.hqRefusedOn, world.date) < data.balance.hq.proposal.restDays ? 'refused' : null;
}

/** How sensible the move looks to the leader, -1..1. */
function sense(data: GameData, group: Group, place: Place): number {
  if (placeRank(place) < placeRank(placeOf(group))) return tooMuch(data, group) ? 1 : -1;
  const rent = rentOf(data, place);
  if (rent <= 0) return 1;
  const left = (group.treasury - moveCost(data, group, place)) / (data.balance.hq.npc.keepMonths * rent) - 1;
  return clamp(Math.min(steadyBalance(data, group, place) / rent, left), -1, 1);
}

/** Chance that the leader agrees with a proposal of the protagonist. */
export function proposalOdds(world: World, data: GameData, group: Group, place: Place): number {
  const cfg = data.balance.hq.proposal;
  const leaderId = groupLeaderId(group);
  const a = world.members[world.protagonistId]?.attributes;
  const skill = a ? (a.organization + a.negotiation) / 2 : AVERAGE_ATTRIBUTE;
  const s =
    cfg.sense * sense(data, group, place) +
    cfg.relation * (leaderId ? getRelation(world, leaderId, world.protagonistId) / 100 : 0) +
    cfg.skill * ((skill - AVERAGE_ATTRIBUTE) / AVERAGE_ATTRIBUTE);
  return 1 / (1 + Math.exp(-cfg.slope * s));
}
