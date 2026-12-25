/**
 * Crisis of a page: a post gone wrong, a leak. Rules: `crisis` in the header of
 * src/data/schemas/mediaBalance.ts. One at a time; it follows its group, also when the protagonist
 * leaves it, but then nobody tells him.
 */
import { addDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubGroup } from '@/sim/club/who';
import { activeGroup } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { mediaNews, tellMember } from './messages';
import { crisisOf, growFollowers, nudge } from './state';
import { protagonistManages } from './who';

/** Too soon after the last one for a post to start another (events do not care). */
export function crisisResting(world: World, data: GameData, group: Group): boolean {
  const { crisisEndedOn } = world.media;
  if (crisisOf(world, group.id)) return true;
  return crisisEndedOn !== null && world.date < addDays(crisisEndedOn, data.balance.media.crisis.restDays);
}

/** Nothing when the group already has one. */
export function startCrisis(ctx: SimContext, group: Group, postId: string | null): void {
  const { world, data } = ctx;
  if (crisisOf(world, group.id)) return;
  const { start, days } = data.balance.media.crisis;
  world.media.crisis = { groupId: group.id, since: world.date, until: addDays(world.date, days), postId };
  nudge(group, { publicImage: start.image });
  growFollowers(world, data, group, -start.followers);
  if (clubGroup(world)?.id !== group.id) return;
  mediaNews(ctx, group, 'crisis');
  const up = protagonistManages(world, data, group);
  tellMember(ctx, group, up ? 'crisis' : 'crisisMember', { important: up });
}

export function endCrisis(ctx: SimContext): void {
  const { world } = ctx;
  const { crisis } = world.media;
  if (!crisis) return;
  world.media.crisis = null;
  world.media.crisisEndedOn = world.date;
  const group = activeGroup(world, crisis.groupId);
  if (!group || clubGroup(world)?.id !== group.id) return;
  mediaNews(ctx, group, 'crisis-over');
  tellMember(ctx, group, 'crisisOver');
}

/** Day start: people talk of something else. */
export function settleCrisis(ctx: SimContext): void {
  const { crisis } = ctx.world.media;
  if (crisis && ctx.world.date >= crisis.until) endCrisis(ctx);
}

/** Week end. */
export function wearCrisis(world: World, data: GameData): void {
  const { crisis } = world.media;
  const group = activeGroup(world, crisis?.groupId);
  // Not in the week it begins, if that is today: it has just taken its toll.
  if (!crisis || !group || crisis.since === world.date) return;
  const { weekly } = data.balance.media.crisis;
  nudge(group, { publicImage: weekly.image });
  growFollowers(world, data, group, -weekly.followers);
}
