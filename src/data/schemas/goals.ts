import { z } from 'zod';
import { idSchema } from './common';
import {
  actorNameSchema,
  actorSelectorSchema,
  conditionSchema,
  effectSchema,
  type ActorSelector,
  type Condition,
  type Effect,
} from './events';
import { attributeKeySchema, conditionStatKeySchema, type AttributeKey, type ConditionStatKey } from './people';

/**
 * Goals (sez. 8.4): src/data/goals/*.json, each file `{ "goals": [GoalDef...] }`. No code is needed to add one.
 *
 * TEXT KEYS: goal.<id>.name (short, a title), goal.<id>.body (what it is about, said to the protagonist),
 * goal.<id>.reached and goal.<id>.failed (the message when it closes; may be variant groups).
 * Params: the ones of the events ({club} {group} {leader} {partner}..., one per actor), {target}, {min}
 * (measures trips and friends) and, for the measure `role`, {roleId} ("$t(role.{roleId}.name)").
 *
 * SCOPES
 *   first      first steps of who is not in a group yet: one at a time, by `order`; they start by themselves, cost nothing
 *   personal   proposed to the protagonist, who follows as many as balance goals.maxActive
 *   group      of his group: who decides depends on his level (sim/goals/groupGoals.ts)
 */
export const GOAL_SCOPES = ['first', 'personal', 'group'] as const;
export type GoalScope = (typeof GOAL_SCOPES)[number];

/** Numbers of a group a goal can be about. publicImage and heat included. */
export const GOAL_GROUP_STATS = ['respect', 'reputation', 'publicImage', 'cohesion', 'heat'] as const;
export type GoalGroupStat = (typeof GOAL_GROUP_STATS)[number];

/**
 * What a goal looks at (sim/goals/measures.ts). "Since" ones count from the day the goal starts; the others are the
 * number as it is now.
 *   matches        since: matches he was at, `where`
 *   streak         matches of the club in a row he was at, `where` (the best run since the start)
 *   missed         since: matches of the club he could have gone to and did not, `where`
 *   curvaMatches   matches in the curva this season
 *   hubVisits      evenings at the group's place (career: with this group)
 *   tasks          since: tasks closed well
 *   stat           a number of the protagonist (StatKey of the conditions)
 *   attribute      one of his attributes
 *   relation       with the actor
 *   contact        with whoever knows him best in the group
 *   friends        people of the group with a relation of at least `min`
 *   level          his career level
 *   role           1 once he holds the role the goal is about (chosen by the engine among those he can aim at)
 *   given          since: euro he gave to his group
 *   trouble        since: times he was stopped, arrested, reported or banned
 *   trips          since: away trips of the group that left, with at least `min` people
 *   awayPeople     since: people on its biggest trip
 *   choreographies since: choreographies of the group that came out well; derby: against a rival
 *   groupStat      a number of the group
 *   people         people in the group
 *   treasury / legalFund   euro in its funds
 *   followers      of its page
 *   merchSold      since: pieces sold
 *   fines          since: fines the club paid because of the curva
 *   support        since: average support index of the curva at home
 *   clubRelation   with the club
 */
export type GoalMeasure =
  | { type: 'matches' | 'streak' | 'missed'; where: 'home' | 'away' | 'any' }
  | { type: 'curvaMatches' | 'hubVisits' | 'tasks' | 'contact' | 'level' | 'role' | 'given' | 'trouble' }
  | { type: 'stat'; key: ConditionStatKey }
  | { type: 'attribute'; key: AttributeKey }
  | { type: 'relation'; actor: string }
  | { type: 'friends'; min: number }
  | { type: 'trips'; min: number }
  | { type: 'choreographies'; derby?: boolean | undefined }
  | { type: 'groupStat'; key: GoalGroupStat }
  | { type: 'awayPeople' | 'people' | 'treasury' | 'legalFund' | 'followers' | 'merchSold' | 'fines' | 'support' | 'clubRelation' };
export type GoalMeasureType = GoalMeasure['type'];

export const goalMeasureSchema: z.ZodType<GoalMeasure> = z.union([
  z.strictObject({ type: z.enum(['matches', 'streak', 'missed']), where: z.enum(['home', 'away', 'any']) }),
  z.strictObject({ type: z.enum(['curvaMatches', 'hubVisits', 'tasks', 'contact', 'level', 'role', 'given', 'trouble']) }),
  z.strictObject({ type: z.literal('stat'), key: conditionStatKeySchema }),
  z.strictObject({ type: z.literal('attribute'), key: attributeKeySchema }),
  z.strictObject({ type: z.literal('relation'), actor: actorNameSchema }),
  z.strictObject({ type: z.literal('friends'), min: z.number() }),
  z.strictObject({ type: z.literal('trips'), min: z.number().int().min(1) }),
  z.strictObject({ type: z.literal('choreographies'), derby: z.boolean().optional() }),
  z.strictObject({ type: z.literal('groupStat'), key: z.enum(GOAL_GROUP_STATS) }),
  z.strictObject({
    type: z.enum(['awayPeople', 'people', 'treasury', 'legalFund', 'followers', 'merchSold', 'fines', 'support', 'clubRelation']),
  }),
]);

/**
 * The number to get to, fixed when the goal is proposed.
 *   value   that number;   plus   added to the number of the day;   share   the number of the day times it
 * The last two are rounded to `step` and kept within min and max. A goal already reached, or that `max` puts below
 * the number of the day, is not proposed.
 */
export const goalTargetSchema = z
  .strictObject({
    value: z.number().optional(),
    plus: z.number().optional(),
    share: z.number().positive().optional(),
    step: z.number().positive().default(1),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .refine((t) => [t.value, t.plus, t.share].filter((x) => x !== undefined).length === 1, 'Exactly one of value, plus, share');
export type GoalTarget = z.infer<typeof goalTargetSchema>;

/**
 *   seasonEnd   last day of this season (0) or of the next one (1)
 *   days        that many days from the start
 *   monthEnd    last day of that month, the first one at least `notice` days away
 */
export const goalDueSchema = z.union([
  z.strictObject({ seasonEnd: z.number().int().min(0).max(1) }),
  z.strictObject({ days: z.number().int().min(14).max(730) }),
  z.strictObject({ monthEnd: z.number().int().min(1).max(12), notice: z.number().int().min(0).default(0) }),
]);
export type GoalDue = z.infer<typeof goalDueSchema>;

export const goalDefSchema = z
  .strictObject({
    id: idSchema,
    scope: z.enum(GOAL_SCOPES),
    /** Only `first`: which one comes before. */
    order: z.number().int().min(1).optional(),
    weight: z.number().positive().default(10),
    /** Season months in which it can be proposed (personal): one that needs the whole season is not proposed in March. */
    months: z.array(z.number().int().min(1).max(12)).min(1).optional(),
    conditions: z.array(conditionSchema).default([]),
    actors: z.record(actorNameSchema, actorSelectorSchema).default({}),
    /** Only measure `role`: which roles it can be about (default: all he can aim at). */
    roles: z.array(idSchema).min(1).optional(),
    measure: goalMeasureSchema,
    target: goalTargetSchema,
    /** atMost: to stay at or below the target. */
    direction: z.enum(['atLeast', 'atMost']).default('atLeast'),
    /**
     *   reach   over as soon as the target is reached;
     *   end     looked at on the last day: the number can go up and down;
     *   strict  over, badly, as soon as it goes past the target; good if it gets to the last day
     */
    mode: z.enum(['reach', 'end', 'strict']).default('reach'),
    due: goalDueSchema,
    /** Seasons before the same one is proposed again. */
    restSeasons: z.number().int().min(0).default(1),
    /** On top of the usual ones of balance goals.json. */
    reward: z.array(effectSchema).default([]),
    failure: z.array(effectSchema).default([]),
  })
  .superRefine((g, ctx) => {
    const issue = (message: string): void => ctx.addIssue({ code: 'custom', message });
    if ((g.scope === 'first') !== (g.order !== undefined)) issue('`order` is for the first steps, all of them');
    if (g.measure.type === 'relation' && !(g.measure.actor in g.actors)) issue(`Unknown actor "${g.measure.actor}"`);
    if (g.roles && g.measure.type !== 'role') issue('`roles` needs the measure role');
    if (g.scope === 'group' && Object.keys(g.actors).length > 0) issue('A goal of the group has no actors');
    if (g.mode === 'reach' && g.direction === 'atMost' && !['groupStat', 'stat'].includes(g.measure.type))
      issue('atMost needs mode end or strict');
  });

export interface GoalDef {
  id: string;
  scope: GoalScope;
  order?: number | undefined;
  weight: number;
  months?: number[] | undefined;
  conditions: Condition[];
  actors: Record<string, ActorSelector>;
  roles?: string[] | undefined;
  measure: GoalMeasure;
  target: GoalTarget;
  direction: 'atLeast' | 'atMost';
  mode: 'reach' | 'end' | 'strict';
  due: GoalDue;
  restSeasons: number;
  reward: Effect[];
  failure: Effect[];
}

export const goalsFileSchema = z.object({ goals: z.array(goalDefSchema) });

/** Measures of the group: what the protagonist does alone does not move them. */
export const GROUP_MEASURES: readonly GoalMeasureType[] = [
  'trips',
  'awayPeople',
  'choreographies',
  'groupStat',
  'people',
  'treasury',
  'legalFund',
  'followers',
  'merchSold',
  'fines',
  'support',
  'clubRelation',
];
/** Measures that need him at the stadium: with a DASPO or an injury the goal waits. */
export const STADIUM_MEASURES: readonly GoalMeasureType[] = ['matches', 'streak', 'missed', 'curvaMatches'];
