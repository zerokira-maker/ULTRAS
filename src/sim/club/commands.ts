/**
 * Commands on the club (sez. 15). Rules: who.ts, requests.ts, campaign.ts, closure.ts.
 *
 *   { type: 'askClub', kind }            a request to the SLO, the answer comes after some days
 *   { type: 'talkToSlo' }                a frank word, at once
 *   { type: 'startCampaign', target } { type: 'endCampaign' } { type: 'picketClub' }   the leader
 *   { type: 'chooseClosure', choice }    the leader, until the day before the match
 *
 * Errors: error.club.<CLUB_ERRORS>. Outcomes arrive in the inbox (clubMsg.*).
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { CAMPAIGN_TARGETS, REQUEST_KINDS } from '@/data/schemas/clubBalance';
import type { Group } from '@/sim/group/types';
import { campaignBlock, endBlock, endCampaign, openCampaign, picket, picketBlock } from './campaign';
import { chooseClosure, closureBlock } from './closure';
import { openRequest, requestBlock, talk, talkBlock } from './requests';
import { clubErrorKey, leaderOf, speakerOf, type ClubError } from './who';

export const askClubSchema = z.object({ type: z.literal('askClub'), kind: z.enum(REQUEST_KINDS) });
export const talkToSloSchema = z.object({ type: z.literal('talkToSlo') });
export const startCampaignSchema = z.object({ type: z.literal('startCampaign'), target: z.enum(CAMPAIGN_TARGETS) });
export const endCampaignSchema = z.object({ type: z.literal('endCampaign') });
export const picketClubSchema = z.object({ type: z.literal('picketClub') });
export const chooseClosureSchema = z.object({ type: z.literal('chooseClosure'), choice: z.enum(['outside', 'home']) });

export const CLUB_COMMAND_SCHEMAS = [
  askClubSchema,
  talkToSloSchema,
  startCampaignSchema,
  endCampaignSchema,
  picketClubSchema,
  chooseClosureSchema,
] as const;

/** `act` for the group of who can, unless something blocks it. */
function run(who: Group | ClubError, block: (g: Group) => ClubError | null, act: (g: Group) => void): CommandResult {
  const error = typeof who === 'string' ? who : block(who);
  if (error) return { ok: false, errorKey: clubErrorKey(error) };
  act(who as Group);
  return { ok: true };
}

export const CLUB_COMMAND_HANDLERS = {
  askClub: (ctx: SimContext, cmd: z.infer<typeof askClubSchema>): CommandResult =>
    run(
      speakerOf(ctx.world, ctx.data),
      (g) => requestBlock(ctx.world, g.id, cmd.kind),
      (g) => openRequest(ctx, g.id, ctx.world.protagonistId, cmd.kind),
    ),
  talkToSlo: (ctx: SimContext): CommandResult =>
    run(
      speakerOf(ctx.world, ctx.data),
      (g) => talkBlock(ctx.world, ctx.data, g.id),
      (g) => talk(ctx, g.id, ctx.world.protagonistId),
    ),
  startCampaign: (ctx: SimContext, cmd: z.infer<typeof startCampaignSchema>): CommandResult =>
    run(
      leaderOf(ctx.world, ctx.data),
      () => campaignBlock(ctx.world, ctx.data),
      (g) => openCampaign(ctx, g, ctx.world.protagonistId, cmd.target),
    ),
  endCampaign: (ctx: SimContext): CommandResult =>
    run(
      leaderOf(ctx.world, ctx.data),
      (g) => endBlock(ctx.world, g.id),
      () => endCampaign(ctx),
    ),
  picketClub: (ctx: SimContext): CommandResult =>
    run(
      leaderOf(ctx.world, ctx.data),
      (g) => picketBlock(ctx.world, g.id),
      (g) => picket(ctx, g),
    ),
  chooseClosure: (ctx: SimContext, cmd: z.infer<typeof chooseClosureSchema>): CommandResult =>
    run(
      leaderOf(ctx.world, ctx.data),
      () => closureBlock(ctx.world),
      () => chooseClosure(ctx, cmd.choice),
    ),
};
