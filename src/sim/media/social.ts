/**
 * Followers of the pages of our curva: week end, month end, milestones. Formulas: `followers` in the
 * header of src/data/schemas/mediaBalance.ts. What we post: posts.ts.
 */
import { diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubGroup } from '@/sim/club/who';
import { followedGroups } from '@/sim/curva/queries';
import { lot } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { mediaNews } from './messages';
import { expectedFollowers, milestoneAt, pageOf } from './state';

/** Our page has been silent for too long (since the career started, when it never posted). */
export function isIdle(world: World, data: GameData, group: Group): boolean {
  const last =
    world.media.posts.findLast((p) => p.groupId === group.id)?.date ?? getProtagonist(world).career.startedOn;
  return diffDays(last, world.date) > data.balance.media.followers.idleDays;
}

/** Milestones are news for our group only; the others just pass them. */
export function checkMilestone(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const page = pageOf(world, data, group);
  const reached = milestoneAt(data, page.followers);
  if (reached <= page.milestone) return;
  page.milestone = reached;
  if (clubGroup(world)?.id === group.id) mediaNews(ctx, group, 'milestone', { count: reached });
}

/** Week end, after the post of the week. */
export function moveFollowers(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.media.followers;
  const ours = clubGroup(world)?.id;
  for (const group of followedGroups(world)) {
    const page = pageOf(world, data, group);
    const activity = group.id === ours && isIdle(world, data, group) ? cfg.idle : 1;
    const noise =
      1 + cfg.noise * (2 * lot(world.seed, world.date, lotKey('media', 'followers'), group.id) - 1);
    const step = cfg.rate * (expectedFollowers(data, group) * activity - page.followers) * noise;
    page.followers = Math.max(0, Math.round(page.followers + step));
    checkMilestone(ctx, group);
  }
}

/** Month end. */
export function keepHistory(world: World, data: GameData): void {
  for (const group of followedGroups(world)) {
    const { history, followers } = pageOf(world, data, group);
    history.push({ date: world.date, followers });
    const excess = history.length - data.balance.media.followers.history;
    if (excess > 0) history.splice(0, excess);
  }
}
