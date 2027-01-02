/**
 * Commands: the only way the UI changes the World. Each command is a zod schema
 * in the discriminated union below plus a handler in COMMAND_HANDLERS.
 * Domain commands live in their sim module and are spread in here
 * (sim/career/commands.ts, sim/group/commands.ts, sim/events/commands.ts, sim/football/live.ts,
 * sim/support/commands.ts, sim/rivals/commands.ts, sim/curva/commands.ts,
 * sim/club/commands.ts, sim/media/commands.ts, sim/law/commands.ts).
 *
 * To add a command (any phase):
 * 1. define its schema (in the sim module that owns it, or here) and add it to commandSchema
 * 2. add a handler with the same `type` key to COMMAND_HANDLERS (TypeScript enforces it)
 * 3. return { ok: false, errorKey } with an i18n key for rejections
 * Handlers must be deterministic: use ctx.rng, never Math.random or the wall clock.
 */
import { z } from 'zod';
import { INTERRUPT_REASONS } from './interrupts';
import type { SimContext } from './system';
import { autosaveFrequencySchema } from '@/data/schemas/balance';
import { CAREER_COMMAND_HANDLERS, CAREER_COMMAND_SCHEMAS } from '@/sim/career/commands';
import { GOALS_COMMAND_HANDLERS, GOALS_COMMAND_SCHEMAS } from '@/sim/goals/commands';
import { GROUP_COMMAND_HANDLERS, GROUP_COMMAND_SCHEMAS } from '@/sim/group/commands';
import { EVENT_COMMAND_HANDLERS, EVENT_COMMAND_SCHEMAS } from '@/sim/events/commands';
import { FOOTBALL_COMMAND_HANDLERS, FOOTBALL_COMMAND_SCHEMAS } from '@/sim/football/live';
import { SUPPORT_COMMAND_HANDLERS, SUPPORT_COMMAND_SCHEMAS } from '@/sim/support/commands';
import { EQUIPMENT_COMMAND_HANDLERS, EQUIPMENT_COMMAND_SCHEMAS } from '@/sim/group/equipmentCommands';
import { HQ_COMMAND_HANDLERS, HQ_COMMAND_SCHEMAS } from '@/sim/group/hqCommands';
import { INVENTORY_COMMAND_HANDLERS, INVENTORY_COMMAND_SCHEMAS } from '@/sim/group/inventoryCommands';
import { RIVALS_COMMAND_HANDLERS, RIVALS_COMMAND_SCHEMAS } from '@/sim/rivals/commands';
import { BANNERS_COMMAND_HANDLERS, BANNERS_COMMAND_SCHEMAS } from '@/sim/banners/commands';
import { CURVA_COMMAND_HANDLERS, CURVA_COMMAND_SCHEMAS } from '@/sim/curva/commands';
import { CLUB_COMMAND_HANDLERS, CLUB_COMMAND_SCHEMAS } from '@/sim/club/commands';
import { DEALINGS_COMMAND_HANDLERS, DEALINGS_COMMAND_SCHEMAS } from '@/sim/economy/dealingsCommands';
import { MOVEMENT_COMMAND_HANDLERS, MOVEMENT_COMMAND_SCHEMAS } from '@/sim/movement/commands';
import { LAW_COMMAND_HANDLERS, LAW_COMMAND_SCHEMAS } from '@/sim/law/commands';
import { ACCOUNTS_COMMAND_HANDLERS, ACCOUNTS_COMMAND_SCHEMAS } from '@/sim/economy/accountsCommands';
import { PURSE_COMMAND_HANDLERS, PURSE_COMMAND_SCHEMAS } from '@/sim/economy/purseCommands';
import { VENTURES_COMMAND_HANDLERS, VENTURES_COMMAND_SCHEMAS } from '@/sim/ventures/commands';
import { MERCH_COMMAND_HANDLERS, MERCH_COMMAND_SCHEMAS } from '@/sim/economy/merchCommands';
import { MEDIA_COMMAND_HANDLERS, MEDIA_COMMAND_SCHEMAS } from '@/sim/media/commands';
import { TRIPS_COMMAND_HANDLERS, TRIPS_COMMAND_SCHEMAS } from '@/sim/trips/plan';

export const markMessageReadSchema = z.object({
  type: z.literal('markMessageRead'),
  messageId: z.string().min(1),
});

export const updateSettingsSchema = z.object({
  type: z.literal('updateSettings'),
  settings: z.object({
    interrupts: z.partialRecord(z.enum(INTERRUPT_REASONS), z.boolean()).optional(),
    autosave: autosaveFrequencySchema.optional(),
  }),
});

export const commandSchema = z.discriminatedUnion('type', [
  markMessageReadSchema,
  updateSettingsSchema,
  ...CAREER_COMMAND_SCHEMAS,
  ...GOALS_COMMAND_SCHEMAS,
  ...GROUP_COMMAND_SCHEMAS,
  ...EVENT_COMMAND_SCHEMAS,
  ...FOOTBALL_COMMAND_SCHEMAS,
  ...SUPPORT_COMMAND_SCHEMAS,
  ...INVENTORY_COMMAND_SCHEMAS,
  ...EQUIPMENT_COMMAND_SCHEMAS,
  ...MERCH_COMMAND_SCHEMAS,
  ...ACCOUNTS_COMMAND_SCHEMAS,
  ...PURSE_COMMAND_SCHEMAS,
  ...HQ_COMMAND_SCHEMAS,
  ...TRIPS_COMMAND_SCHEMAS,
  ...RIVALS_COMMAND_SCHEMAS,
  ...CURVA_COMMAND_SCHEMAS,
  ...BANNERS_COMMAND_SCHEMAS,
  ...CLUB_COMMAND_SCHEMAS,
  ...MOVEMENT_COMMAND_SCHEMAS,
  ...DEALINGS_COMMAND_SCHEMAS,
  ...MEDIA_COMMAND_SCHEMAS,
  ...LAW_COMMAND_SCHEMAS,
  ...VENTURES_COMMAND_SCHEMAS,
]);

export type Command = z.infer<typeof commandSchema>;
export type CommandType = Command['type'];

export type CommandResult = { ok: true } | { ok: false; errorKey: string; details?: string };

type CommandHandlers = {
  [K in CommandType]: (ctx: SimContext, cmd: Extract<Command, { type: K }>) => CommandResult;
};

export const COMMAND_HANDLERS: CommandHandlers = {
  markMessageRead(ctx, cmd) {
    const message = ctx.world.inbox.find((m) => m.id === cmd.messageId);
    if (!message) return { ok: false, errorKey: 'error.command.messageNotFound' };
    message.read = true;
    return { ok: true };
  },
  updateSettings(ctx, cmd) {
    const { settings } = ctx.world;
    const { interrupts, autosave } = cmd.settings;
    if (interrupts) {
      for (const reason of INTERRUPT_REASONS) {
        const value = interrupts[reason];
        if (value !== undefined) settings.interrupts[reason] = value;
      }
    }
    if (autosave) settings.autosave = autosave;
    return { ok: true };
  },
  ...CAREER_COMMAND_HANDLERS,
  ...GOALS_COMMAND_HANDLERS,
  ...GROUP_COMMAND_HANDLERS,
  ...EVENT_COMMAND_HANDLERS,
  ...FOOTBALL_COMMAND_HANDLERS,
  ...SUPPORT_COMMAND_HANDLERS,
  ...INVENTORY_COMMAND_HANDLERS,
  ...EQUIPMENT_COMMAND_HANDLERS,
  ...MERCH_COMMAND_HANDLERS,
  ...ACCOUNTS_COMMAND_HANDLERS,
  ...PURSE_COMMAND_HANDLERS,
  ...HQ_COMMAND_HANDLERS,
  ...TRIPS_COMMAND_HANDLERS,
  ...RIVALS_COMMAND_HANDLERS,
  ...CURVA_COMMAND_HANDLERS,
  ...BANNERS_COMMAND_HANDLERS,
  ...CLUB_COMMAND_HANDLERS,
  ...MOVEMENT_COMMAND_HANDLERS,
  ...DEALINGS_COMMAND_HANDLERS,
  ...MEDIA_COMMAND_HANDLERS,
  ...LAW_COMMAND_HANDLERS,
  ...VENTURES_COMMAND_HANDLERS,
};

/** Validates an untrusted command and runs it. */
export function executeCommand(ctx: SimContext, input: unknown): CommandResult {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errorKey: 'error.command.invalid', details: parsed.error.message };
  }
  const cmd = parsed.data;
  const handler = COMMAND_HANDLERS[cmd.type] as (ctx: SimContext, cmd: Command) => CommandResult;
  return handler(ctx, cmd);
}
