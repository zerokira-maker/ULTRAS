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

const perView = z.object({ play: positive, attack: positive, pass: positive, shot: positive, goal: positive });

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
    /** Stiffness of the movement and of the zoom (1/s) in each view: low = calm. */
    follow: perView,
    zoomFollow: perView,
    /** How quickly it takes up a new target (1/s): low = it starts more gently. */
    soften: positive,
    /** How much faster it follows a ball about to leave the picture (0 = no faster). */
    hurry: min0,
    /** Open play: metres the ball may go from the middle of the picture before the camera follows it. */
    calm: min0,
    /** Metres kept around who has to stay in the picture: ball, who has it, goal attacked. */
    margin: min0,
    /** Seconds on the footballer who made the save or hit the frame, before going back. */
    dwell: min0,
    /** Shake: metres at full strength, decay (1/s), and how strong for each effect. */
    shake: z.object({ metres: min0, decay: positive, rate: positive, goal: share, post: share, bar: share, angle: share, save: share }),
  }),
  /** The shots of the followed side seen from behind the footballer (render/shotScene.ts, shotCanvas.ts). */
  shotView: z.object({
    /** Ticks before the kick the scene opens at. */
    lead: ticks,
    /** Seconds of each part: still, run-up, flight (or blocked at once), what comes after the outcome. */
    seconds: z.object({ hold: min0, runUp: positive, flight: positive, flightNear: positive, after: positive }),
    /** Speed of the ball after the outcome, against the real one. */
    afterRate: positive,
    /** Metres from the kick the run-up starts at, at most. */
    runFrom: positive,
    /** Picture: width of the goal (share of the width), height of who shoots (share of the height). */
    goalWidth: share,
    footballerHeight: share,
    /** Camera: metres above the ground and to the side of the footballer, metres behind him at least. */
    height: positive,
    aside: min0,
    nearest: positive,
    /** How much it closes in on the goal during the flight. */
    push: min0,
    /** Other footballers drawn at most, besides goalkeeper and who blocks it. */
    others: z.number().int().min(0),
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

/** What a sector is doing. */
export const MOODS = [
  'usual',
  'joy',
  'grief',
  'gasp',
  'chant',
  'clap',
  'flags',
  'silence',
  'whistle',
  'protest',
  'pyro',
  'banner',
  'choreography',
] as const;
export type Mood = (typeof MOODS)[number];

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
  /** Phrases of the match (family.variant) in which our curva whistles or protests, besides the family that is about it. */
  whistled: z.array(z.string()),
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

/* ------------------------------------------------------------------- audio */

const hertz = positive.max(12_000);
const volume = z.number().int().min(0).max(100);
/** Resonances of a crowd voice: frequency (Hz), sharpness, weight. */
const bands = z.array(z.tuple([hertz, positive, share])).min(1);
/** A crowd that never stops, as a loop: how long, how it flutters (changes per second, how deep), how dense it is. */
const crowdVoice = z.object({ seconds: positive.max(12), bands, flutter: positive, depth: share, drive: positive });

/** Everything that can be heard: the names of the gains, and the steps of the sound check. */
export const SOUND_NAMES = ['crowd', 'referee', 'drum', 'gasp', 'whistles', 'roar'] as const;
export type SoundName = (typeof SOUND_NAMES)[number];
export const VOLUME_NAMES = ['general', 'effects', 'ambience'] as const;
export type VolumeName = (typeof VOLUME_NAMES)[number];

export const audioSchema = z.object({
  /** Volumes the first time (0-100), and how much one press changes them. */
  volumes: z.record(z.enum(VOLUME_NAMES), volume),
  volumeStep: z.number().int().min(1).max(50),
  /** Loudest each sound can be, with every volume at 100 (1 = as loud as the machine goes). */
  gains: z.record(z.enum(SOUND_NAMES), share),
  /** Holds back the rare moments in which everything sounds together (dB, seconds). */
  limiter: z.object({ threshold: z.number().min(-40).max(0), knee: min0, ratio: z.number().min(1).max(20), attack: min0, release: positive }),
  /** Single sounds (referee, gasps, drums) that can be heard together: one more is not played. Two places are the referee's. */
  maxVoices: z.number().int().min(4).max(32),
  /** Ambience while the referee whistles: what is left of it, seconds to go down and to come back. */
  duck: z.object({ to: share, down: positive, up: positive }),
  /** How far to the sides the two curve are heard: ours left, theirs right, as on the screen. */
  pan: share,
  referee: z.object({
    /** Seconds of each blow, by reason: as many blows as numbers. */
    blows: z.object({
      start: z.array(positive).length(1),
      foul: z.array(positive).length(1),
      offside: z.array(positive).length(1),
      penalty: z.array(positive).length(1),
      card: z.array(positive).length(1),
      halfTime: z.array(positive).length(2),
      fullTime: z.array(positive).length(3),
    }),
    /** Seconds between two blows, and after a series before a single one can be heard: two must not sound like three. */
    gap: positive,
    rest: min0,
    /** A blow asked for while the sounds are not ready yet can still be heard this late (seconds). */
    late: min0,
  }),
  crowd: z.object({
    /** Loudness of a sector, from who is in it: `floor` as soon as somebody is there, 1 = a full home curva. */
    presence: z.object({ floor: share, exponent: positive }),
    /** The rest of the home ground, when its curva is closed. */
    tribunes: share,
    /** Murmur with the barometer at 0 and at 100. */
    level: z.tuple([share, share]),
    /** Share of the roar while the side attacks, by danger (0-3). */
    danger: z.tuple([share, share, share, share]),
    /** Roar of a goal: at the start and at the end of the joy. */
    joy: z.tuple([share, share]),
    /** Roar of who was shooting, in the shot view: a save, the post, the bar or the angle; it dies away in `seconds`. */
    near: z.object({ save: share, post: share, bar: share, angle: share, seconds: positive }),
    /** Murmur in each mood, against the usual one. */
    moods: z.record(z.enum(MOODS), z.number().min(0).max(2)),
    /** Seconds a crowd takes to rise and to go down. */
    rise: positive,
    fall: positive,
    /** Speed of the voices of theirs against ours: the two crowds must not sound like one. */
    second: positive.min(0.5).max(2),
  }),
  drum: z.object({
    /** Strength of the beats, over and over. */
    accents: z.array(share).min(1),
    /** Beats per minute under a choreography; chants have their own (stands.bpm). */
    choreographyBpm: positive,
    /** Seconds the beats are prepared in advance. */
    ahead: positive.max(0.5),
  }),
  /** Seconds the sound takes to go away: pause, simulated rest or way out, end of the match, a whistle cut short. */
  fade: z.object({ pause: positive, leave: positive, end: positive, cut: positive }),
  /** What the sounds are made of. The noise comes from `seed`: always the same. */
  timbre: z.object({
    seed: z.number().int().min(0),
    /** Samples per second. */
    rate: z.number().int().min(16_000).max(48_000),
    crowd: crowdVoice,
    roar: crowdVoice,
    /** Whistles of the crowd: how many in the loop, from and to which pitch, how much they slide, how long they last; how loud, and the murmur under them. */
    whistles: crowdVoice.extend({
      count: z.number().int().min(1).max(80),
      pitch: z.tuple([hertz, hertz]),
      slide: share,
      length: z.tuple([positive, positive]),
      loud: positive,
      murmur: share,
    }),
    /** "Oooh": voices, their pitch, how low they end (1 = no fall), seconds to swell and between the first and the last to join, how fast it dies. */
    gasp: z.object({
      seconds: positive.max(4),
      voices: z.number().int().min(1).max(60),
      pitch: z.tuple([hertz, hertz]),
      fall: share,
      swell: positive,
      late: min0,
      fade: positive,
      bands,
    }),
    /**
     * Drum: pitch of the hit and of the skin after it, seconds to get there and to die out, how hard it is hit (the
     * more, the better it is heard from small loudspeakers); share of stick, and how long it is heard.
     */
    drum: z.object({
      seconds: positive.max(2),
      pitch: z.tuple([hertz, hertz]),
      sweep: positive,
      decay: positive,
      push: positive,
      stick: share,
      stickDecay: positive,
    }),
    /**
     * Referee: the two notes, how strong the second one and the octave are against the first; the rattle of the pea
     * (times per second, how deep, how much it bends the notes), share of breath; seconds a blow takes to start and
     * to stop, and how much lower it is there.
     */
    referee: z.object({
      seconds: positive.max(3),
      pitch: z.tuple([hertz, hertz]),
      second: share,
      octave: share,
      rattle: positive,
      depth: share,
      wobble: share,
      breath: share,
      attack: positive,
      release: positive,
      bend: share,
    }),
  }),
  /** Sound check of the settings: what is heard, one after the other, and for how many seconds; ours and theirs under it. */
  check: z.object({ crowd: z.tuple([share, share]), steps: z.array(z.object({ what: z.enum(SOUND_NAMES), seconds: positive })).min(1) }),
});
export type AudioConfig = z.infer<typeof audioSchema>;

/* --------------------------------------------------------------- interface */

const rising = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine((b) => b.every((v, i) => i === 0 || v > (b[i - 1] as number)), 'bands must rise');

/** Feedback of the interface outside the match (sez. 26.2). */
export const interfaceSchema = z.object({
  /** A screen or a tab that opens: fade, and a shift in rem. `still` = screens that open at once. */
  enter: z.object({ ms: z.number().int().min(0).max(250), shift: min0.max(1), still: z.array(z.string()) }),
  /** A number that changed: how long its cell stays lit, how long it takes to count to the new value. */
  change: z.object({ glowMs: z.number().int().min(0).max(5000), countMs: z.number().int().min(0).max(1500) }),
  /** Seconds a notice stays when nobody is on it. */
  notice: z.object({ seconds: positive.max(60) }),
  /** How often a new version is looked for, and how long the start menu waits for its download. */
  update: z.object({ checkMinutes: positive.max(1440), menuWaitSeconds: positive.max(60) }),
  /**
   * The match on television: times the signal goes, with Technology at 20 and at 1; the minutes it can happen in;
   * pictures of the static in a second (few, and never black against white: it must not hurt the eyes).
   */
  tv: z.object({
    losses: z.tuple([z.number().int().min(1), z.number().int().max(10)]).refine(([few, many]) => few <= many),
    between: z.tuple([z.number().int().min(1), z.number().int().max(89)]).refine(([from, to]) => from < to),
    framesPerSecond: positive.max(20),
  }),
  /** From how many days before a choice with a deadline is shown on every screen. */
  deadlineDays: z.number().int().min(0).max(14),
  /** Nothing is said of a loading shorter than this. */
  loadingDelayMs: z.number().int().min(0).max(2000),
  /** Colour bands: first value of the second, third, fourth and fifth one. */
  bands: z.object({ attribute: rising, percent: rising, relation: rising }),
});
export type InterfaceConfig = z.infer<typeof interfaceSchema>;

export interface Presentation {
  formations: Formations;
  phrases: Phrases;
  stage: StageConfig;
  stands: StandsConfig;
  quality: QualityConfig;
  audio: AudioConfig;
  interface: InterfaceConfig;
}
