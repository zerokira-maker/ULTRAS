/**
 * Commands on media and social (sez. 23). Rules: who.ts, posts.ts, statements.ts.
 *
 *   { type: 'publishPost', topic, tone }         who runs the page, or leads
 *   { type: 'issueStatement', subject, stance }  who speaks for the group
 *
 * Errors: error.media.<MEDIA_ERRORS>.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { POST_TONES, POST_TOPICS, STATEMENT_STANCES, STATEMENT_SUBJECTS } from '@/data/schemas/mediaBalance';
import type { Group } from '@/sim/group/types';
import { postBlock, publishPost, type Block } from './posts';
import { issueStatement, statementBlock } from './statements';
import { managedGroup, mediaErrorKey, spokenGroup, type MediaError } from './who';

export const publishPostSchema = z.object({
  type: z.literal('publishPost'),
  topic: z.enum(POST_TOPICS),
  tone: z.enum(POST_TONES),
});
export const issueStatementSchema = z.object({
  type: z.literal('issueStatement'),
  subject: z.enum(STATEMENT_SUBJECTS),
  stance: z.enum(STATEMENT_STANCES),
});

export const MEDIA_COMMAND_SCHEMAS = [publishPostSchema, issueStatementSchema] as const;

/** `act` for the group of who can, unless something blocks it. */
function run(
  who: Group | MediaError,
  block: (g: Group) => Block | null,
  act: (g: Group) => void,
): CommandResult {
  const error = typeof who === 'string' ? who : block(who)?.error;
  if (error) return { ok: false, errorKey: mediaErrorKey(error) };
  act(who as Group);
  return { ok: true };
}

export const MEDIA_COMMAND_HANDLERS = {
  publishPost: (ctx: SimContext, cmd: z.infer<typeof publishPostSchema>): CommandResult =>
    run(
      managedGroup(ctx.world, ctx.data),
      (g) => postBlock(ctx.world, ctx.data, g, cmd.topic),
      (g) => publishPost(ctx, g, ctx.world.protagonistId, cmd.topic, cmd.tone),
    ),
  issueStatement: (ctx: SimContext, cmd: z.infer<typeof issueStatementSchema>): CommandResult =>
    run(
      spokenGroup(ctx.world, ctx.data),
      (g) => statementBlock(ctx.world, ctx.data, g, cmd.subject),
      (g) => issueStatement(ctx, g, ctx.world.protagonistId, cmd.subject, cmd.stance),
    ),
};
