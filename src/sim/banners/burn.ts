/**
 * Burning a pezza: the group it belonged to ends. One way for everybody:
 *   stealAndBurn(ctx, theft)          taken by a fanbase that is not ours: burned the same day
 *   burnTrophy(ctx, theft, byUs)      one that hangs in our place
 *   npcBurns(ctx)                     month end: the level 5 people of our group, if he is not one
 */
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot, round1 } from '@/sim/football/math';
import { addGroupHeat } from '@/sim/law/heat';
import { pushNews } from '@/sim/media/news';
import { fullName } from '@/sim/members/people';
import { changeRivalry, twinnedClubs } from '@/sim/rivals/relations';
import { endAggregate } from './end';
import { bannersState, trophiesOf } from './store';
import type { BannerTheft } from './types';
import { npcBurnChance, npcDeciders, ourGroup, protagonistDecidesBanners } from './who';

/** The fire itself: date, end of the group, rancour of the fanbase and of its twins. true: a group has ended. */
export function setFire(ctx: SimContext, theft: BannerTheft): boolean {
  const { world, data } = ctx;
  theft.burnedOn = world.date;
  const { byClubId: by, fromClubId: from } = theft;
  changeRivalry(world, data, by, from, 'bannerBurned');
  for (const friend of twinnedClubs(world, from))
    if (friend !== by) changeRivalry(world, data, by, friend, 'sided', data.balance.banners.burn.friendsScale);
  const ours = world.groups[theft.fromGroupId];
  if (ours) {
    if (ours.dissolvedOn) return false;
    bannersState(world).ending.push(ours.id);
    return true;
  }
  return endAggregate(ctx, from, theft.fromGroupId);
}

export function theftParams(ctx: SimContext, t: BannerTheft) {
  const name = (id: string): string => clubDef(ctx.data, id).name;
  return { holder: t.byName, club: name(t.byClubId), group: t.fromName, other: name(t.fromClubId) };
}

/** A trophy of our group. `deciders`: who wanted it, when it was not him. */
export function burnTrophy(ctx: SimContext, theft: BannerTheft, decidedBy: string | null): void {
  const { world, data } = ctx;
  const cfg = data.balance.banners.burn;
  const group = theft.byGroupId ? world.groups[theft.byGroupId] : undefined;
  const ended = setFire(ctx, theft);
  if (group) {
    const s = group.stats;
    s.respect = round1(clamp(s.respect + cfg.respect, 0, 100));
    s.reputation = round1(clamp(s.reputation + cfg.reputation, 0, 100));
    s.publicImage = round1(clamp(s.publicImage + cfg.publicImage, 0, 100));
    addGroupHeat(group, cfg.heat);
    const kept = group.capturedBanners.find((b) => b.fromGroupId === theft.fromGroupId && !b.burnedOn);
    if (kept) kept.burnedOn = world.date;
  }
  const params = theftParams(ctx, theft);
  const outcome = ended ? 'ended' : 'gone';
  if (decidedBy)
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'bannerMsg.burnedByOurs.title',
      bodyKey: `bannerMsg.burnedByOurs.${outcome}`,
      params: { ...params, leader: decidedBy },
      important: true,
    });
  pushNews(ctx, { key: `news.banners.trophy-${outcome}`, params, scope: 'national', important: true, clubIds: [theft.byClubId, theft.fromClubId] });
}

export function npcBurns(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = ourGroup(world);
  if (!group || protagonistDecidesBanners(world, data)) return;
  const kept = trophiesOf(world, group.id).filter((t) => t.burnedOn === null);
  const deciders = npcDeciders(world, data, group);
  if (kept.length === 0 || deciders.length === 0) return;
  if (lot(world.seed, world.date, lotKey('banners', 'npcBurn'), group.id) >= npcBurnChance(data, deciders)) return;
  // The oldest one. The record may still be the one read from the groups: write on the stored entry.
  const id = kept.at(-1)!.id;
  const entry = bannersState(world).thefts.find((t) => t.id === id);
  if (entry) burnTrophy(ctx, entry, fullName(deciders[0]!));
}
