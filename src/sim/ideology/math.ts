/**
 * Ideology arithmetic (sez. 14.1). SYMMETRY RULE: every effect in the game is a
 * function of distance and intensity only, never of the side of the axis. A
 * world mirrored far_left <-> far_right, left <-> right must evolve identically
 * (tests/ideology.test.ts checks it). To keep that exact:
 *   - positions are numbers -2..2 (apolitical 0); mirroring negates them;
 *   - round positions only with symmetricRound (Math.round(-0.5) !== -Math.round(0.5));
 *   - never branch on the sign of a position except through sign-equivariant
 *     helpers (towards/away from the centre), and never draw a random sign.
 */
import { IDEOLOGY_AXES, type Ideology, type IdeologyAxis } from '@/data/schemas/people';
import type { GameData } from '@/data/loader';
import { clamp } from '@/sim/football/math';

export const POSITION_MIN = -2;
export const POSITION_MAX = 2;
/** Max distance between two positions. */
export const MAX_DISTANCE = 4;

export function axisPosition(axis: IdeologyAxis): number {
  return IDEOLOGY_AXES.indexOf(axis) - 2;
}

/** Rounds half away from zero, so symmetricRound(-x) === -symmetricRound(x). */
export function symmetricRound(x: number): number {
  const r = Math.sign(x) * Math.round(Math.abs(x));
  return r === 0 ? 0 : r;
}

export function positionAxis(position: number): IdeologyAxis {
  const i = symmetricRound(clamp(position, POSITION_MIN, POSITION_MAX)) + 2;
  return IDEOLOGY_AXES[i] ?? 'apolitical';
}

/** Mirror of an axis (far_left <-> far_right, left <-> right). Tests and tools only. */
export function mirrorAxis(axis: IdeologyAxis): IdeologyAxis {
  return positionAxis(-axisPosition(axis));
}

/** Distance between two ideologies or positions, 0..4. */
export function ideologyDistance(a: Ideology | number, b: Ideology | number): number {
  const pa = typeof a === 'number' ? a : axisPosition(a.axis);
  const pb = typeof b === 'number' ? b : axisPosition(b.axis);
  return Math.abs(pa - pb);
}

/**
 * Friction of a member with a group (0..1):
 *   distance/4 * (groupIntensityWeight * Ig + memberIntensityWeight * Im) / 100
 * (weights normalized). Uses the group's continuous position.
 */
export function friction(
  data: GameData,
  member: Ideology,
  group: { ideologyPosition: number; ideology: Ideology },
): number {
  const { groupIntensityWeight: wg, memberIntensityWeight: wm } = data.balance.ideology.friction;
  const total = wg + wm;
  if (total <= 0) return 0;
  const dist = ideologyDistance(axisPosition(member.axis), group.ideologyPosition);
  const intensity = (wg * group.ideology.intensity + wm * member.intensity) / total / 100;
  return clamp((dist / MAX_DISTANCE) * intensity, 0, 1);
}

/** Friction between two people (votes, relations): distance/4 * sqrt(Ia * Ib)/100. */
export function personalFriction(a: Ideology, b: Ideology): number {
  return (ideologyDistance(a, b) / MAX_DISTANCE) * (Math.sqrt(a.intensity * b.intensity) / 100);
}

/**
 * Moves `from` by `amount` (>= 0) towards (`towardsCentre` true) or away from the
 * centre. Sign-equivariant: mirrored input gives mirrored output. At position 0
 * "away" has no direction and returns 0 (callers decide; never pick a random sign).
 */
export function radialStep(from: number, amount: number, towardsCentre: boolean): number {
  const s = Math.sign(from);
  if (s === 0) return 0;
  const mag = Math.abs(from) + (towardsCentre ? -amount : amount);
  return s * clamp(mag, 0, POSITION_MAX);
}
