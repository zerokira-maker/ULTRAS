/**
 * Group stock commands (sez. 12, 18.5), spread into core/commands.ts. Act on the group of the
 * protagonist; need career level >= balance items.manageLevel.
 *
 *   { type: 'moveItems', itemId, storage: 'hq' | 'home', quantity }   moves units between the hq and members' homes
 *   { type: 'discardItems', itemId, quantity }                         throws units away (no risk left behind)
 * Errors: error.inventory.{noGroup|forbidden|unknownItem|invalidQuantity|noHq|hqFull|sameStorage|tooMany|searchAtTheDoor}
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { ITEM_STORAGES } from '@/data/schemas/itemsBalance';
import { followStock } from '@/sim/support/carried';
import { protagonistLevel } from '@/sim/support/plan';
import { plannerGroup } from '@/sim/support/planBase';
import { searchAtTheDoor } from '@/sim/law/homeSearch';
import { findItem, moveItems, removeItems, roomInHq } from './inventory';

export const moveItemsSchema = z.object({
  type: z.literal('moveItems'),
  itemId: z.string().min(1),
  storage: z.enum(ITEM_STORAGES),
  quantity: z.number().int().min(1).max(100000),
});

export const discardItemsSchema = z.object({
  type: z.literal('discardItems'),
  itemId: z.string().min(1),
  quantity: z.number().int().min(1).max(100000),
});

const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.inventory.${key}` });

export const INVENTORY_COMMAND_SCHEMAS = [moveItemsSchema, discardItemsSchema] as const;

export const INVENTORY_COMMAND_HANDLERS = {
  moveItems(ctx: SimContext, cmd: z.infer<typeof moveItemsSchema>): CommandResult {
    const group = plannerGroup(ctx.world);
    if (!group) return fail('noGroup');
    if (protagonistLevel(ctx) < ctx.data.balance.items.manageLevel) return fail('forbidden');
    const item = findItem(group, cmd.itemId);
    if (!item) return fail('unknownItem');
    if (item.storage === cmd.storage) return fail('sameStorage');
    if (item.storage === 'home' && searchAtTheDoor(ctx.world)) return fail('searchAtTheDoor');
    if (cmd.storage === 'hq' && !group.hq) return fail('noHq');
    if (cmd.quantity > item.quantity) return fail('tooMany');
    if (cmd.storage === 'hq' && cmd.quantity > roomInHq(ctx.data, group)) return fail('hqFull');
    moveItems(ctx.data, group, cmd.itemId, cmd.storage, cmd.quantity);
    followStock(ctx.world, ctx.data, group);
    return { ok: true };
  },
  discardItems(ctx: SimContext, cmd: z.infer<typeof discardItemsSchema>): CommandResult {
    const group = plannerGroup(ctx.world);
    if (!group) return fail('noGroup');
    if (protagonistLevel(ctx) < ctx.data.balance.items.manageLevel) return fail('forbidden');
    const item = findItem(group, cmd.itemId);
    if (!item) return fail('unknownItem');
    if (item.storage === 'home' && searchAtTheDoor(ctx.world)) return fail('searchAtTheDoor');
    if (cmd.quantity > item.quantity) return fail('tooMany');
    removeItems(group, cmd.itemId, cmd.quantity);
    return { ok: true };
  },
};
