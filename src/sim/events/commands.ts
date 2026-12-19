/**
 * Event commands. resolveDecision: answer a decision message.
 *   { type: 'resolveDecision', messageId, choiceId }
 * Errors: error.events.decisionNotFound | alreadyResolved | unknownChoice | choiceUnavailable
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { resolveDecision } from './engine';

export const resolveDecisionSchema = z.object({
  type: z.literal('resolveDecision'),
  messageId: z.string().min(1),
  choiceId: z.string().min(1),
});

export const EVENT_COMMAND_SCHEMAS = [resolveDecisionSchema] as const;

export const EVENT_COMMAND_HANDLERS = {
  resolveDecision(ctx: SimContext, cmd: z.infer<typeof resolveDecisionSchema>): CommandResult {
    return resolveDecision(ctx, cmd.messageId, cmd.choiceId);
  },
};
