import { z } from 'zod';
import { idSchema } from './common';

/**
 * Matchday content (sez. 16.1, 20): chant library, choreography catalogue and the
 * banner text filter. Files: src/data/content/{chants,choreographies,banner-filter}.json.
 *
 * ADDING CONTENT NEEDS NO CODE: append entries to the arrays and add the texts.
 *
 * TEXT KEY CONVENTION (it.json first, en.json with the same keys):
 *   chant.<id>.name              display name of the chant (all chants, "offensive" included:
 *                                there it is only the category label, never a text)
 *   chant.<id>.text              the original lyrics (what the curva sings). Required for every
 *                                chant whose category is "standard"; MUST NOT exist for category
 *                                "offensive" (sez. 3: labels only, no text). Short, original, no
 *                                known melodies or songs. May be a variant group.
 *   choreography.<id>.name
 *   choreography.<id>.description   one or two sentences: what the curva shows
 *   choreography.material.<id>      name of a material used by a choreography
 * Chronicle lines mention a chant through its name ({chant} = chant.<id>.name).
 * Ids are kebab-case and stable (saves reference them: knowledge, plans).
 */

/* -------------------------------------------------------------------- chants */

/** sez. 20.2: sostegno, contro gli avversari, protesta verso la societa, ricordo, storico del gruppo. */
export const CHANT_TYPES = ['support', 'against', 'protest', 'memory', 'historic'] as const;
export type ChantType = (typeof CHANT_TYPES)[number];

/** "offensive" is a category label with a sanction risk (sez. 3), never a text. */
export const CHANT_CATEGORIES = ['standard', 'offensive'] as const;

/**
 * Example:
 * { "id": "never-alone", "type": "support", "category": "standard", "difficulty": 4,
 *   "energy": 8, "durationMinutes": 3, "itEffect": 0.35, "initialKnowledge": 80 }
 */
export const chantDefSchema = z
  .object({
    id: idSchema,
    type: z.enum(CHANT_TYPES),
    category: z.enum(CHANT_CATEGORIES).default('standard'),
    /** 1-20: compared with the mean of Voice and Chant knowledge of the present members. */
    difficulty: z.number().int().min(1).max(20),
    /** Curva energy spent when the chant is launched live (0-100 scale). */
    energy: z.number().min(0).max(100),
    /** Length in match minutes (pacing of the live effect). */
    durationMinutes: z.number().int().min(1).max(10),
    /** 0-1: share of the balance matchday.chants.maxLevelBoost barometer boost, and weight in the setlist bonus. */
    itEffect: z.number().min(0).max(1),
    /** 0-100: how well the curva knows it at the start of a career (a new chant is learned with use). */
    initialKnowledge: z.number().min(0).max(100).default(0),
    /** Offensive chants only: chance (0-1) of a club sanction each time it is sung. */
    sanctionRisk: z.number().min(0).max(1).default(0),
  })
  .superRefine((c, ctx) => {
    if (c.category === 'offensive' && c.sanctionRisk <= 0)
      ctx.addIssue({ code: 'custom', path: ['sanctionRisk'], message: 'An offensive chant needs a sanction risk' });
    if (c.category === 'standard' && c.sanctionRisk > 0)
      ctx.addIssue({ code: 'custom', path: ['sanctionRisk'], message: 'Only offensive chants carry a sanction risk' });
  });

export const chantsFileSchema = z.object({ chants: z.array(chantDefSchema) }).superRefine((f, ctx) => {
  const ids = new Set<string>();
  f.chants.forEach((c, i) => {
    if (ids.has(c.id)) ctx.addIssue({ code: 'custom', path: ['chants', i, 'id'], message: 'Duplicate chant id' });
    ids.add(c.id);
  });
});

export type ChantDef = z.infer<typeof chantDefSchema>;
export type ChantsFile = z.infer<typeof chantsFileSchema>;

/* ------------------------------------------------------------ choreographies */

/** sez. 20.1 types. */
export const CHOREOGRAPHY_KINDS = [
  'mosaic',
  'flags',
  'tarp',
  'giantBanner',
  'scarves',
  'bigFlags',
  'colouredSmoke',
  'multiLevel',
] as const;
export type ChoreographyKind = (typeof CHOREOGRAPHY_KINDS)[number];

/** Who must approve it: nobody, the club, the questura, both. */
export const AUTHORIZATIONS = ['none', 'club', 'questura', 'both'] as const;
export type Authorization = (typeof AUTHORIZATIONS)[number];

/**
 * Example:
 * { "id": "card-mosaic", "kind": "mosaic", "cost": 900, "materials": [{ "id": "cards", "qty": 600 }],
 *   "people": 40, "prepDays": 10, "authorization": "club",
 *   "weatherSensitivity": { "wind": 0.3, "rain": 0.7 }, "quality": 0.8, "itImpact": 0.7,
 *   "reputationImpact": 4 }
 */
export const choreographyDefSchema = z.object({
  id: idSchema,
  kind: z.enum(CHOREOGRAPHY_KINDS),
  /** Euro, paid from the group treasury when the match starts. */
  cost: z.number().int().min(0),
  /** What it is made of (names: choreography.material.<id>). Bought with `cost`. */
  materials: z.array(z.object({ id: idSchema, qty: z.number().int().min(1) })).default([]),
  /** People needed to stage it. Fewer present = lower success chance and quality. */
  people: z.number().int().min(1),
  /** Days between choosing it in the plan and the match. Less = unprepared. */
  prepDays: z.number().int().min(0),
  authorization: z.enum(AUTHORIZATIONS).default('none'),
  /** 0-1 each; M8 weather system feeds the severity, 0 until then. */
  weatherSensitivity: z.object({ wind: z.number().min(0).max(1), rain: z.number().min(0).max(1) }).default({
    wind: 0,
    rain: 0,
  }),
  /** 0-1: expected quality when everything goes right. */
  quality: z.number().min(0).max(1),
  /** 0-1: weight on the IT choreography term (sez. 16.4) at full quality. */
  itImpact: z.number().min(0).max(1),
  /** Group reputation points on success (scaled down on partial). */
  reputationImpact: z.number().min(0).max(20),
  /** Illegal items (coloured smoke): sanction risk and heat, no real-world information. */
  illegal: z.boolean().default(false),
  /**
   * Reserved for the future choreography editor (sez. 20.1): which parts the player
   * will be able to customize. Plans already store the custom fields (design, colours, text).
   */
  customizable: z.object({ design: z.boolean(), colours: z.boolean(), text: z.boolean() }).default({
    design: false,
    colours: false,
    text: false,
  }),
});

export const choreographiesFileSchema = z
  .object({ choreographies: z.array(choreographyDefSchema) })
  .superRefine((f, ctx) => {
    const ids = new Set<string>();
    f.choreographies.forEach((c, i) => {
      if (ids.has(c.id))
        ctx.addIssue({ code: 'custom', path: ['choreographies', i, 'id'], message: 'Duplicate choreography id' });
      ids.add(c.id);
    });
  });

export type ChoreographyDef = z.infer<typeof choreographyDefSchema>;
export type ChoreographiesFile = z.infer<typeof choreographiesFileSchema>;

/* -------------------------------------------------------------- banner filter */

export const FILTER_CATEGORIES = ['vulgar', 'insult', 'discriminatory'] as const;
export type FilterCategory = (typeof FILTER_CATEGORIES)[number];

/**
 * Free-text banners are checked against this list (src/data/content/banner-filter.json).
 * Text is normalized first (lowercase, accents removed, look-alike digits and symbols
 * mapped to letters, separators dropped, repeated letters collapsed); `stem` is written
 * in that normal form (lowercase ASCII letters only). wholeWord: match only a full word
 * (use it for short stems that live inside harmless words).
 */
export const filterEntrySchema = z.object({
  category: z.enum(FILTER_CATEGORIES),
  stem: z.string().regex(/^[a-z]{3,}$/, 'Expected lowercase ASCII letters (3+)'),
  wholeWord: z.boolean().default(false),
});

export const bannerFilterFileSchema = z.object({ entries: z.array(filterEntrySchema).min(1) });

export type FilterEntry = z.infer<typeof filterEntrySchema>;
export type BannerFilterFile = z.infer<typeof bannerFilterFileSchema>;
