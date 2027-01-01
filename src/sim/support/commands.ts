/**
 * Matchday commands (M4b), spread into core/commands.ts:
 *
 *   { type: 'updateMatchdayPlan', matchId, patch }        plan.ts (the match plan)
 *   { type: 'setCarried', matchId, carried: { itemId: units } }   carried.ts (material brought, M5)
 *   { type: 'curvaAction', action, chantId?, text?, topic?, itemId? }   curva panel of the match being played live
 *        action  chant | choreography | flags | clap | silence | protest | answer | pyro | banner
 *        chantId library chant for 'chant' (default: next of the setlist)
 *        text, topic   'banner' only (filtered like a plan banner)
 *        itemId  'pyro' only: carried stack to light (default: first with units left)
 *        Who directs it does it; who can only propose it may be told no (sim/career/powers.ts).
 *   { type: 'curvaPace', pace }   push now, or save the breath: up to who leads the chants (stand.ts)
 *   { type: 'matchDeed', deed }   what he does himself in the stand (deeds.ts)
 *   Errors: error.matchday.panel.{absent|enough|unavailable|notPlaying|cooldown|noEnergy|noChoreography|
 *           alreadyLaunched|nothingToAnswer|noChant|forbidden|noPyro}, error.matchday.banner.*, error.football.live.noLiveMatch
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { BANNER_TOPICS, PACES, PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { DEEDS } from '@/data/schemas/powersBalance';
import { askChance, panelRight } from '@/sim/career/powers';
import { emit } from '@/sim/football/liveEngine';
import { atStadium, performDeed } from './deeds';
import { performPanelAction } from './panel';
import { MATCHDAY_COMMAND_HANDLERS, MATCHDAY_COMMAND_SCHEMAS } from './plan';
import { CARRIED_COMMAND_HANDLERS, setCarriedSchema } from './carried';

export const curvaActionSchema = z.object({
  type: z.literal('curvaAction'),
  action: z.enum(PANEL_ACTIONS),
  chantId: z.string().min(1).optional(),
  text: z.string().max(400).optional(),
  topic: z.enum(BANNER_TOPICS).optional(),
  /** 'pyro' only: stack to use (default: the first carried pyro stack with units left). */
  itemId: z.string().min(1).optional(),
});

export const matchDeedSchema = z.object({ type: z.literal('matchDeed'), deed: z.enum(DEEDS) });

export const curvaPaceSchema = z.object({ type: z.literal('curvaPace'), pace: z.enum(PACES).nullable() });

export const SUPPORT_COMMAND_SCHEMAS = [...MATCHDAY_COMMAND_SCHEMAS, curvaActionSchema, curvaPaceSchema, matchDeedSchema, setCarriedSchema] as const;

const NO_MATCH: CommandResult = { ok: false, errorKey: 'error.football.live.noLiveMatch' };

export const SUPPORT_COMMAND_HANDLERS = {
  ...MATCHDAY_COMMAND_HANDLERS,
  ...CARRIED_COMMAND_HANDLERS,
  curvaAction(ctx: SimContext, cmd: z.infer<typeof curvaActionSchema>): CommandResult {
    const { world, data } = ctx;
    const s = world.liveMatch;
    if (!s) return NO_MATCH;
    const right = panelRight(world, data, cmd.action);
    if (right === 'none') return { ok: false, errorKey: 'error.matchday.panel.forbidden' };
    // Who watches it on television orders nothing, whatever his role.
    if (!atStadium(world, data)) return { ok: false, errorKey: 'error.matchday.panel.absent' };
    return performPanelAction(
      world,
      data,
      s,
      { action: cmd.action, chantId: cmd.chantId, text: cmd.text, topic: cmd.topic, itemId: cmd.itemId },
      (e) => emit(s, e),
      right === 'ask' ? askChance(world, data, data.balance.powers.panel[cmd.action]) : undefined,
    );
  },
  curvaPace(ctx: SimContext, cmd: z.infer<typeof curvaPaceSchema>): CommandResult {
    const p = ctx.world.liveMatch?.panel;
    if (!p) return NO_MATCH;
    if (panelRight(ctx.world, ctx.data, 'chant') !== 'direct') return { ok: false, errorKey: 'error.matchday.panel.forbidden' };
    if (!atStadium(ctx.world, ctx.data)) return { ok: false, errorKey: 'error.matchday.panel.absent' };
    if (cmd.pace) p.pace = cmd.pace;
    else delete p.pace;
    return { ok: true };
  },
  matchDeed(ctx: SimContext, cmd: z.infer<typeof matchDeedSchema>): CommandResult {
    const s = ctx.world.liveMatch;
    return s ? performDeed(ctx.world, ctx.data, s, cmd.deed, (e) => emit(s, e)) : NO_MATCH;
  },
};
