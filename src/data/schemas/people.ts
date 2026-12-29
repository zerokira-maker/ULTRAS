import { z } from 'zod';

/**
 * Shared vocabulary of people (members and protagonist, sez. 10 and 14.1).
 * The key lists are code (the simulation reads them by name); labels are i18n:
 *   attribute.<key>   (e.g. attribute.voice)
 *   ideology.axis.<axis>
 * Every JSON that references an attribute/stat key is validated against these enums.
 */

/** Visible attributes, 1-20 (sez. 10). Grouped as in the profile screen. */
export const ATTRIBUTE_GROUPS = {
  support: ['voice', 'stamina', 'rhythm', 'flagWaving', 'craft', 'creativity', 'chantKnowledge'],
  mental: [
    'passion',
    'loyalty',
    'courage',
    'discipline',
    'determination',
    'composure',
    'aggression',
    'temperament',
    'leadership',
    'charisma',
    'ambition',
  ],
  physical: ['physique', 'pace', 'fitness'],
  social: [
    'organization',
    'negotiation',
    'communication',
    'sociability',
    'contacts',
    'moneyManagement',
    'technology',
    'discretion',
  ],
} as const;

export const ATTRIBUTE_KEYS = [
  ...ATTRIBUTE_GROUPS.support,
  ...ATTRIBUTE_GROUPS.mental,
  ...ATTRIBUTE_GROUPS.physical,
  ...ATTRIBUTE_GROUPS.social,
] as const;
export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];

/** Hidden attributes, 1-20: revealed over time (knowledge model arrives in M3). */
export const HIDDEN_KEYS = [
  'honesty',
  'reliability',
  'informantRisk',
  'consistency',
  'pressureResistance',
] as const;
export type HiddenKey = (typeof HIDDEN_KEYS)[number];

export type AnyAttributeKey = AttributeKey | HiddenKey;
export const ANY_ATTRIBUTE_KEYS = [...ATTRIBUTE_KEYS, ...HIDDEN_KEYS] as const;

export const attributeKeySchema = z.enum(ATTRIBUTE_KEYS);
export const anyAttributeKeySchema = z.enum(ANY_ATTRIBUTE_KEYS);

/**
 * Mutable status values (effects can change them). All 0-100 except where noted.
 * partnerSatisfaction, familyPressure and jobStanding exist only on the protagonist.
 */
export const STAT_KEYS = [
  'respect',
  'morale',
  'heat',
  'condition',
  'availability',
  'partnerSatisfaction',
  'familyPressure',
  'jobStanding',
] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export const statKeySchema = z.enum(STAT_KEYS);

/** Read-only values that conditions can test, on top of STAT_KEYS. */
export const DERIVED_STAT_KEYS = [
  'personalMoney',
  'treasury',
  'age',
  'level',
  'daysInGroup',
  'curvaMatchesSeason',
  'hubVisitsSeason',
  'attendanceSeason',
  'attendanceCareer',
  'groupRespect',
  'groupCohesion',
  /** Members of his group, those without a card of their own included. */
  'groupPeople',
  'legalFund',
  'tasksCompleted',
  'tasksFailed',
] as const;
export const CONDITION_STAT_KEYS = [...STAT_KEYS, ...DERIVED_STAT_KEYS] as const;
export type ConditionStatKey = (typeof CONDITION_STAT_KEYS)[number];
export const conditionStatKeySchema = z.enum(CONDITION_STAT_KEYS);

export const GENDERS = ['m', 'f'] as const;
export type Gender = (typeof GENDERS)[number];
export const genderSchema = z.enum(GENDERS);

/** sez. 14.1: five-value axis + intensity 0-100. Code name `ideology`, not `politics`. */
export const IDEOLOGY_AXES = ['far_left', 'left', 'apolitical', 'right', 'far_right'] as const;
export type IdeologyAxis = (typeof IDEOLOGY_AXES)[number];
export const ideologySchema = z.object({
  axis: z.enum(IDEOLOGY_AXES),
  intensity: z.number().int().min(0).max(100),
});
export type Ideology = z.infer<typeof ideologySchema>;

/** NPC life events (sez. 10 "eventi di vita", sim/members/life.ts). Labels: lifeEvent.<kind>. */
export const LIFE_EVENT_KINDS = ['workAway', 'marriage', 'child', 'illness'] as const;
export type LifeEventKind = (typeof LIFE_EVENT_KINDS)[number];

/** Relation labels (sez. 11). Labels: relationLabel.<label>. */
export const RELATION_LABELS = ['friendship', 'rivalry', 'mentor', 'grudge'] as const;
export type RelationLabel = (typeof RELATION_LABELS)[number];

/** Match slots used for job/study availability (sez. 9.3). */
export const MATCH_SLOTS = ['weekend', 'midweekEvening', 'midweekDay'] as const;
export type MatchSlot = (typeof MATCH_SLOTS)[number];

export const RISK_HINTS = ['low', 'medium', 'high'] as const;
export type RiskHint = (typeof RISK_HINTS)[number];
export const riskHintSchema = z.enum(RISK_HINTS);
