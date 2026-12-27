/**
 * Material carried to a match (M5, decided with the owner): the group stock stays in the
 * hq / at home (sim/group/inventory.ts); for every match the plan says what goes to the
 * stadium (MatchdayPlan.carried; flags, drums and megaphones go by themselves, brought.ts). At kick-off the carried illegal stacks face the gate check:
 *   p = gateRisk * (1 + heat/100 * heatWeight) * (1 - relation/200 * relationWeight)
 *       * arrival factor * (heated gate ? heatedFactor) * (strict checks ? strictFactor), max balance items.gate.max
 * (balance items.json). Confiscated units are lost (removed at once) and add heat at the
 * settlement. Pyro items that pass feed the curva panel (PanelSetup.items); the units used
 * are removed from the stock when the match is settled.
 *
 * Command:
 *   { type: 'setCarried', matchId, carried: { [itemId]: units }, equipmentChosen? }   replaces the whole selection;
 *       equipmentChosen: flags, drums and megaphones are those in `carried` (default: when there are some in it)
 * Errors: error.matchday.plan.{notFound|notFollowed|alreadyPlayed|locked|tooFar|noGroup|forbidden}
 *         error.matchday.carried.{unknownItem|tooMany}
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { sectorClosed } from '@/sim/club/sector';
import { findMatch } from '@/sim/football/state';
import { lotKey } from '@/core/lots';
import { lot } from '@/sim/football/math';
import { ITEM_STORAGES } from '@/data/schemas/itemsBalance';
import { isEquipment } from '@/sim/group/equipment';
import { findItem, hasUse, itemId, removeItems, stockOf, typeOfStack } from '@/sim/group/inventory';
import type { Group, Item, ItemStorage } from '@/sim/group/types';
import { strictChecks } from '@/sim/law/heat';
import { intendedFor } from './brought';
import { daysBetween, isFollowedClub, planOf, plannerGroup } from './planBase';
import { canEditPart, isPlanLocked, SECTOR_CLOSED } from './plan';
import type { CarriedOutcome, MatchdayPlan, PanelItem, PanelState } from './types';

const ERR = ['error', 'matchday'].join('.');
const fail = (key: string): CommandResult => ({ ok: false, errorKey: `${ERR}.${key}` });

export function itemConfiscationChance(
  data: GameData,
  item: Pick<Item, 'type' | 'illegal'>,
  heat: number,
  relation: number,
  arrivalFactor: number,
  heated: boolean,
  strict: boolean,
): number {
  if (!item.illegal) return 0;
  const cfg = data.balance.items.gate;
  const base = data.balance.items.types[item.type]?.gateRisk ?? 0;
  const p =
    base *
    (1 + (heat / 100) * cfg.heatWeight) *
    (1 - (relation / 200) * cfg.relationWeight) *
    arrivalFactor *
    (heated ? cfg.heatedFactor : 1) *
    (strict ? cfg.strictFactor : 1);
  return Math.min(cfg.max, Math.max(0, p));
}

/**
 * Gate check of the carried material (called by sealPrematch). Pure lots keyed by
 * (seed, match, item). Confiscated units leave the stock now.
 */
export function checkCarried(
  world: World,
  data: GameData,
  plan: MatchdayPlan,
  group: Group | null,
  /** `measures`: factor of the measures of the government (sim/politics). */
  gate: { relation: number; arrivalFactor: number; heated: boolean; measures: number },
): CarriedOutcome[] {
  if (!group) return [];
  const heat = group.stats.heat;
  const strict = strictChecks(data, group);
  const out: CarriedOutcome[] = [];
  for (const [id, quantity] of Object.entries(intendedFor(data, group, plan)).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const item = findItem(group, id);
    if (!item) continue;
    const p = itemConfiscationChance(data, item, heat, gate.relation, gate.arrivalFactor * gate.measures, gate.heated, strict);
    const confiscated = lot(world.seed, plan.matchId, lotKey('support', 'carried'), id) < p;
    if (confiscated) removeItems(group, id, quantity);
    out.push({ itemId: id, type: item.type, quantity, confiscated });
  }
  return out;
}

/** Pyro-usable stacks that passed the gate (panel setup). Stats come from the stock entry. */
export function panelItems(data: GameData, group: Group | null, carried: readonly CarriedOutcome[]): PanelItem[] {
  if (!group) return [];
  const out: PanelItem[] = [];
  for (const c of carried) {
    if (c.confiscated || !hasUse(data, c.type, 'pyro')) continue;
    const item = findItem(group, c.itemId);
    if (!item) continue;
    out.push({ itemId: c.itemId, type: c.type, quantity: c.quantity, impact: item.impact, heatOnUse: item.heatOnUse });
  }
  return out;
}

/** Next pyro stack with units left (null = nothing to light). */
export function nextPyroItem(p: Pick<PanelState, 'setup' | 'summary'>): PanelItem | null {
  for (const it of p.setup.items ?? []) {
    const used = p.summary.itemsUsed?.[it.itemId] ?? 0;
    if (used < it.quantity) return it;
  }
  return null;
}

/** Units of pyro left to the panel. */
export function pyroLeft(p: Pick<PanelState, 'setup' | 'summary'>): number {
  let n = 0;
  for (const it of p.setup.items ?? []) n += Math.max(0, it.quantity - (p.summary.itemsUsed?.[it.itemId] ?? 0));
  return n;
}

/**
 * Units moved between the hq and the homes change stack: what was chosen for the coming matches goes
 * with them, never more than there is. Call it after every move of the protagonist's group.
 */
export function followStock(world: World, data: GameData, group: Group): void {
  if (plannerGroup(world)?.id !== group.id) return;
  const there = (type: string, storage: ItemStorage): number => stockOf(group, type, storage);
  for (const plan of Object.values(world.matchdayPlans)) {
    if (plan.prematch || plan.settled || Object.keys(plan.carried).length === 0) continue;
    const wanted: Record<string, number> = {};
    for (const [id, n] of Object.entries(plan.carried)) wanted[typeOfStack(id)] = (wanted[typeOfStack(id)] ?? 0) + n;
    const next: Record<string, number> = {};
    for (const [type, units] of Object.entries(wanted).sort(([a], [b]) => (a < b ? -1 : 1))) {
      const kept = (s: ItemStorage): number => Math.min(plan.carried[itemId(type, s)] ?? 0, there(type, s));
      let left = units - kept('hq') - kept('home');
      for (const s of ITEM_STORAGES) {
        const extra = Math.max(0, Math.min(left, Math.min(there(type, s), data.balance.items.maxCarried) - kept(s)));
        left -= extra;
        if (kept(s) + extra > 0) next[itemId(type, s)] = kept(s) + extra;
      }
    }
    plan.carried = next;
  }
}

export const setCarriedSchema = z.object({
  type: z.literal('setCarried'),
  matchId: z.string().min(1),
  carried: z.record(z.string().min(1), z.number().int().min(0).max(1000)),
  equipmentChosen: z.boolean().optional(),
});

export function setCarried(ctx: SimContext, matchId: string, carried: Record<string, number>, equipmentChosen?: boolean): CommandResult {
  const { world, data } = ctx;
  const loc = findMatch(world, matchId);
  if (!loc) return fail('plan.notFound');
  if (!isFollowedClub(world, loc.match)) return fail('plan.notFollowed');
  if (loc.match.result !== null) return fail('plan.alreadyPlayed');
  if (sectorClosed(world, loc.match)) return { ok: false, errorKey: SECTOR_CLOSED };
  if (isPlanLocked(ctx, matchId)) return fail('plan.locked');
  if (daysBetween(world.date, loc.match.date) > data.balance.matchday.plan.horizonDays) return fail('plan.tooFar');
  const group = plannerGroup(world);
  if (!group) return fail('plan.noGroup');
  if (!canEditPart(ctx, 'carried')) return fail('plan.forbidden');
  const next: Record<string, number> = {};
  for (const id of Object.keys(carried).sort()) {
    const qty = carried[id] ?? 0;
    if (qty <= 0) continue;
    const item = findItem(group, id);
    if (!item) return fail('carried.unknownItem');
    if (qty > item.quantity || qty > data.balance.items.maxCarried) return fail('carried.tooMany');
    next[id] = qty;
  }
  const plan = planOf(world, matchId);
  plan.equipmentChosen = equipmentChosen ?? Object.keys(next).some((id) => isEquipment(typeOfStack(id)));
  plan.carried = plan.equipmentChosen ? next : Object.fromEntries(Object.entries(next).filter(([id]) => !isEquipment(typeOfStack(id))));
  plan.updatedOn = world.date;
  return { ok: true };
}

export const CARRIED_COMMAND_HANDLERS = {
  setCarried(ctx: SimContext, cmd: z.infer<typeof setCarriedSchema>): CommandResult {
    return setCarried(ctx, cmd.matchId, cmd.carried, cmd.equipmentChosen);
  },
};
