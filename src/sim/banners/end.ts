/**
 * The end of a group whose pezza was burned.
 *   endAggregate(ctx, clubId, groupId)   a group of another curva: at once
 *   endOurGroups(ctx)                    groups of the followed curva: when the day is over, so that the
 *                                        match, the trip or the decision of today still have their group
 * Part of the people go to the other groups of the curva, the others leave. Lots only.
 */
import { addDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { leaveForTheCurva } from '@/sim/career/discipline';
import { memberLevel } from '@/sim/career/roles';
import { refreshFanbaseAggregate, updateHegemony } from '@/sim/curva/hegemony';
import { dissolve } from '@/sim/curva/lifecycle';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { lot } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { bannersState } from './store';

/** `people` shared between groups by their size; what does not divide goes to the largest. */
function shares(sizes: readonly number[], people: number): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  if (total <= 0) return sizes.map(() => 0);
  const out = sizes.map((s) => Math.floor((people * s) / total));
  const rest = people - out.reduce((a, b) => a + b, 0);
  const top = sizes.indexOf(Math.max(...sizes));
  out[top] = (out[top] ?? 0) + rest;
  return out;
}

export function endAggregate(ctx: SimContext, clubId: string, groupId: string): boolean {
  const { world, data } = ctx;
  const cfg = data.balance.banners;
  const fb = world.fanbases[clubId];
  const group = fb?.aggregateGroups.find((g) => g.id === groupId);
  if (!fb || !group) return false;
  fb.aggregateGroups = fb.aggregateGroups.filter((g) => g !== group);
  const moved = Math.round(group.size * cfg.dispersal.toOthers);
  const parts = shares(fb.aggregateGroups.map((g) => g.size), moved);
  fb.aggregateGroups.forEach((g, i) => (g.size += parts[i] ?? 0));
  const empty = fb.aggregateGroups.length === 0;
  const u = (what: string): number => lot(world.seed, world.date, lotKey('banners', 'rebirth'), groupId, what);
  const { rebirths } = bannersState(world);
  if (empty || u('chance') < cfg.rebirth.chance) {
    const { min, max } = empty ? cfg.rebirth.emptyDays : cfg.rebirth.days;
    rebirths.push({
      clubId,
      dueOn: addDays(world.date, min + Math.floor(u('days') * (max - min + 1))),
      size: Math.max(cfg.rebirth.minSize, Math.round(group.size * cfg.rebirth.sizeShare)),
      ideology: { ...group.ideology },
      ideologyPosition: group.ideologyPosition,
      stats: { ...group.stats },
      ...(group.honour && { honour: group.honour.value }),
    });
  }
  updateHegemony(ctx, clubId);
  refreshFanbaseAggregate(world, clubId);
  return true;
}

/** Plans and proposals that stood on the group. */
function dropPlans(ctx: SimContext, group: Group): void {
  const { world } = ctx;
  if (world.diplomacy?.motion?.groupId === group.id) world.diplomacy.motion = null;
  if (world.curva?.common?.groupId === group.id && !world.curva.common.settled) world.curva.common = null;
  if (world.curva) world.curva.mergeOffer = null;
}

function dropMatchPlans(ctx: SimContext): void {
  const { world } = ctx;
  for (const [id, plan] of Object.entries(world.matchdayPlans)) if (!plan.settled) delete world.matchdayPlans[id];
}

function endOurs(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const member = p.groupId === group.id;
  const mine = member || (p.groupId === null && p.career.affiliatedGroupId === group.id);
  const followers = member
    ? group.memberIds
        .filter((id) => id !== p.id && world.members[id])
        .map((id) => ({ id, value: getRelation(world, p.id, id) }))
        .sort((a, b) => b.value - a.value || (a.id < b.id ? -1 : 1))
        .slice(0, data.balance.banners.restart.maxFollowers * 2)
        .map(({ id }) => id)
    : [];
  const moved = Math.round(sizeOf(group) * data.balance.banners.dispersal.toOthers);
  // He goes first: what happens to the others is no longer news from his group.
  if (member) leaveForTheCurva(ctx, 'dissolved');
  dropPlans(ctx, group);
  if (mine) dropMatchPlans(ctx);
  group.inventory = [];
  group.capturedBanners = [];
  dissolve(ctx, group, true);
  const others = followedGroups(world);
  const parts = shares(others.map(sizeOf), moved);
  others.forEach((g, i) => (g.baseMembers += parts[i] ?? 0));
  updateHegemony(ctx, group.clubId);
  refreshFanbaseAggregate(world, group.clubId);
  if (!mine) return;
  if (!member) p.career.affiliatedGroupId = world.fanbases[group.clubId]?.hegemonGroupId ?? others[0]?.id ?? null;
  const state = bannersState(world);
  state.downfall = member ? { groupId: group.id, groupName: group.name, on: world.date, followers } : null;
  const kind = member ? (others.length > 0 ? 'member' : 'alone') : 'fan';
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `bannerMsg.ended.title`,
    bodyKey: `bannerMsg.ended.${kind}`,
    params: { group: group.name },
    important: true,
  });
}

export function endOurGroups(ctx: SimContext): void {
  const { world } = ctx;
  const state = world.banners;
  if (!state || state.ending.length === 0) return;
  const ids = state.ending;
  state.ending = [];
  for (const id of ids) {
    const group = world.groups[id];
    if (group && !group.dissolvedOn) endOurs(ctx, group);
  }
}

/** Level at which he was in the group does not matter: whoever was inside can start again. */
export const canRestart = (ctx: Pick<SimContext, 'world' | 'data'>): boolean => {
  const p = getProtagonist(ctx.world);
  return !!ctx.world.banners?.downfall && p.groupId === null && memberLevel(ctx.data, p) < 1;
};
