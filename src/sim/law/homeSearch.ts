/**
 * Searches at the protagonist's home. Rules: SEARCH AT HOME in the header of
 * src/data/schemas/justiceBalance.ts. How he behaves is a decision of the inbox (event lw-home-search).
 *
 *   knockAtHome(ctx)             the event, or the plain search when there is none
 *   weeklyHomeSearch(ctx)        week end
 *   searchHome(ctx, factor)      effect homeSearch: true when something was found
 */
import { diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { memberLevel } from '@/sim/career/roles';
import { triggerEvent } from '@/sim/events/engine';
import { lot } from '@/sim/football/math';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { lotRoller, ramp } from './chance';
import { severityFactor } from './heat';
import { searchStorage } from './search';
import { openTrialOf } from './trials';
import { materialKeeper } from './who';

const EVENT = 'lw-home-search';
/** The questura knows who runs a department as well as who keeps the material. */
const KNOWN_LEVEL = 3;

/** They are at the door: nothing leaves his home until he has answered them. */
export function searchAtTheDoor(world: World): boolean {
  return world.events.pending.some((d) => d.eventId === EVENT);
}

/** `quiet`: the branch of the event tells what was found. */
export function searchHome(ctx: SimContext, factor: number, quiet = true): boolean {
  const { world } = ctx;
  const group = activeGroup(world, getProtagonist(world).groupId);
  world.law.lastHomeSearch = world.date;
  let units = 0;
  if (group && materialKeeper(group) === world.protagonistId) {
    const roll = lotRoller(ctx, `${lotKey('law', 'homeRoller')}${group.id}`);
    for (const f of searchStorage(ctx, group, 'home', roll, factor, quiet)) units += f.quantity;
  }
  ctx.bus.emit('law:homeSearch', { groupId: group?.id ?? null, units });
  return units > 0;
}

export function knockAtHome(ctx: SimContext): void {
  ctx.world.law.lastHomeSearch = ctx.world.date;
  if (!triggerEvent(ctx, EVENT, { force: true })) searchHome(ctx, 1, false);
}

export function homeSearchChance(world: World, data: GameData): number {
  const cfg = data.balance.justice.homeSearch;
  const p = getProtagonist(world);
  const group = activeGroup(world, protagonistGroupId(world));
  const known = group && (materialKeeper(group) === p.id || memberLevel(data, p) >= KNOWN_LEVEL);
  const own = ramp(p.status.heat, cfg.ownFrom, cfg.weekly);
  const ofCase = openTrialOf(world, p.id)?.stage === 'investigation' ? cfg.weeklyCase : 0;
  const ofGroup = ramp(group?.stats.heat ?? 0, cfg.groupFrom, cfg.weekly) * (known ? 1 : cfg.bystander);
  return severityFactor(world, data, group) * (own + ofCase + ofGroup);
}

export function weeklyHomeSearch(ctx: SimContext): void {
  const { world, data } = ctx;
  const last = world.law.lastHomeSearch;
  if (last && diffDays(last, world.date) < data.balance.justice.homeSearch.minDaysBetween) return;
  if (lot(world.seed, world.date, lotKey('law', 'homeSearch')) < homeSearchChance(world, data))
    knockAtHome(ctx);
}
