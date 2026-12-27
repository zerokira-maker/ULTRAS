/**
 * Flags, drums and megaphones for the protagonist's group (sez. 12), paid by the group. The leader decides, the
 * materials-keeper buys as long as the rent stays aside. Rules in equipment.ts.
 *
 *   { type: 'buyEquipment', units: { megaphone?, drum?, flag? } }
 * Errors: error.equipment.<EQUIPMENT_ERRORS>
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { buyBlock, countOf, equipmentBuyer, equipmentErrorKey, unitsOf } from './equipment';
import { buyEquipment } from './equipmentMoves';

const units = z.number().int().min(0).max(1000).default(0);

export const buyEquipmentSchema = z.object({
  type: z.literal('buyEquipment'),
  units: z.object({ megaphone: units, drum: units, flag: units }).refine((u) => countOf(u) > 0, 'Nothing to buy'),
});

export const EQUIPMENT_COMMAND_SCHEMAS = [buyEquipmentSchema] as const;

export const EQUIPMENT_COMMAND_HANDLERS = {
  buyEquipment(ctx: SimContext, cmd: z.infer<typeof buyEquipmentSchema>): CommandResult {
    const buyer = equipmentBuyer(ctx.world, ctx.data);
    if (typeof buyer === 'string') return { ok: false, errorKey: equipmentErrorKey(buyer) };
    const wanted = unitsOf((type) => cmd.units[type]);
    const blocked = buyBlock(ctx.data, buyer.group, wanted, buyer.alone);
    if (blocked) return { ok: false, errorKey: equipmentErrorKey(blocked) };
    buyEquipment(ctx, buyer.group, wanted);
    return { ok: true };
  },
};
