/**
 * The record of the stolen pezze.
 *   allThefts(world)      read only: a save from before the record shows what its groups remember
 *   bannersState(world)   writer's access, creates it on first use with the same memories
 *   recordTheft(...)      a new one, capped: ours are never dropped
 *   trophiesOf(world, groupId)   taken by this group, newest first
 */
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { BannersState, BannerTheft } from './types';

/** From the groups themselves: no ids are drawn here, so that reading never changes the world. */
function remembered(world: World): BannerTheft[] {
  const out: BannerTheft[] = [];
  for (const g of Object.values(world.groups)) {
    g.capturedBanners.forEach((b, i) =>
      out.push({
        id: `old-${g.id}-${i}`,
        on: b.capturedOn,
        byClubId: g.clubId,
        byGroupId: g.id,
        byName: g.name,
        fromClubId: b.fromClubId,
        fromGroupId: b.fromGroupId,
        fromName: b.groupName,
        burnedOn: null,
      }),
    );
    const { state, holder, since } = g.historicBanner;
    if (state === 'captured' && holder && since)
      out.push({
        id: `old-${g.id}-lost`,
        on: since,
        byClubId: holder.clubId,
        byGroupId: holder.groupId,
        byName: holder.groupName,
        fromClubId: g.clubId,
        fromGroupId: g.id,
        fromName: g.name,
        burnedOn: null,
      });
  }
  return out.sort((a, b) => (a.on === b.on ? (a.id < b.id ? -1 : 1) : a.on < b.on ? -1 : 1));
}

export const allThefts = (world: World): readonly BannerTheft[] => world.banners?.thefts ?? remembered(world);

export function bannersState(world: World): BannersState {
  return (world.banners ??= { thefts: remembered(world), rebirths: [], ending: [], downfall: null });
}

export function recordTheft(world: World, data: GameData, theft: Omit<BannerTheft, 'id' | 'on'>): BannerTheft {
  const { thefts } = bannersState(world);
  const entry: BannerTheft = { id: newId(world, 'pz'), on: world.date, ...theft };
  thefts.push(entry);
  const us = world.followedClubId;
  const ours = (t: BannerTheft): boolean => t.byClubId === us || t.fromClubId === us;
  for (let extra = thefts.length - data.balance.banners.maxHistory; extra > 0; extra--) {
    const i = thefts.findIndex((t) => !ours(t));
    if (i < 0) break;
    thefts.splice(i, 1);
  }
  return entry;
}

export const trophiesOf = (world: World, groupId: string | null): BannerTheft[] =>
  groupId === null
    ? []
    : allThefts(world)
        .filter((t) => t.byGroupId === groupId)
        .reverse();

/** Its pezza hangs in the place of somebody else: the group lives until it burns. */
export const isHostage = (world: World, groupId: string): boolean =>
  allThefts(world).some((t) => t.fromGroupId === groupId && t.burnedOn === null && !world.groups[t.byGroupId ?? '']?.dissolvedOn);
