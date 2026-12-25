/**
 * Searches (perquisizioni) of the group's material (sez. 18.5, 19). Simple MVP model:
 * every illegal stack in the searched storage is found with
 *   p = item.searchRisk * balance items.storage[storage] * factor
 * Found stacks are confiscated, add heat (law.search.heatPerUnit per unit) and cost the
 * legal fund (law.search.costPerStack). Legal material is never taken.
 *
 *   searchStorage(ctx, group, storage, roll, factor?, quiet?)   weekly law system, search at home
 *                                                       (quiet: the caller tells it)
 *   searchCarried(ctx, group, carried, roll, factor?)   HOOK for stops on trips (Sonnet,
 *                                                       sim/trips): carried = itemId -> units
 * An informer makes finds easier (informer.ts); what is found in storage opens a trial and raises suspicion.
 * Text keys (content agent): inbox.law.search.{found|clean}.{title|body} params {count} {place}.
 */
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { clubGroup } from '@/sim/club/who';
import { moveCash } from '@/sim/economy/ledger';
import { ROLE } from '@/data/schemas/content';
import { clamp, lot, round1 } from '@/sim/football/math';
import { findRoleHolder, protagonistGroupId } from '@/sim/group/queries';
import { findItem, removeItems } from '@/sim/group/inventory';
import type { Group, ItemStorage } from '@/sim/group/types';
import { addGroupHeat } from './heat';
import { leakFactor, leakOf, noteLeak } from './informer';
import type { Roll } from './justice';
import { lawNews } from './messages';
import { openTrial } from './trials';
import { materialKeeper } from './who';

const NS = ['inbox', 'law', 'search'].join('.');

export interface SearchFind {
  itemId: string;
  type: string;
  quantity: number;
}

function confiscate(ctx: SimContext, group: Group, finds: SearchFind[]): void {
  const cfg = ctx.data.balance.law.search;
  let units = 0;
  for (const f of finds) units += f.quantity;
  addGroupHeat(group, cfg.heatPerUnit * units);
  const cost = cfg.costPerStack * finds.length;
  const fromFund = Math.min(Math.max(0, group.legalFund), cost);
  group.legalFund = round1(group.legalFund - fromFund);
  const cap = Math.max(0, group.treasury) * ctx.data.balance.law.maxTreasuryShare;
  moveCash(ctx.world, ctx.data, group, 'legal', -Math.min(cap, cost - fromFund));
  ctx.bus.emit('law:search', { groupId: group.id, units });
}

/** Who answers for what was in that place. */
function charge(ctx: SimContext, group: Group, storage: ItemStorage): void {
  const { world, data } = ctx;
  if (clubGroup(world)?.id !== group.id) return;
  const { hqCharge } = data.balance.justice.homeSearch;
  const spared = storage === 'hq' && lot(world.seed, world.date, lotKey('law', 'hqCharge'), group.id) >= hqCharge;
  const keeper =
    storage === 'home' ? materialKeeper(group) : findRoleHolder(group, [ROLE.hqManager, ROLE.groupLeader]);
  if (keeper && !spared) openTrial(ctx, keeper, 'search');
  noteLeak(ctx, group, 'bySearch');
  lawNews(ctx, group, 'home-searches');
}

export function searchStorage(
  ctx: SimContext,
  group: Group,
  storage: ItemStorage,
  roll: Roll,
  factor = 1,
  quiet = false,
): SearchFind[] {
  const informed = leakFactor(ctx.data.balance.justice.informer.findFactor, leakOf(ctx.world, group));
  const mult = ctx.data.balance.items.storage[storage] * factor * informed;
  const finds: SearchFind[] = [];
  for (const item of [...group.inventory]) {
    if (!item.illegal || item.storage !== storage) continue;
    if (roll() >= clamp(item.searchRisk * mult, 0, 1)) continue;
    const n = removeItems(group, item.id, item.quantity);
    if (n > 0) finds.push({ itemId: item.id, type: item.type, quantity: n });
  }
  if (finds.length > 0) confiscate(ctx, group, finds);
  ctx.world.law.lastSearch[group.id] = ctx.world.date;
  if (!quiet && protagonistGroupId(ctx.world) === group.id) {
    const kind = finds.length > 0 ? 'found' : 'clean';
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${NS}.${kind}.title`,
      bodyKey: `${NS}.${kind}.body`,
      params: { count: finds.reduce((a, f) => a + f.quantity, 0), place: `$t(item.storage.${storage})` },
      important: finds.length > 0,
    });
  }
  if (finds.length > 0) charge(ctx, group, storage);
  return finds;
}

/** Stop and search of the material carried on a trip. Returns what was confiscated. */
export function searchCarried(
  ctx: SimContext,
  group: Group,
  carried: Record<string, number>,
  roll: Roll,
  factor = 1,
): SearchFind[] {
  const finds: SearchFind[] = [];
  for (const id of Object.keys(carried).sort()) {
    const item = findItem(group, id);
    const qty = Math.min(carried[id] ?? 0, item?.quantity ?? 0);
    if (!item || !item.illegal || qty <= 0) continue;
    if (roll() >= clamp(item.searchRisk * factor, 0, 1)) continue;
    const n = removeItems(group, id, qty);
    if (n > 0) finds.push({ itemId: id, type: item.type, quantity: n });
  }
  if (finds.length > 0) confiscate(ctx, group, finds);
  return finds;
}
