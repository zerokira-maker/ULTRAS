/**
 * What our group got from the club (balance club.json `agreements`). The effects are read here at the
 * point of use, never copied anywhere: when an agreement ends, everything goes back by itself.
 *
 *   homeTicket / awayTicket / prepDays / materialCost / gateFactor / clubAuthorizes   the effects
 *   relationLoss       how much harder a sanction or a protest hits who has agreements
 *   grantAgreement / withdrawAgreement / breachAgreements / endAgreements             the life of one
 */
import { addDays, diffDays, formatDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ClubBalance, RequestKind } from '@/data/schemas/clubBalance';
import { lot } from '@/sim/football/math';
import { workshopDays } from '@/sim/group/hq';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import { tellGroup } from './news';
import { clubAffairs, nameOf, tellStory } from './state';
import type { Agreement } from './types';

export const requestName = (kind: RequestKind): string => `$t(society.request.${kind}.name)`;

export function agreementsOf(world: World, groupId: string | null | undefined): Agreement[] {
  return (world.clubAffairs?.agreements ?? []).filter((a) => a.groupId === groupId && a.until >= world.date);
}

export const hasAgreement = (world: World, groupId: string | null | undefined, kind: RequestKind): boolean =>
  agreementsOf(world, groupId).some((a) => a.kind === kind);

/** Of the group the protagonist belongs to or frequents. */
const ours = (world: World, kind: RequestKind): boolean =>
  !!world.clubAffairs?.agreements.length && hasAgreement(world, protagonistGroupId(world), kind);

/* ------------------------------------------------------------- effects */

export const homeTicket = (world: World, data: GameData, price: number): number =>
  ours(world, 'tickets') ? Math.round(price * data.balance.club.agreements.tickets.home) : price;

export const awayTicket = (world: World, data: GameData, price: number): number =>
  ours(world, 'tickets') ? Math.round(price * data.balance.club.agreements.tickets.away) : price;

/** Days our group needs to prepare a choreography, with its workshop. */
export const prepDays = (world: World, data: GameData, days: number): number =>
  workshopDays(
    data,
    activeGroup(world, protagonistGroupId(world)),
    ours(world, 'storage') ? days * data.balance.club.agreements.storage.prepDays : days,
  );

export const materialCost = (world: World, data: GameData, cost: number): number =>
  ours(world, 'storage') ? cost * data.balance.club.agreements.storage.cost : cost;

/** Banners stopped at the gate, delays. */
export const gateFactor = (world: World, data: GameData): number =>
  ours(world, 'banners') ? data.balance.club.agreements.banners.gate : 1;

export const clubAuthorizes = (world: World): boolean => ours(world, 'choreography');

export const relationLoss = (world: World, data: GameData, groupId: string): number =>
  1 + data.balance.club.agreements.perAgreement * agreementsOf(world, groupId).length;

/* ---------------------------------------------------------------- life */

export function seasonStart(world: World, data: GameData, season = world.season): string {
  const { month, day } = data.balance.time.seasonStart;
  return formatDate({ year: season, month, day });
}

export function grantAgreement(world: World, data: GameData, groupId: string, kind: RequestKind): Agreement {
  const affairs = clubAffairs(world, data);
  const endOf = (season: number): string => addDays(seasonStart(world, data, season + 1), -1);
  // Made in the last weeks, it is for the season to come.
  const late = diffDays(world.date, endOf(world.season)) <= data.balance.club.agreements.nextSeasonFrom;
  const agreement = { kind, groupId, since: world.date, until: endOf(late ? world.season + 1 : world.season) };
  affairs.agreements = affairs.agreements.filter((a) => a.kind !== kind || a.groupId !== groupId);
  affairs.agreements.push(agreement);
  tellStory(world, data, { kind: 'agreed', request: kind });
  return agreement;
}

export function withdrawAgreement(ctx: SimContext, agreement: Agreement): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  affairs.agreements = affairs.agreements.filter((a) => a !== agreement);
  tellStory(world, data, { kind: 'withdrawn', request: agreement.kind });
  tellGroup(ctx, agreement.groupId, 'withdrawn', { request: requestName(agreement.kind), slo: nameOf(affairs.slo) }, true);
}

/** After a sanction or a protest of the group: each agreement is at risk. */
export function breachAgreements(
  ctx: SimContext,
  groupId: string,
  act: keyof ClubBalance['agreements']['breach'],
  matchId: string,
): void {
  const { world, data } = ctx;
  const chance = data.balance.club.agreements.breach[act];
  for (const a of agreementsOf(world, groupId))
    if (lot(world.seed, matchId, lotKey('club', 'breach'), act, a.kind) < chance) withdrawAgreement(ctx, a);
}

/** Season end: the ones that run out today. */
export function endAgreements(world: World): void {
  const affairs = world.clubAffairs;
  if (affairs) affairs.agreements = affairs.agreements.filter((a) => a.until > world.date);
}
