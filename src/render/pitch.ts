/**
 * The 2D pitch of the match screen (sez. 16.2, 16.5): sizes, ends and shirts. Pure, no DOM.
 * Coordinates in metres, 105 x 68. In the model the home side always attacks to the
 * right; which way it goes on screen depends on the half (attackingRight).
 */
import type { LivePeriod, Side } from '@/sim/football/liveTypes';

export const PITCH = { length: 105, width: 68 } as const;
/** Half the mouth of the goal, height of the bar, depth of the net. */
export const GOAL = { half: 3.66, height: 2.44, depth: 2.2 } as const;
/** Penalty area: depth, half its width, distance of the spot. */
export const BOX = { depth: 16.5, half: 20.15, spot: 11 } as const;
export const MIDDLE = PITCH.width / 2;

/** Periods played after an odd number of changes of ends. */
const CHANGED_ENDS: readonly LivePeriod[] = ['H2', 'ETB', 'ET2', 'PENS', 'FT'];

export const other = (side: Side): Side => (side === 'home' ? 'away' : 'home');
export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** Side attacking to the right of the screen: the followed club first, the other one after the break. */
export function attackingRight(period: LivePeriod, followed: Side): Side {
  return CHANGED_ENDS.includes(period) ? other(followed) : followed;
}

/** Uniform in [0, 1) from a string: the same line is always staged the same way. */
export function unit(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return mix(h);
}

/** Same from numbers: no strings to build while the match runs. */
export function unitOf(seed: number, a: number, b = 0): number {
  return mix(Math.imul(seed ^ Math.imul(a + 1, 0x9e3779b1), 0x01000193) ^ Math.imul(b + 1, 0x85ebca6b));
}

function mix(value: number): number {
  let h = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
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
export const looksLike = (a: string, b: string): boolean => colourDistance(a, b) < ALIKE;

export const isLight = (hex: string): boolean => {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};

/** Outline of a dot: white on dark shirts, black on light ones. */
export const ringOf = (shirt: string): string => (isLight(shirt) ? '#0D1016' : '#FFFFFF');

/** Shirt colours of the two sides: the away one changes when they would look alike. */
export function shirts(home: readonly [string, string], away: readonly [string, string]): Record<Side, string> {
  const pick = [away[0], away[1], '#FFFFFF', '#111111'].find((c) => !looksLike(c, home[0]));
  return { home: home[0], away: pick ?? '#FFFFFF' };
}
