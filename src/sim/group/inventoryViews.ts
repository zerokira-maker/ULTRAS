/**
 * View model of the screen of the hq and the group stock (sez. 12, 18.5). Read-only.
 *   getInventoryView(world, data)   the hq (hqViews.ts), flags, drums and megaphones (equipmentViews.ts) and the stacks by storage with their risk hints
 * Labels: item.type.<type>, item.storage.<storage>.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ItemUse } from '@/data/schemas/itemsBalance';
import { protagonistLevel } from '@/sim/support/plan';
import { plannerGroup } from '@/sim/support/planBase';
import { getEquipmentView, type EquipmentView } from './equipmentViews';
import { getHqView, type HqView } from './hqViews';
import { itemTypeDef, roomInHq } from './inventory';
import type { ItemStorage } from './types';

type Hint = 'low' | 'medium' | 'high';

export interface StackView {
  itemId: string;
  type: string;
  quantity: number;
  illegal: boolean;
  storage: ItemStorage;
  impact: number;
  heatOnUse: number;
  uses: ItemUse[];
  /** Risk of the stack being found when its storage is searched (illegal only). */
  searchRisk: Hint;
}

export interface InventoryView {
  hasGroup: boolean;
  hq: HqView | null;
  equipment: EquipmentView | null;
  /** Units that still fit in the hq. */
  hqRoom: number;
  canManage: boolean;
  stacks: StackView[];
  legalUnits: number;
  illegalUnits: number;
  groupHeat: number;
  searchThreshold: number;
  lastSearch: string | null;
  maxCarried: number;
}

export function getInventoryView(world: World, data: GameData): InventoryView {
  const group = plannerGroup(world);
  const items = data.balance.items;
  const hints = data.balance.matchday.banners;
  const stacks: StackView[] = (group?.inventory ?? []).map((i) => {
    const p = i.illegal ? i.searchRisk * items.storage[i.storage] : 0;
    return {
      itemId: i.id,
      type: i.type,
      quantity: i.quantity,
      illegal: i.illegal,
      storage: i.storage,
      impact: i.impact,
      heatOnUse: i.heatOnUse,
      uses: [...(itemTypeDef(data, i.type)?.uses ?? [])],
      searchRisk: p >= hints.hintHigh ? 'high' : p >= hints.hintMedium ? 'medium' : 'low',
    };
  });
  return {
    hasGroup: group !== null,
    hq: group && getHqView(world, data, group),
    equipment: group && getEquipmentView(world, data, group),
    hqRoom: group ? roomInHq(data, group) : 0,
    canManage: protagonistLevel({ world, data }) >= items.manageLevel,
    stacks,
    legalUnits: stacks.filter((s) => !s.illegal).reduce((a, s) => a + s.quantity, 0),
    illegalUnits: stacks.filter((s) => s.illegal).reduce((a, s) => a + s.quantity, 0),
    groupHeat: group ? Math.round(group.stats.heat) : 0,
    searchThreshold: data.balance.law.thresholds.search,
    lastSearch: group ? (world.law.lastSearch[group.id] ?? null) : null,
    maxCarried: items.maxCarried,
  };
}
