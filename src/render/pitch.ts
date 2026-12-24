/**
 * 2D pitch of the match screen (sez. 16.2): pure model, no DOM. It stages the
 * chronicle lines already shown (attacks, shots, corners, goals, sendings-off) as
 * a ball moving over two formations. Positions are indicative: the engine does
 * not compute them, and nothing here goes back to the simulation.
 *
 * Coordinates in metres, 105 x 68. In the model the home side always attacks to
 * the right; which way it goes on screen depends on the half (attackingRight, onScreen).
 */
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { LivePeriod, Side } from '@/sim/football/liveTypes';

export const PITCH = { length: 105, width: 68 } as const;

export interface Point {
  x: number;
  y: number;
}

/** Periods played after an odd number of changes of ends. */
const CHANGED_ENDS: readonly LivePeriod[] = ['H2', 'ETB', 'ET2', 'PENS', 'FT'];

/** Side attacking to the right of the screen: the followed club first, the other one after the break. */
export function attackingRight(period: LivePeriod, followed: Side): Side {
  return CHANGED_ENDS.includes(period) ? other(followed) : followed;
}

/** From the model to the screen: turned by 180 degrees when the away side attacks to the right. */
export function onScreen(p: Point, right: Side): Point {
  return right === 'home' ? p : { x: PITCH.length - p.x, y: PITCH.width - p.y };
}

/** What the pitch is staging: the ball visits `path`, then `side` keeps it around `around`. */
export interface Scene {
  id: string;
  side: Side | null;
  path: Point[];
  around: Point;
  /** Dead ball (kick-off, goal, spot kick): no passing around until the next scene. */
  still: boolean;
  /** Shoot-out kick: one goal for both sides, everybody else waits at midfield. */
  shootout?: boolean;
}

export interface PitchState {
  ball: Point;
  home: Point[];
  away: Point[];
  /** Index of the next point of the scene's path. */
  step: number;
  /** Seconds the ball still waits on the spot for the kicker. */
  wait: number;
  /** Seconds since the last pass, and passes made in the scene. */
  sincePass: number;
  passes: number;
  target: Point;
}

const CENTRE: Point = { x: PITCH.length / 2, y: PITCH.width / 2 };
const SPOT_X = PITCH.length - 11;
/** 4-4-2 in the own half, attacking right; index 0 = goalkeeper. */
const FORMATION: readonly Point[] = [
  { x: 5, y: 34 },
  { x: 21, y: 11 },
  { x: 18, y: 26 },
  { x: 18, y: 42 },
  { x: 21, y: 57 },
  { x: 37, y: 11 },
  { x: 34, y: 27 },
  { x: 34, y: 41 },
  { x: 37, y: 57 },
  { x: 49, y: 27 },
  { x: 49, y: 41 },
];
/** Who leaves the drawing first when a side is a man down. */
const SENT_OFF_ORDER = [10, 6, 5, 8];

/** Presentation only (metres, seconds): match time runs about twenty times faster than on a real pitch. */
const BALL_SPEED = 48;
const RUN_SPEED = 17;
const PASS_EVERY = 1.1;
/** Shoot-out: time and pace for the walk from midfield to the spot. */
const KICK_WAIT = 1.6;
const KICKER_SPEED = 45;

/** Uniform in [0, 1) from a string: the same line is always staged the same way. */
function unit(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const other = (side: Side): Side => (side === 'home' ? 'away' : 'home');
/** From "attacking right" to the pitch, for either side. */
const facing = (side: Side, p: Point): Point =>
  side === 'home' ? { ...p } : { x: PITCH.length - p.x, y: PITCH.width - p.y };

/** Scene of a chronicle line; null = the line does not move the ball (crowd, curva, cards, colour lines). */
export function sceneOf(line: ChronicleLine): Scene | null {
  const id = line.id;
  if (line.eventKind === 'periodStart' || line.eventKind === 'periodEnd' || line.eventKind === 'fullTime')
    return { id, side: null, path: [CENTRE], around: CENTRE, still: true };
  const side = line.side;
  if (!side) return null;
  const u = unit(`${id}:a`);
  const v = unit(`${id}:b`);
  const scene = (path: Point[], still = false): Scene => {
    const points = path.map((p) => facing(side, p));
    return { id, side, path: points, around: points[points.length - 1] as Point, still };
  };
  switch (line.eventKind) {
    case 'possession':
      return scene([{ x: 45 + u * 20, y: 14 + v * 40 }]);
    case 'attack':
      return scene([{ x: 72 + u * 14, y: 10 + v * 48 }]);
    case 'keyPass':
      return scene([
        { x: 70 + u * 8, y: 12 + v * 44 },
        { x: 86 + u * 4, y: 24 + v * 20 },
      ]);
    case 'corner':
      return scene([
        { x: PITCH.length - 0.5, y: u < 0.5 ? 0.5 : PITCH.width - 0.5 },
        { x: 95 + v * 4, y: 28 + v * 12 },
      ]);
    case 'offside':
      return scene([{ x: 84 + u * 8, y: 18 + v * 32 }]);
    case 'penaltyAwarded':
      return scene([{ x: SPOT_X, y: CENTRE.y }], true);
    case 'foul': {
      // `side` committed it: the other one restarts from there.
      const restart = facing(side, { x: 30 + u * 45, y: 10 + v * 48 });
      return { id, side: other(side), path: [restart], around: restart, still: false };
    }
    case 'shootoutKick': {
      const spot = { x: SPOT_X, y: CENTRE.y };
      const end = line.shot?.outcome === 'goal' ? { x: PITCH.length + 1.5, y: 31.5 + u * 5 } : { x: 102, y: 31.5 + u * 5 };
      return { id, side, path: [spot, end], around: end, still: true, shootout: true };
    }
    case 'shot':
    case 'goal': {
      const from = line.shot?.penalty ? { x: SPOT_X, y: CENTRE.y } : { x: 82 + u * 11, y: 22 + v * 24 };
      const low = v < 0.5;
      const near = { x: 100, y: low ? 27 : 41 };
      switch (line.shot?.outcome) {
        case 'goal':
          return scene([from, { x: PITCH.length + 1.5, y: 31.5 + u * 5 }], true);
        case 'woodwork':
          return scene([from, { x: PITCH.length - 0.2, y: low ? 30.3 : 37.7 }, { x: 93, y: low ? 24 : 44 }]);
        case 'blocked':
          return scene([from, { x: from.x + 5, y: from.y }, { x: from.x - 4, y: low ? 18 : 50 }]);
        case 'off':
          return scene([from, { x: PITCH.length + 1.5, y: low ? 26 : 42 }], true);
        default:
          return scene([from, { x: 102.5, y: 32 + u * 4 }, near]);
      }
    }
    default:
      return null;
  }
}

/** Last scene staged by the lines shown. */
export function currentScene(shown: readonly ChronicleLine[]): Scene {
  for (let i = shown.length - 1; i >= 0; i--) {
    const s = sceneOf(shown[i] as ChronicleLine);
    if (s) return s;
  }
  return { id: 'kickoff', side: null, path: [CENTRE], around: CENTRE, still: true };
}

/** Footballers left on the pitch per side, from the cards shown. */
export function onPitch(shown: readonly ChronicleLine[]): Record<Side, number> {
  const left: Record<Side, number> = { home: FORMATION.length, away: FORMATION.length };
  for (const l of shown) if (l.tab?.type === 'card' && l.tab.color !== 'yellow') left[l.tab.side] -= 1;
  return left;
}

function formation(count: number): Point[] {
  const out = SENT_OFF_ORDER.slice(0, Math.max(0, FORMATION.length - count));
  return FORMATION.filter((_, i) => !out.includes(i));
}

const closest = (points: readonly Point[], p: Point): number => {
  let best = 1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i] as Point;
    const b = points[best] as Point;
    if (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y)) best = i;
  }
  return best;
};

/** Shoot-out: the kicker on the spot, the other goalkeeper in goal, the rest along the halfway line. */
function shootoutPlaces(side: Side, scene: Scene, count: number): Point[] {
  const kicking = scene.side === side;
  const kicker = 1 + Math.floor(unit(`${scene.id}:kicker`) * (count - 1));
  const spot = scene.path[0] as Point;
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return kicking ? { x: 86, y: 10 } : { x: 103.5, y: CENTRE.y };
    if (kicking && i === kicker) return { x: spot.x - 1.2, y: spot.y };
    // Two rows, one per side of the centre circle.
    return { x: CENTRE.x, y: CENTRE.y + (side === 'home' ? -1 : 1) * (3 + i * 2.6) };
  });
}

/** Where a side wants to be: its formation, drawn towards the ball, with one man on it. */
function places(side: Side, scene: Scene, ball: Point, now: readonly Point[], count: number): Point[] {
  if (scene.shootout) return shootoutPlaces(side, scene, count);
  const b = facing(side, ball); // facing() is its own inverse
  const kickOff = scene.still && scene.side === null;
  const attacking = scene.side === side;
  const spots = formation(count).map((base, i) => {
    if (kickOff) return base;
    if (i === 0) return { x: clamp(5 + (b.x - 60) * 0.12, 2, 12), y: CENTRE.y + (b.y - CENTRE.y) * 0.15 };
    return {
      x: clamp(base.x + (b.x - 40) * 0.6 + (attacking ? 7 : -3), 8, 98),
      y: clamp(base.y + (b.y - base.y) * 0.25, 3, PITCH.width - 3),
    };
  });
  if (!kickOff && now.length === spots.length && spots.length > 1) {
    const chaser = closest(now, ball);
    // The side on the ball stands behind it, the other one closes in.
    spots[chaser] = { x: clamp(b.x - (attacking ? 1.2 : 2.5), 2, 103), y: clamp(b.y + (attacking ? 0 : 1.8), 2, 66) };
  }
  return spots.map((p) => facing(side, p));
}

function moveTo(from: Point, to: Point, maxStep: number): Point {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d <= maxStep || d === 0) return { ...to };
  return { x: from.x + ((to.x - from.x) * maxStep) / d, y: from.y + ((to.y - from.y) * maxStep) / d };
}

/** Everybody already in place: first frame, instant speed, reduced motion. */
export function settled(scene: Scene, count: Record<Side, number>): PitchState {
  const ball = { ...scene.around };
  return {
    ball,
    home: places('home', scene, ball, [], count.home),
    away: places('away', scene, ball, [], count.away),
    step: scene.path.length,
    wait: 0,
    sincePass: 0,
    passes: 0,
    target: ball,
  };
}

/** Same people, new scene: the ball starts on its path from where it is. */
export function enterScene(state: PitchState, scene: Scene): PitchState {
  return { ...state, step: 0, wait: scene.shootout ? KICK_WAIT : 0, sincePass: 0, passes: 0, target: scene.path[0] as Point };
}

/** One frame of `dt` seconds (already multiplied by the playback speed). */
export function advance(state: PitchState, scene: Scene, count: Record<Side, number>, dt: number): PitchState {
  let { step, target, sincePass, passes, wait } = state;
  const ball = moveTo(state.ball, target, BALL_SPEED * dt);
  const arrived = Math.hypot(ball.x - target.x, ball.y - target.y) < 0.01;
  if (step < scene.path.length) {
    // A shoot-out kick starts once the kicker has got there.
    if (arrived && step === 0 && wait > 0) wait -= dt;
    else if (arrived) {
      step += 1;
      target = scene.path[Math.min(step, scene.path.length - 1)] as Point;
      sincePass = 0;
    }
  } else if (!scene.still && scene.side) {
    sincePass += dt;
    if (sincePass >= PASS_EVERY) {
      // A short pass to a team-mate near the area the scene is about.
      const mates = (scene.side === 'home' ? state.home : state.away)
        .slice(1)
        .filter((m) => Math.hypot(m.x - ball.x, m.y - ball.y) > 4)
        .sort((a, b) => distance(a, scene.around) - distance(b, scene.around))
        .slice(0, 4);
      const mate = mates[Math.floor(unit(`${scene.id}:pass:${passes}`) * mates.length)];
      if (mate) target = { ...mate };
      sincePass = 0;
      passes += 1;
    }
  }
  const run = (side: Side, now: readonly Point[]): Point[] => {
    const goals = places(side, scene, ball, now, count[side]);
    // A man fewer: the drawing closes ranks at once.
    if (goals.length !== now.length) return goals;
    return now.map((p, i) => {
      const goal = goals[i] as Point;
      // Eases into place instead of stopping dead.
      const wanted = Math.min(scene.shootout ? KICKER_SPEED : RUN_SPEED, distance(p, goal) * (scene.shootout ? 4 : 2.5));
      return moveTo(p, goal, wanted * dt);
    });
  };
  return {
    ball,
    home: run('home', state.home),
    away: run('away', state.away),
    step,
    wait,
    sincePass,
    passes,
    target,
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/* ------------------------------------------------------------------ colours */

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const colourDistance = (a: string, b: string): number => {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/** Below this the two shirts look alike at dot size. */
const ALIKE = 120;

/** Outline of a dot: white on dark shirts, black on light ones. */
export function ringOf(shirt: string): string {
  const [r, g, b] = rgb(shirt);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0D1016' : '#FFFFFF';
}

/** Shirt colours of the two sides: the away one changes when they would look alike. */
export function shirts(home: readonly [string, string], away: readonly [string, string]): Record<Side, string> {
  const pick = [away[0], away[1], '#FFFFFF', '#111111'].find((c) => colourDistance(c, home[0]) >= ALIKE);
  return { home: home[0], away: pick ?? '#FFFFFF' };
}
