/**
 * "Gioca" (sez. 16.2): the followed club's match played live, minute by minute.
 * State in world.liveMatch (LiveMatchState, saved with the game). Commands,
 * validated by zod in core/commands.ts; errors are i18n keys error.football.live.*:
 *
 *   { type: 'startLiveMatch', matchId }              followed-club match dated today, unplayed
 *                                                    (idempotent for the match already live)
 *   { type: 'advanceLiveMatch', minutes?, untilWeight? }
 *        minutes      max minutes (or shoot-out kicks) to simulate; default 1, or the
 *                     whole match when untilWeight is set
 *        untilWeight  stop right after an event of at least this weight (0-3)
 *   { type: 'finishLiveMatch' }                      simulate the rest ("Simula" from here)
 *
 * When the match reaches full time it is recorded (result, scorers, report with
 * played = true), world.liveMatch goes back to null and football:matchPlayed is
 * emitted. If the day ends with a live match still running, the football system
 * finishes it (day.ts finishPendingLiveMatch). Read it with liveViews.ts.
 *
 * Curva panel (M4b): the curvaAction command lives in sim/support/commands.ts (it calls
 * performPanelAction on world.liveMatch.panel); events are curvaAction / curvaIncident.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { finaleBefore } from '@/sim/ventures/rules';
import { engineConfig, isFollowedMatch, liveSetupFor, recordLiveMatch } from './day';
import { advanceLiveMatch, createLiveMatch, isFinished, runToEnd } from './liveEngine';
import type { EventWeight } from './liveTypes';
import { findMatch } from './state';

export const startLiveMatchSchema = z.object({
  type: z.literal('startLiveMatch'),
  matchId: z.string().min(1),
});
export const advanceLiveMatchSchema = z.object({
  type: z.literal('advanceLiveMatch'),
  minutes: z.number().int().min(1).max(200).optional(),
  untilWeight: z.number().int().min(0).max(3).optional(),
});
export const finishLiveMatchSchema = z.object({ type: z.literal('finishLiveMatch') });

export const FOOTBALL_COMMAND_SCHEMAS = [
  startLiveMatchSchema,
  advanceLiveMatchSchema,
  finishLiveMatchSchema,
] as const;

const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.football.live.${key}` });

export function startLiveMatch(ctx: SimContext, matchId: string): CommandResult {
  const { world, data } = ctx;
  if (world.liveMatch) return world.liveMatch.matchId === matchId ? { ok: true } : fail('alreadyLive');
  const loc = findMatch(world, matchId);
  if (!loc) return fail('notFound');
  if (loc.match.result !== null) return fail('alreadyPlayed');
  if (!isFollowedMatch(world, loc.match)) return fail('notFollowed');
  if (loc.match.date !== world.date) return fail('notToday');
  // The finale of his story is played on the way to this match: it comes first.
  if (finaleBefore(world) === matchId) return fail('finaleFirst');
  world.liveMatch = createLiveMatch(engineConfig(data), liveSetupFor(world, data, loc, true));
  return { ok: true };
}

/** Records the finished live match and clears world.liveMatch. */
function completeLiveMatch(ctx: SimContext): void {
  const { world, data } = ctx;
  const s = world.liveMatch;
  if (!s || !isFinished(s)) return;
  world.liveMatch = null;
  const loc = findMatch(world, s.matchId);
  if (!loc || loc.match.result !== null) return;
  recordLiveMatch(world, data, ctx.rng, loc, s, true);
  ctx.bus.emit('football:matchPlayed', {
    matchId: loc.match.id,
    kind: loc.kind,
    competitionId: loc.competitionId,
  });
}

export function advanceLive(
  ctx: SimContext,
  minutes: number | undefined,
  untilWeight: EventWeight | undefined,
): CommandResult {
  const s = ctx.world.liveMatch;
  if (!s) return fail('noLiveMatch');
  const max = minutes ?? (untilWeight !== undefined ? Number.POSITIVE_INFINITY : 1);
  advanceLiveMatch(
    engineConfig(ctx.data),
    s,
    untilWeight === undefined ? { minutes: max } : { minutes: max, untilWeight },
  );
  completeLiveMatch(ctx);
  return { ok: true };
}

export function finishLive(ctx: SimContext): CommandResult {
  const s = ctx.world.liveMatch;
  if (!s) return fail('noLiveMatch');
  runToEnd(engineConfig(ctx.data), s);
  completeLiveMatch(ctx);
  return { ok: true };
}

export const FOOTBALL_COMMAND_HANDLERS = {
  startLiveMatch(ctx: SimContext, cmd: z.infer<typeof startLiveMatchSchema>): CommandResult {
    return startLiveMatch(ctx, cmd.matchId);
  },
  advanceLiveMatch(ctx: SimContext, cmd: z.infer<typeof advanceLiveMatchSchema>): CommandResult {
    return advanceLive(ctx, cmd.minutes, cmd.untilWeight as EventWeight | undefined);
  },
  finishLiveMatch(ctx: SimContext): CommandResult {
    return finishLive(ctx);
  },
};
