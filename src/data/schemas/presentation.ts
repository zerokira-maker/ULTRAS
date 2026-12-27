import { z } from 'zod';
import { CHANT_TYPES, CHOREOGRAPHY_KINDS } from './matchday';
import { POSITIONS } from './footballBalance';

/**
 * Schemas of src/data/presentation/*.json: how the match is staged on the 2D pitch (sez. 16.5).
 * Presentation only: nothing here is read by the simulation and nothing is saved.
 * Metres and seconds of the pitch, unless a comment says otherwise. `ticks` = 1/60 s of playback at 1x.
 */

const positive = z.number().positive();
const min0 = z.number().min(0);
const share = z.number().min(0).max(1);
const ticks = z.number().int().min(1);

/* -------------------------------------------------------------- formations */

export const FORMATION_IDS = ['4-3-3', '4-4-2', '4-2-3-1'] as const;
export type FormationId = (typeof FORMATION_IDS)[number];

const slotSchema = z.object({
  position: z.enum(POSITIONS),
  /** Shirt number, by role. */
  number: z.number().int().min(1).max(99),
  /** Own half, attacking right; index 0 = goalkeeper. */
  x: z.number().min(0).max(52.5),
  y: z.number().min(0).max(68),
});
export type FormationSlot = z.infer<typeof slotSchema>;

export const formationsSchema = z.object({
  formations: z.record(z.enum(FORMATION_IDS), z.array(slotSchema).length(11)).superRefine((all, ctx) => {
    for (const [id, slots] of Object.entries(all)) {
      if (slots[0]?.position !== 'GK' || slots.slice(1).some((s) => s.position === 'GK'))
        ctx.addIssue({ code: 'custom', path: [id], message: 'The first slot, and only that one, is the goalkeeper' });
      if (new Set(slots.map((s) => s.number)).size !== slots.length)
        ctx.addIssue({ code: 'custom', path: [id], message: 'Shirt numbers must differ' });
    }
  }),
  /** Shirt numbers of the footballers who have no place in the eleven, in squad order. */
  benchNumbers: z.array(z.number().int().min(1).max(99)).min(1),
});
export type Formations = z.infer<typeof formationsSchema>;

/* ----------------------------------------------------------------- phrases */

/** Where a shot starts from: outside the box, its edge, inside, a step from the goal, a tight angle. */
export const SHOT_ORIGINS = ['far', 'edge', 'box', 'close', 'side'] as const;
export type ShotOrigin = (typeof SHOT_ORIGINS)[number];

const shotPhraseSchema = z.object({
  from: z.enum(SHOT_ORIGINS).optional(),
  /**
   * How it ends. off: over (the bar), stand (far over it), wide, veryWide. blocked: near (the shooter), line.
   * saved: hold, parry, fingertips, punch. woodwork: in (back into play), out. goal: any, corner, low, centre.
   */
  end: z.enum(['over', 'stand', 'wide', 'veryWide', 'near', 'line', 'hold', 'parry', 'fingertips', 'punch', 'in', 'out', 'any', 'corner', 'low', 'centre']),
  /** Goalkeeper sent the wrong way, still on his feet, or off his line. */
  keeper: z.enum(['wrong', 'still', 'out']).optional(),
  /** Which post, or down the middle; `low` = along the ground. */
  post: z.enum(['near', 'far', 'centre']).optional(),
  low: z.boolean().optional(),
  /** Own goals: what the defender turns in. */
  own: z.enum(['cross', 'touch', 'shot']).optional(),
  /** Where the scorer runs. */
  cheer: z.enum(['corner', 'bench', 'ball']).optional(),
});
export type ShotPhrase = z.infer<typeof shotPhraseSchema>;

const playPhraseSchema = z.object({
  /** Side of the pitch, seen by who attacks. */
  lane: z.enum(['left', 'right', 'wing', 'centre', 'switch', 'box']).optional(),
  /** What becomes of the ball. */
  end: z.enum(['keep', 'cleared', 'keeper', 'out', 'cut', 'back', 'net', 'again']).optional(),
  /** How it gets there. */
  how: z.enum(['pass', 'cross', 'long', 'press', 'short', 'touch']).optional(),
});
export type PlayPhrase = z.infer<typeof playPhraseSchema>;

export const phrasesSchema = z.object({
  /** Family of the chronicle (without `chronicle.`) -> one entry per variant, in order. Every shot and goal family. */
  shots: z.record(z.string(), z.array(shotPhraseSchema).min(1)),
  /** Attacks, key passes, corners, offsides, fouls: families and variants missing here are staged from the event alone. */
  play: z.record(z.string(), z.array(playPhraseSchema).min(1)),
});
export type Phrases = z.infer<typeof phrasesSchema>;

/* ------------------------------------------------------------------- stage */

export const stageSchema = z.object({
  /** How people move: top speeds, acceleration, braking (m/s2), turning (rad/s), room they keep. */
  motion: z.object({
    walk: positive,
    run: positive,
    sprint: positive,
    accel: positive,
    brake: positive,
    turn: positive,
    apart: positive,
    apartSpeed: min0,
  }),
  ball: z.object({
    /** Ground friction of a pass and of a loose ball (1/s), gravity (m/s2), share of speed kept by a bounce. */
    passDrag: min0,
    looseDrag: min0,
    gravity: positive,
    bounce: share,
    /** Metres in front of who carries it, and how fast it follows him (1/s). */
    lead: positive,
    follow: positive,
    pass: positive,
    longPass: positive,
    shot: positive,
    /** Longest pass that still looks like one, for each tick it has (metres). */
    reach: positive,
  }),
  /** Shape of a side: how much it follows the ball along and across, how far it goes up or drops. */
  shape: z.object({
    pivot: positive,
    along: share,
    across: share,
    acrossDefending: share,
    up: min0,
    down: min0,
    narrow: positive,
    wide: positive,
    drift: min0,
    driftRate: positive,
    pressGap: positive,
    coverGap: positive,
    markWithin: positive,
    markPull: share,
    limits: z.record(z.enum(['DF', 'MF', 'FW']), z.tuple([z.number(), z.number()])),
  }),
  /** Places at a corner, seen by who takes it: attackers from the most advanced one, defenders from the last one. */
  corner: z.object({
    attack: z.array(z.tuple([z.number(), z.number()])).length(10),
    defend: z.array(z.tuple([z.number(), z.number()])).length(10),
  }),
  /** Where shots start from: from and to along the pitch, and how far from the middle at most (`side`: always). */
  origins: z.record(z.enum(SHOT_ORIGINS), z.object({ x: z.tuple([positive, positive]), off: positive })),
  /**
   * World seconds per second of playback: the quiet minutes run faster than the chances. `max` = as fast as the
   * footballers can be hurried to where the chronicle wants them; `slow` = the slow motion of a shot that matters.
   */
  rate: z.object({ idle: positive, build: positive, max: positive, slow: positive, walk: positive }),
  /** Slow motion only for lines of at least this weight (choice 4: 2 and 3). */
  slowFromWeight: z.number().int().min(0).max(3),
  /** Idle play: seconds on the ball, and how far a pass may go. */
  idle: z.object({ hold: z.tuple([positive, positive]), passMin: positive, passMax: positive }),
  /** Ticks of the parts of a scene. */
  ticks: z.object({
    whistle: ticks,
    kickOff: ticks,
    gain: ticks,
    /** The ball changes side with a long kick, from beside a goal. */
    gainFar: ticks,
    zone: ticks,
    finish: ticks,
    keyPassAt: ticks,
    control: ticks,
    build: ticks,
    buildSlow: ticks,
    /** From the kick to the outcome: usual, in slow motion, stopped by somebody close. */
    flight: ticks,
    flightSlow: ticks,
    flightNear: ticks,
    cornerWalk: ticks,
    cross: ticks,
    hold: ticks,
    walkBack: ticks,
    penaltyFoul: ticks,
    runUp: ticks,
    kickerWalk: ticks,
    label: ticks,
    icon: ticks,
    fade: ticks,
  }),
  camera: z.object({
    /** Zoom in open play, near the box, on a key pass, on a shot, after a goal. 1 = the whole pitch. */
    zoom: z.object({ play: z.number().min(1), attack: z.number().min(1), pass: z.number().min(1), shot: z.number().min(1), goal: z.number().min(1) }),
    /** How much it looks at the goal attacked rather than at the ball, in each view. */
    towardsGoal: z.object({ play: share, attack: share, pass: share, shot: share, goal: share }),
    /** Stiffness of the movement and of the zoom (1/s), seconds of the ball's run it looks ahead. */
    follow: positive,
    zoomFollow: positive,
    ahead: min0,
    /** Shake: metres at full strength, decay (1/s), and how strong for each effect. */
    shake: z.object({ metres: min0, decay: positive, rate: positive, goal: share, post: share, bar: share, angle: share, save: share }),
  }),
  effects: z.object({
    /** Seconds each effect lasts. */
    flash: positive,
    net: positive,
    frame: positive,
    spark: positive,
    ring: positive,
    passLine: positive,
    trail: positive,
    /** Particles of a goal, and the most there can ever be. */
    particles: z.number().int().min(0),
    maxParticles: z.number().int().min(1),
    particleLife: positive,
    particleSpeed: positive,
    /** Angle they open to (rad), speed upwards and size from-to (m/s, m), drag (1/s), gravity, speed kept on the ground. */
    particle: z.object({
      spread: positive,
      up: z.tuple([min0, positive]),
      size: z.tuple([positive, positive]),
      drag: min0,
      gravity: positive,
      bounce: share,
    }),
    /** How much is left of flash, shake and particles with "reduced" effects. */
    reduced: share,
  }),
});
export type StageConfig = z.infer<typeof stageSchema>;

/* ------------------------------------------------------------------ stands */

export const standsSchema = z.object({
  /** Beats per minute of a chant, by type (choice 7). */
  bpm: z.record(z.enum(CHANT_TYPES), positive),
  /** Beats per minute of the hand clapping. */
  clapBpm: positive,
  /** Least share of the width each of the two sectors takes. */
  share: z.number().min(0).max(0.25),
  /** Room of one supporter in the drawing (rem). */
  seat: z.object({ width: positive, height: positive }),
  /** Share of the places filled by `fill` = 0 to 1 of attendance: `floor` as soon as somebody is there. */
  filled: z.object({ floor: share, exponent: positive }),
  /** Jump of a supporter, in seats, with the barometer at 0 and at 100. */
  jump: z.object({ min: min0, max: min0 }),
  /** Share of the sector that moves with the barometer at 0 and at 100. */
  moving: z.object({ min: share, max: share }),
  /** Seconds each reaction lasts. */
  reaction: z.object({
    joy: positive,
    grief: positive,
    gasp: positive,
    /** A penalty that does not go in, for who defends. */
    relief: positive,
    whistle: positive,
    flags: positive,
    clap: positive,
    silence: positive,
    protest: positive,
    pyro: positive,
    banner: positive,
    choreography: positive,
    chant: positive,
  }),
  /** Flags always up in a sector (per 100 places), and during a display of flags. */
  flags: z.object({ usual: min0, display: min0 }),
  choreographies: z.record(z.enum(CHOREOGRAPHY_KINDS), z.enum(['cards', 'cloth', 'flags', 'bigFlags', 'scarves', 'smoke', 'levels'])),
});
export type StandsConfig = z.infer<typeof standsSchema>;

/* ----------------------------------------------------------------- quality */

export const qualitySchema = z.object({
  /** A frame is lost when it takes this many times the usual time of the screen. */
  lostRatio: z.number().min(1),
  /** One step down with more than `lostShare` of the frames lost for `badSeconds` in a row, not before `gapSeconds` from the last. */
  lostShare: share,
  badSeconds: positive,
  gapSeconds: positive,
  /** One step up after `cleanSeconds`; a step lost again within `relapseSeconds` stays closed for the match. */
  cleanSeconds: positive,
  relapseSeconds: positive,
  /** Steps of the manual settings: 0 = everything, 1 = no particles, 2 = no lights and trails either, 3 = simple supporters too. */
  manual: z.object({ high: z.number().int().min(0).max(3), medium: z.number().int().min(0).max(3), low: z.number().int().min(0).max(3) }),
});
export type QualityConfig = z.infer<typeof qualitySchema>;

export interface Presentation {
  formations: Formations;
  phrases: Phrases;
  stage: StageConfig;
  stands: StandsConfig;
  quality: QualityConfig;
}
