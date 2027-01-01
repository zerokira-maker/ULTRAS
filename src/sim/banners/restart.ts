/** After the end of his group: join another one as a card holder, or found a new one. */
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { EXPELLED_FLAG_PREFIX, grantProtagonistRole } from '@/sim/career/promotion';
import { finishGroup } from '@/sim/curva/generate';
import { refreshFanbaseAggregate, updateHegemony } from '@/sim/curva/hegemony';
import { followedGroups } from '@/sim/curva/queries';
import { curvaState } from '@/sim/curva/state';
import { foundGroup } from '@/sim/group/split';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { checkBannerText } from '@/sim/support/banners';
import { canRestart } from './end';
import { bannersState } from './store';

const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.banners.${key}` });

/** Who comes along: whoever likes him, and in any case the closest few. Free people only. */
export function followersOf(ctx: Pick<SimContext, 'world' | 'data'>): string[] {
  const { world, data } = ctx;
  const cfg = data.balance.banners.restart;
  const p = getProtagonist(world);
  return (world.banners?.downfall?.followers ?? [])
    .filter((id) => world.members[id] && world.members[id].groupId === null)
    .filter((id, i) => i < cfg.minFollowers || getRelation(world, p.id, id) >= cfg.minRelation)
    .slice(0, cfg.maxFollowers);
}

export function joinAfterEnd(ctx: SimContext, groupId: string): CommandResult {
  const { world } = ctx;
  if (!canRestart(ctx)) return fail('notNow');
  if (!followedGroups(world).some((g) => g.id === groupId)) return fail('unknownGroup');
  if (world.flags[EXPELLED_FLAG_PREFIX + groupId] !== undefined) return fail('expelled');
  getProtagonist(world).career.affiliatedGroupId = groupId;
  grantProtagonistRole(ctx, ROLE.cardHolder, 'event');
  bannersState(world).downfall = null;
  refreshFanbaseAggregate(world, world.followedClubId);
  return { ok: true };
}

export function foundAfterEnd(ctx: SimContext, rawName: string): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.banners.restart;
  if (!canRestart(ctx)) return fail('notNow');
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (name.length < cfg.nameLength.min || name.length > cfg.nameLength.max) return fail('nameLength');
  if (!checkBannerText(data, name).ok) return fail('nameForbidden');
  const taken = Object.values(world.groups).some((g) => g.name.toLowerCase() === name.toLowerCase());
  if (taken) return fail('nameTaken');
  const p = getProtagonist(world);
  const group = foundGroup(ctx, p.id, followersOf(ctx), { name });
  group.stats.respect = cfg.respect;
  group.stats.reputation = cfg.reputation;
  group.baseMembers = cfg.baseMembers;
  finishGroup(world, data, group);
  curvaState(world);
  bannersState(world).downfall = null;
  updateHegemony(ctx, world.followedClubId);
  refreshFanbaseAggregate(world, world.followedClubId);
  return { ok: true };
}
