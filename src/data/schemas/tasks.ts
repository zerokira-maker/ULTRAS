import { z } from 'zod';
import { idSchema } from './common';
import { attributeKeySchema, riskHintSchema } from './people';
import { attributeCheckSchema, choiceIdSchema, conditionSchema, effectSchema, textKeySchema } from './events';

/**
 * Tasks (compiti, sez. 9.1): src/data/tasks/*.json, each file `{ "tasks": [TaskDef...] }`.
 *
 * Flow: the career system assigns a task (random draw among eligible ones) ->
 * inbox message (kind 'task') + agenda 'deadline' on the due date -> the protagonist
 * picks an approach (command chooseTaskApproach) -> on the due date the approach's
 * attribute check decides success/failure, its effects apply and `practice` xp
 * makes the attributes grow. No approach by the due date = `ignored` effects
 * (default: balance career.tasks.ignoredPenalty).
 *
 * TEXT KEYS (defaults):
 *   task.<id>.title / task.<id>.body             assignment message (also the agenda label)
 *   task.<id>.approach.<approachId>               approach label
 *   task.<id>.success.title / .body               outcome message
 *   task.<id>.failure.title / .body
 *   task.common.ignored.title / .body             shared (override with ignoredKey)
 * Bound params: as events, plus {supervisor} / {supervisor_g} (who assigned it) and {due} (date).
 *
 * EXAMPLE: see src/data/tasks/career-basics.json.
 */
export const taskApproachSchema = z.object({
  id: choiceIdSchema,
  textKey: textKeySchema.optional(),
  riskHint: riskHintSchema.optional(),
  /** Personal money spent when the approach is chosen. */
  cost: z.number().int().min(0).default(0),
  requires: z.array(conditionSchema).default([]),
  check: attributeCheckSchema,
  /** Extra xp per attribute on resolution (the check attributes always get balance check.practiceXp). */
  practice: z.partialRecord(attributeKeySchema, z.number().positive()).default({}),
  success: z.array(effectSchema).default([]),
  failure: z.array(effectSchema).default([]),
});

export const taskDefSchema = z
  .object({
    id: idSchema,
    /** Protagonist level range (0-5). */
    minLevel: z.number().int().min(0).max(5).default(0),
    maxLevel: z.number().int().min(0).max(5).default(5),
    /** Protagonist must hold one of these roles (empty = any). */
    roles: z.array(idSchema).default([]),
    conditions: z.array(conditionSchema).default([]),
    weight: z.number().positive().default(10),
    /** Who assigns it: supervisor of the protagonist's role, the leader, or the best contact (level 0). */
    assigner: z.enum(['supervisor', 'leader', 'contact']).default('supervisor'),
    durationDays: z
      .object({ min: z.number().int().min(1), max: z.number().int().min(1) })
      .refine((d) => d.max >= d.min, { message: 'max must be >= min' }),
    /**
     * Due this many days before the next match (0 = match day) instead of a random
     * day; drawn only when that date falls within durationDays.
     */
    dueBeforeMatch: z.number().int().min(0).optional(),
    repeatable: z.boolean().default(true),
    cooldownDays: z.number().int().min(0).default(30),
    important: z.boolean().default(true),
    titleKey: textKeySchema.optional(),
    bodyKey: textKeySchema.optional(),
    successKey: textKeySchema.optional(),
    failureKey: textKeySchema.optional(),
    ignoredKey: textKeySchema.optional(),
    approaches: z.array(taskApproachSchema).min(1),
    /** Replaces the default ignored penalty. */
    ignored: z.array(effectSchema).optional(),
  })
  .superRefine((t, ctx) => {
    if (t.maxLevel < t.minLevel)
      ctx.addIssue({ code: 'custom', path: ['maxLevel'], message: 'maxLevel < minLevel' });
    const ids = new Set<string>();
    t.approaches.forEach((a, i) => {
      if (ids.has(a.id))
        ctx.addIssue({ code: 'custom', path: ['approaches', i, 'id'], message: 'Duplicate approach id' });
      ids.add(a.id);
    });
  });

export const tasksFileSchema = z.object({ tasks: z.array(taskDefSchema) });

export type TaskApproach = z.infer<typeof taskApproachSchema>;
export type TaskDef = z.infer<typeof taskDefSchema>;
export type TasksFile = z.infer<typeof tasksFileSchema>;
