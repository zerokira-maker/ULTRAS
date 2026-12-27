/**
 * Bodies and ball of the 2D pitch: steering with inertia and a simplified ball (sez. 16.5).
 * Pure and deterministic: fixed steps, no clock, no randomness. Metres and seconds of the pitch;
 * the model keeps the home side attacking to the right (pitch.ts turns it for the screen).
 * Everything is mutated in place: nothing is allocated while the match runs.
 */
import type { StageConfig } from '@/data/schemas/presentation';
import type { Side } from '@/sim/football/liveTypes';
import { clamp, GOAL, PITCH } from './pitch';

export interface Body {
  side: Side;
  /** Place in the formation, 0 = goalkeeper. */
  slot: number;
  /** Footballer drawn here now, null = one of the unnamed ones. */
  id: string | null;
  number: number;
  name: string | null;
  /** False once he has walked off after a red card. */
  on: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where he looks (radians). */
  face: number;
  /** Position one step ago: the drawing blends the two. */
  px: number;
  py: number;
  pface: number;
  /** Where he is going, and how fast at most. */
  tx: number;
  ty: number;
  top: number;
  /** An order of the director: the shape of the side leaves him alone. */
  busy: boolean;
}

export type BallMode = 'held' | 'flight' | 'loose' | 'dead';

export interface Ball {
  mode: BallMode;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  px: number;
  py: number;
  pz: number;
  pspin: number;
  /** Flight: from, to, height added halfway, seconds spent and in all. */
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  loft: number;
  t: number;
  time: number;
}

export const newBody = (side: Side, slot: number, number: number): Body => ({
  side, slot, number, id: null, name: null, on: true,
  x: 0, y: 0, vx: 0, vy: 0, face: 0, px: 0, py: 0, pface: 0, tx: 0, ty: 0, top: 0, busy: false,
});

export const newBall = (): Ball => ({
  mode: 'dead', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, px: 0, py: 0, pz: 0, pspin: 0,
  ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, loft: 0, t: 0, time: 0,
});

/** Puts a body somewhere at once: only for the cut before a period starts. */
export function place(b: Body, x: number, y: number, face: number): void {
  b.x = b.px = b.tx = x;
  b.y = b.py = b.ty = y;
  b.vx = b.vy = 0;
  b.face = b.pface = face;
}

const TURN = Math.PI * 2;
/** Shortest way from one angle to another. */
export function angleTo(from: number, to: number): number {
  const d = (((to - from) % TURN) + TURN) % TURN;
  return d > Math.PI ? d - TURN : d;
}

/** One step of a body towards its target: it speeds up, brakes and turns, it never jumps. */
export function stepBody(b: Body, ball: Ball, m: StageConfig['motion'], dt: number): void {
  const dx = b.tx - b.x;
  const dy = b.ty - b.y;
  const d = Math.hypot(dx, dy);
  // The fastest he can go and still stop there.
  const speed = d < 0.08 ? 0 : Math.min(b.top, Math.sqrt(2 * m.brake * d) * 0.8, d / Math.max(dt, 1e-6));
  const ax = (d > 0 ? (dx / d) * speed : 0) - b.vx;
  const ay = (d > 0 ? (dy / d) * speed : 0) - b.vy;
  const a = Math.hypot(ax, ay);
  const limit = m.accel * dt;
  const k = a > limit ? limit / a : 1;
  b.vx += ax * k;
  b.vy += ay * k;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const running = b.vx * b.vx + b.vy * b.vy > 2.2;
  const look = running ? Math.atan2(b.vy, b.vx) : Math.atan2(ball.y - b.y, ball.x - b.x);
  b.face += clamp(angleTo(b.face, look), -m.turn * dt, m.turn * dt);
}

/** People do not stand on each other: whoever is too close is eased aside. */
export function separate(bodies: readonly Body[], m: StageConfig['motion'], dt: number): void {
  const near = m.apart * m.apart;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i] as Body;
    if (!a.on) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j] as Body;
      if (!b.on) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= near) continue;
      const d = Math.sqrt(d2);
      const push = (m.apartSpeed * dt * (1 - d / m.apart)) / 2;
      // Exactly on each other: apart along the pitch, always the same way.
      const ux = d > 1e-6 ? dx / d : 0;
      const uy = d > 1e-6 ? dy / d : 1;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
    }
  }
}

/** Sends the ball from where it is to a point, there after `time` seconds. */
export function launch(ball: Ball, x: number, y: number, z: number, time: number, loft = 0): void {
  ball.mode = 'flight';
  ball.ax = ball.x;
  ball.ay = ball.y;
  ball.az = ball.z;
  ball.bx = x;
  ball.by = y;
  ball.bz = z;
  ball.loft = loft;
  ball.t = 0;
  ball.time = Math.max(time, 1e-3);
}

/** A kick whose end nobody has decided: speed, then friction, gravity and bounces. */
export function kick(ball: Ball, vx: number, vy: number, vz: number): void {
  ball.mode = 'loose';
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
}

export function stop(ball: Ball): void {
  ball.mode = 'dead';
  ball.vx = ball.vy = ball.vz = 0;
}

/** One step of the ball. `owner` carries it when it is held. */
export function stepBall(ball: Ball, owner: Body | null, cfg: StageConfig['ball'], dt: number): void {
  const { x: fromX, y: fromY } = ball;
  switch (ball.mode) {
    case 'held': {
      if (!owner) break;
      const k = 1 - Math.exp(-cfg.follow * dt);
      const lead = cfg.lead;
      ball.x += owner.vx * dt + (owner.x + Math.cos(owner.face) * lead - ball.x - owner.vx * dt) * k;
      ball.y += owner.vy * dt + (owner.y + Math.sin(owner.face) * lead - ball.y - owner.vy * dt) * k;
      ball.z += -ball.z * k;
      // A goalkeeper turned towards his own net does not carry it over the line.
      ball.x = clamp(ball.x, 0.5, PITCH.length - 0.5);
      break;
    }
    case 'flight': {
      ball.t = Math.min(ball.time, ball.t + dt);
      const s = ball.t / ball.time;
      // Fast from the foot, slower and slower with the drag.
      const drag = Math.min(0.5, cfg.passDrag * ball.time);
      const e = drag > 1e-3 ? (1 - Math.exp(-drag * s)) / (1 - Math.exp(-drag)) : s;
      const nx = ball.ax + (ball.bx - ball.ax) * e;
      const ny = ball.ay + (ball.by - ball.ay) * e;
      if (dt > 0) {
        ball.vx = (nx - ball.x) / dt;
        ball.vy = (ny - ball.y) / dt;
      }
      ball.x = nx;
      ball.y = ny;
      ball.z = Math.max(0, ball.az + (ball.bz - ball.az) * s + 4 * ball.loft * s * (1 - s));
      break;
    }
    case 'loose': {
      const f = Math.exp(-cfg.looseDrag * dt);
      ball.vx *= f;
      ball.vy *= f;
      ball.vz -= cfg.gravity * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      if (ball.z < 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 1 ? -ball.vz * cfg.bounce : 0;
      }
      break;
    }
    case 'dead':
      break;
  }
  ball.spin += Math.hypot(ball.x - fromX, ball.y - fromY) / 0.35;
}

/** Keeps a ball that went in inside the net, whichever goal it is. */
export function inNet(ball: Ball): void {
  const out = ball.x > PITCH.length / 2 ? 1 : -1;
  const line = out > 0 ? PITCH.length : 0;
  const deep = line + out * (GOAL.depth - 0.35);
  if ((ball.x - deep) * out > 0) {
    ball.x = deep;
    ball.vx *= -0.12;
    ball.vy *= 0.4;
  }
  if ((ball.x - line) * out < 0.3) ball.vx = 0;
  const side = GOAL.half - 0.3;
  const y = PITCH.width / 2;
  if (Math.abs(ball.y - y) > side) {
    ball.y = y + Math.sign(ball.y - y) * side;
    ball.vy *= -0.1;
  }
}

/** The step before becomes the one to blend from. */
export function remember(bodies: readonly Body[], ball: Ball): void {
  for (const b of bodies) {
    b.px = b.x;
    b.py = b.y;
    b.pface = b.face;
  }
  ball.px = ball.x;
  ball.py = ball.y;
  ball.pz = ball.z;
  ball.pspin = ball.spin;
}
