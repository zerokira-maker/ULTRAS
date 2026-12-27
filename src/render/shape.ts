/**
 * Where everybody wants to be on the 2D pitch: the formation follows the ball, somebody presses,
 * somebody covers, dead balls have their own places. Only targets are set here (motion.ts gets there).
 */
import type { FormationSlot, StageConfig } from '@/data/schemas/presentation';
import type { Side } from '@/sim/football/liveTypes';
import type { Ball, Body } from './motion';
import { BOX, clamp, GOAL, MIDDLE, other, PITCH, unitOf } from './pitch';

/** open = the ball is in play; the others are dead balls or breaks. */
export type Mode = 'open' | 'kickOff' | 'corner' | 'penalty' | 'shootout' | 'break';

export interface Scene {
  sides: Record<Side, Body[]>;
  slots: Record<Side, readonly FormationSlot[]>;
  ball: Ball;
  owner: Body | null;
  /** Side on the ball. */
  poss: Side | null;
  mode: Mode;
  /** Side taking the dead ball. */
  taking: Side;
  /** Seconds of the pitch played so far. */
  seconds: number;
}

/** From "attacking right" to the model, for either side; its own inverse. */
export const frameX = (side: Side, x: number): number => (side === 'home' ? x : PITCH.length - x);
export const frameY = (side: Side, y: number): number => (side === 'home' ? y : PITCH.width - y);

const SIDES: readonly Side[] = ['home', 'away'];

const go = (b: Body, x: number, y: number, top: number): void => {
  b.tx = x;
  b.ty = y;
  b.top = top;
};

/** Second to last man of a side, seen by who attacks it: nobody waits for the ball beyond him. */
function lastLine(defenders: readonly Body[], attacking: Side): number {
  let first = 0;
  let second = 0;
  for (const b of defenders) {
    if (!b.on) continue;
    const x = frameX(attacking, b.x);
    if (x > first) {
      second = first;
      first = x;
    } else if (x > second) second = x;
  }
  return second;
}

/** The goalkeeper stands between the ball and the goal, further out the further it is. */
function keeperPlace(b: Body, ball: Ball, run: number): void {
  const bx = frameX(b.side, ball.x);
  const by = frameY(b.side, ball.y);
  const d = Math.hypot(bx, by - MIDDLE) || 1;
  const out = clamp(d * 0.13, 1.1, 10);
  go(b, frameX(b.side, clamp((bx / d) * out, 0.8, 12)), frameY(b.side, MIDDLE + clamp(((by - MIDDLE) / d) * out, -GOAL.half, GOAL.half)), run);
}

function openPlay(s: Scene, side: Side, cfg: StageConfig): void {
  const { shape, motion } = cfg;
  const mine = s.sides[side];
  const theirs = s.sides[other(side)];
  const attacking = s.poss === side;
  const bx = frameX(side, s.ball.x);
  const by = frameY(side, s.ball.y);
  const line = Math.max(lastLine(theirs, side), bx, PITCH.length / 2) - 0.4;
  let first: Body | null = null;
  let second: Body | null = null;
  let d1 = Infinity;
  let d2 = Infinity;
  for (const b of mine) {
    if (!b.on || b.busy) continue;
    if (b.slot === 0) {
      keeperPlace(b, s.ball, motion.run);
      continue;
    }
    const base = s.slots[side][b.slot] as FormationSlot;
    const [min, max] = shape.limits[base.position as 'DF' | 'MF' | 'FW'] as [number, number];
    const seed = b.slot * 2 + (side === 'home' ? 0 : 1);
    const turn = s.seconds * shape.driftRate + unitOf(seed, 7) * 6.28;
    let x = base.x + (bx - shape.pivot) * shape.along + (attacking ? shape.up : -shape.down) + Math.sin(turn) * shape.drift;
    let y =
      MIDDLE +
      (base.y - MIDDLE) * (attacking ? shape.wide : shape.narrow) +
      (by - MIDDLE) * (attacking ? shape.across : shape.acrossDefending) +
      Math.cos(turn * 0.83) * shape.drift;
    x = clamp(x, min, max);
    if (attacking) x = Math.min(x, line);
    else if (base.position !== 'FW') {
      // Goal side of the nearest opponent.
      let near: Body | null = null;
      let best = shape.markWithin;
      for (const o of theirs) {
        if (!o.on || o.slot === 0) continue;
        const d = Math.hypot(frameX(side, o.x) - x, frameY(side, o.y) - y);
        if (d < best) {
          best = d;
          near = o;
        }
      }
      if (near) {
        x += (frameX(side, near.x) - 1.8 - x) * shape.markPull;
        y += (frameY(side, near.y) + (MIDDLE - frameY(side, near.y)) * 0.06 - y) * shape.markPull;
      }
    }
    if (b === s.owner) {
      // Forward with the ball, never into the box on his own.
      x = Math.min(Math.max(bx, x) + 1.5, PITCH.length - BOX.depth - 3);
      y = clamp(by + (y - by) * 0.3, 4, PITCH.width - 4);
    }
    const tx = frameX(side, x);
    const ty = frameY(side, clamp(y, 1.5, PITCH.width - 1.5));
    const far = Math.hypot(tx - b.x, ty - b.y);
    go(b, tx, ty, b === s.owner ? motion.run * 0.6 : far > 9 ? motion.sprint : far > 3 ? motion.run : motion.walk);
    const d = Math.hypot(b.x - s.ball.x, b.y - s.ball.y);
    if (d < d1) {
      second = first;
      d2 = d1;
      first = b;
      d1 = d;
    } else if (d < d2) {
      second = b;
      d2 = d;
    }
  }
  if (attacking || !s.poss) return;
  // One man on the ball, one behind him: always from the side of their own goal.
  const gx = -bx;
  const gy = MIDDLE - by;
  const g = Math.hypot(gx, gy) || 1;
  if (first && d1 < 26)
    go(first, frameX(side, bx + (gx / g) * shape.pressGap), frameY(side, by + (gy / g) * shape.pressGap), motion.sprint * 0.9);
  if (second && d2 < 30)
    go(second, frameX(side, bx + (gx / g) * shape.coverGap), frameY(side, by + (gy / g) * shape.coverGap), motion.run);
}

function deadBall(s: Scene, side: Side, cfg: StageConfig): void {
  const { run, sprint, walk } = cfg.motion;
  const taking = s.taking === side;
  // Seen by who takes it: the ball is always played towards the right.
  const fx = (x: number) => (s.mode === 'shootout' ? x : frameX(s.taking, x));
  const fy = (y: number) => (s.mode === 'shootout' ? y : frameY(s.taking, y));
  let n = 0;
  for (const b of s.sides[side]) {
    const i = b.slot === 0 ? -1 : n++;
    if (!b.on || b.busy) continue;
    const base = s.slots[side][b.slot] as FormationSlot;
    switch (s.mode) {
      case 'kickOff': {
        const x = b.slot === 0 ? base.x : Math.min(base.x, taking ? 50 : MIDDLE + 8);
        go(b, frameX(side, x), frameY(side, base.y), sprint);
        break;
      }
      case 'corner': {
        if (b.slot === 0) keeperPlace(b, s.ball, run);
        else {
          const spot = taking ? cfg.corner.attack[9 - i] : cfg.corner.defend[i];
          if (spot) go(b, fx(spot[0]), fy(spot[1]), sprint);
        }
        break;
      }
      case 'penalty': {
        if (b.slot === 0) go(b, taking ? fx(30) : fx(PITCH.length - 0.3), fy(MIDDLE), run);
        // Outside the box, the two sides one next to the other.
        else go(b, fx(taking && i < 2 ? 62 : PITCH.length - BOX.depth - 2.5 - (i % 3)), fy(15 + i * 4.1 + (taking ? 0 : 2)), run);
        break;
      }
      case 'shootout': {
        if (b.slot === 0) go(b, taking ? 86 : PITCH.length - 0.3, taking ? 10 : MIDDLE, run);
        else go(b, PITCH.length / 2 - 1.5 + (i % 2) * 2, MIDDLE + (side === 'home' ? -1 : 1) * (4 + i * 2.1), run);
        break;
      }
      default:
        go(b, 46 + b.slot * 1.4, PITCH.width - 4 - (b.slot % 4) * 3 - (side === 'home' ? 0 : 6), walk);
    }
  }
}

/** Sets the target of everybody the director has not already sent somewhere. */
export function holdShape(s: Scene, cfg: StageConfig): void {
  for (const side of SIDES) {
    if (s.mode === 'open') openPlay(s, side, cfg);
    else deadBall(s, side, cfg);
  }
}
