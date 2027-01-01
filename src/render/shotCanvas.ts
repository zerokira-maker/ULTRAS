/**
 * Draws a shot from behind the footballer (shotScene.ts) on the canvas of the pitch: a perspective written in code,
 * flat figures, no images. The ground, the goal area and the crowd are drawn once, when the scene opens.
 * The picture is composed the same for every shot: who shoots in front on one side, the goal beyond him.
 * `quality` as for the pitch: 1 = no flash, 2 = no trail and shades, 3 = only who shoots, saves or blocks.
 */
import type { Side } from '@/sim/football/liveTypes';
import type { StagePerson } from '@/sim/football/stageView';
import {
  BACKSWING, BLOCK, blend, CATCH, DESPAIR, DIVE_L, DIVE_R, ELBOW_L, ELBOW_R, FOLLOW, FOOT_L, FOOT_R, HAND_L, HAND_R, HEAD, HIP,
  JOINTS, JOY, KNEE_L, KNEE_R, NECK, REACH, READY, RUN_L, RUN_R, SPREAD, STAND, STRIKE, type Pose,
} from './figure';
import { angleTo, type Body } from './motion';
import { BOX, clamp, GOAL, isLight, looksLike, MIDDLE, PITCH, ringOf, unitOf } from './pitch';
import type { Colours, Quality } from './pitchCanvas';
import type { Show } from './show';
import type { ShotScene } from './shotScene';

export interface Look {
  skin: string;
  hair: string;
  /** Hair down to the neck; only on the sides. */
  long: boolean;
  bald: boolean;
}

const L = PITCH.length;
const W = PITCH.width;
const INK = '#0d1016';
const GRASS = ['#2c7049', '#266341'] as const;
const LINE = 'rgb(255 255 255 / 0.85)';
const NUMBERS = Array.from({ length: 100 }, (_, i) => String(i));
/** The background is drawn a little larger: the picture closes in on it. */
const SPARE = 1.15;
/** Share of the height drawn above the picture: a ball that goes high is followed up there. */
const ABOVE = 0.5;
/** The run-up is seen from this far at most (m): farther back he would be under the picture. */
const RUN = 1.3;
/** Depth nothing is drawn below (m). */
const NEAR = 0.6;
/** Threads of the net: across and up. */
const ACROSS = 14;
const UP = 6;
/** Records of the ball the trail goes back. */
const TRAIL = 12;

const ease = (v: number): number => {
  const k = clamp(v, 0, 1);
  return k * k * (3 - 2 * k);
};

export class ShotPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly shorts: Record<Side, string>;
  private readonly back: HTMLCanvasElement;
  /** The scene the background belongs to, and the size it was drawn for. */
  private drawn: unknown = null;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private rem = 16;
  /** Camera: place, direction, focal length, point of the picture straight ahead. */
  private cx = 0;
  private cy = 0;
  private ux = 1;
  private uy = 0;
  private f = 1;
  private midX = 0;
  /** Height of the camera, and of the horizon in the picture. */
  private rise = 0;
  private horizon = 0;
  private depth = 1;
  /** Last point projected: place and pixels per metre there. */
  private X = 0;
  private Y = 0;
  private S = 1;
  private readonly pose: Pose = new Float32Array(JOINTS * 3);
  private readonly jx = new Float32Array(JOINTS);
  private readonly jy = new Float32Array(JOINTS);
  private readonly looks: (Look | null)[] = [];
  /** Who is drawn, from the farthest. */
  private readonly order: number[] = [];
  private readonly depths = new Float32Array(32);
  /** Goalkeeper: where he starts, where he gets to, how much he stretches and which way. */
  private keeperX = 0;
  private keeperY = 0;
  private keeperZ = 0;
  private stretch = 0;
  private fonts = new Map<number, string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly colours: Colours,
    private readonly lookOf: (body: Body, person: StagePerson | undefined) => Look,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
    this.back = document.createElement('canvas');
    const shorts = (side: Side): string => {
      const shirt = colours.shirts[side];
      return colours.clubs[side].find((c) => !looksLike(c, shirt)) ?? (isLight(shirt) ? '#23272f' : '#eef0f3');
    };
    this.shorts = { home: shorts('home'), away: shorts('away') };
  }

  /* ----------------------------------------------------------------- camera */

  /** Point of the pitch, at a height, to the picture; false when it is behind the camera. */
  private point(x: number, y: number, z: number): boolean {
    const dx = x - this.cx;
    const dy = y - this.cy;
    const d = dx * this.ux + dy * this.uy;
    this.S = this.f / Math.max(NEAR, d);
    this.X = this.midX + this.S * (dy * this.ux - dx * this.uy);
    // Horizon, then what is below it.
    this.Y = this.horizon + this.S * (this.rise - z);
    return d > NEAR;
  }

  private setCamera(shot: ShotScene, cfg: Show['stage']['cfg']['shotView']): void {
    const { width: w, height: h } = this;
    const bx = shot.ballX[shot.strike] as number;
    const by = shot.ballY[shot.strike] as number;
    const far = Math.hypot(L - bx, MIDDLE - by);
    this.ux = (L - bx) / far;
    this.uy = (MIDDLE - by) / far;
    // The wider side of the picture is left to the goal, on whichever side he comes from.
    const side = by > MIDDLE + 0.5 ? 1 : -1;
    const tall = (cfg.footballerHeight * h) / 1.8;
    const wide = (cfg.goalWidth * w) / (2 * GOAL.half);
    // Both sizes are the same for every shot: the camera stands farther back when the goal is farther.
    this.depth = Math.max(cfg.nearest, (wide * far) / Math.max(0.1, tall - wide));
    this.f = tall * this.depth;
    const s = side * cfg.aside;
    // He stands half a metre behind the ball.
    const back = this.depth + 0.5;
    this.cx = bx - this.ux * back + this.uy * s;
    this.cy = by - this.uy * back - this.ux * s;
    // His feet at the bottom of the picture, the goal a little beyond the middle of it.
    const goalScale = this.f / (this.depth + 0.5 + far);
    this.midX = w / 2 - side * 0.07 * w - goalScale * s;
    this.rise = cfg.height;
    this.horizon = h * 0.89 - tall * this.rise;
  }

  /* ------------------------------------------------------------- background */

  private prepare(show: Show): void {
    const { shot, stage } = show;
    const { cfg } = stage;
    const { canvas } = this;
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    this.ratio = canvas.width / Math.max(1, this.width);
    this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    this.setCamera(shot, cfg.shotView);
    const k = this.ratio * SPARE;
    const { back } = this;
    back.width = Math.round(this.width * k);
    back.height = Math.round(this.height * (1 + ABOVE) * k);
    const ctx = back.getContext('2d') as CanvasRenderingContext2D;
    ctx.setTransform(k, 0, 0, k, 0, this.height * ABOVE * k);
    this.drawCrowd(ctx, show);
    this.drawGround(ctx);
    this.castKeeper(shot);
    this.castPeople(show);
    this.drawn = shot.plan;
  }

  /** Straight shapes on the ground or standing: cut where they pass behind the camera. */
  private shape(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number, number])[]): void {
    const depth = (p: readonly [number, number, number]) => (p[0] - this.cx) * this.ux + (p[1] - this.cy) * this.uy;
    const out: [number, number, number][] = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length] as readonly [number, number, number];
      const da = depth(a) - NEAR * 2;
      const db = depth(b) - NEAR * 2;
      if (da >= 0) out.push([...a]);
      if (da * db < 0) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    });
    ctx.beginPath();
    out.forEach((p, i) => {
      this.point(...p);
      if (i === 0) ctx.moveTo(this.X, this.Y);
      else ctx.lineTo(this.X, this.Y);
    });
    ctx.closePath();
  }

  /** A line painted on the grass, as wide as it is. */
  private paint(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
    const long = Math.hypot(x2 - x1, y2 - y1);
    const nx = (-(y2 - y1) / long) * 0.07;
    const ny = ((x2 - x1) / long) * 0.07;
    this.shape(ctx, [[x1 + nx, y1 + ny, 0], [x2 + nx, y2 + ny, 0], [x2 - nx, y2 - ny, 0], [x1 - nx, y1 - ny, 0]]);
    ctx.fill();
  }

  private drawGround(ctx: CanvasRenderingContext2D): void {
    const stripe = L / 18;
    for (let i = -2; i < 19; i++) {
      ctx.fillStyle = GRASS[((i % 2) + 2) % 2] as string;
      const to = i === 18 ? L + 6 : (i + 1) * stripe;
      this.shape(ctx, [[i * stripe, -7, 0], [to, -7, 0], [to, W + 7, 0], [i * stripe, W + 7, 0]]);
      ctx.fill();
    }
    ctx.fillStyle = LINE;
    this.paint(ctx, L, 0, L, W);
    for (const y of [0, W]) this.paint(ctx, L / 2, y, L, y);
    for (const [deep, half] of [[BOX.depth, BOX.half], [5.5, 9.16]] as const) {
      this.paint(ctx, L - deep, MIDDLE - half, L - deep, MIDDLE + half);
      for (const s of [-1, 1]) this.paint(ctx, L - deep, MIDDLE + s * half, L, MIDDLE + s * half);
    }
    const spot = L - BOX.spot;
    this.paint(ctx, spot - 0.12, MIDDLE, spot + 0.12, MIDDLE);
    const open = Math.acos((BOX.depth - BOX.spot) / 9.15);
    for (let i = 0; i < 16; i++) {
      const a = Math.PI - open + (i * open) / 8;
      const b = a + open / 8;
      this.paint(ctx, spot + Math.cos(a) * 9.15, MIDDLE + Math.sin(a) * 9.15, spot + Math.cos(b) * 9.15, MIDDLE + Math.sin(b) * 9.15);
    }
    // Darker towards the bottom, where the eye does not have to go.
    const shade = ctx.createLinearGradient(0, this.height * 0.45, 0, this.height);
    shade.addColorStop(0, 'rgb(13 16 22 / 0)');
    shade.addColorStop(1, 'rgb(13 16 22 / 0.42)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /** The stand beyond the goal, out of focus, with the colours of who is in it. */
  private drawCrowd(ctx: CanvasRenderingContext2D, show: Show): void {
    const { shot, stands, stage, followed, right } = show;
    ctx.fillStyle = INK;
    ctx.fillRect(0, -this.height * ABOVE, this.width, this.height * (1 + ABOVE));
    // Ours is always on the left of the pitch, theirs on the right.
    const mine = shot.plan?.side ?? followed;
    const sector = mine === right ? stands.theirs : stands.ours;
    const [first, second] = this.colours.clubs[sector.side];
    const front = L + 7;
    ctx.fillStyle = '#1b2029';
    this.shape(ctx, [[front, -40, 0], [front, W + 40, 0], [front + 16, W + 40, 13], [front + 16, -40, 13]]);
    ctx.fill();
    // Drawn sharp on a sheet of its own, and blurred once: a filter on every arc stops the game for seconds.
    const sheet = document.createElement('canvas');
    sheet.width = ctx.canvas.width;
    sheet.height = ctx.canvas.height;
    const people = sheet.getContext('2d') as CanvasRenderingContext2D;
    people.setTransform(ctx.getTransform());
    for (let row = 0; row < 15; row++) {
      for (let i = 0; i < 150; i++) {
        const n = row * 150 + i;
        if (unitOf(stage.seed, n, 5) > 0.15 + 0.8 * sector.filled) continue;
        const u = unitOf(stage.seed, n, 6);
        this.point(front + 1 + row, -26 + i * 0.8 + u * 0.4, 1.5 + row * 0.8 + u * 0.3);
        people.globalAlpha = 0.4 + 0.35 * unitOf(stage.seed, n, 7);
        people.fillStyle = u < 0.4 ? first : u < 0.65 ? second : u < 0.85 ? '#59606e' : '#c9a68a';
        people.beginPath();
        people.arc(this.X, this.Y, this.S * 0.3, 0, Math.PI * 2);
        people.fill();
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = `blur(${(this.rem * 0.09).toFixed(1)}px)`;
    ctx.drawImage(sheet, 0, 0);
    ctx.restore();
    // The wall in front of them.
    ctx.fillStyle = '#12161d';
    this.shape(ctx, [[front, -40, 0], [front, W + 40, 0], [front, W + 40, 1.1], [front, -40, 1.1]]);
    ctx.fill();
    const dark = ctx.createLinearGradient(0, 0, 0, this.height * 0.4);
    dark.addColorStop(0, 'rgb(13 16 22 / 0.72)');
    dark.addColorStop(1, 'rgb(13 16 22 / 0.1)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, -this.height * ABOVE, this.width, this.height * (1 + ABOVE));
  }

  /* ----------------------------------------------------------------- people */

  /** Who is in the picture: the three who matter, and the nearest to the way of the ball. */
  private castPeople(show: Show): void {
    const { shot, stage } = show;
    const { x, y, last, strike } = shot;
    this.order.length = 0;
    this.looks.length = 0;
    const others: { i: number; far: number }[] = [];
    // The goalkeeper is always in sight, from the kick to the end.
    this.point(shot.keeper < 0 ? L : shot.of(x, shot.keeper, strike), shot.keeper < 0 ? MIDDLE : shot.of(y, shot.keeper, strike), 0);
    const [from, room] = [this.X, this.S];
    this.point(this.keeperX || L, this.keeperY || MIDDLE, 0);
    const [left, right] = [Math.min(from, this.X), Math.max(from, this.X)];
    const bx = shot.ballX[strike] as number;
    shot.bodies.forEach((b, i) => {
      const person = b.id ? stage.view0[b.side].people[b.id] : undefined;
      this.looks.push(this.lookOf(b, person));
      if (!b.on) return;
      if (i === shot.shooter || i === shot.keeper || i === shot.blocker) return void this.order.push(i);
      const px = shot.of(x, i, last);
      const py = shot.of(y, i, last);
      const deep = (px - this.cx) * this.ux + (py - this.cy) * this.uy;
      this.point(px, py, 0);
      if (deep < this.depth + 3 || this.X < -20 || this.X > this.width + 20 || b.slot === 0) return;
      const wide = room * 1.5 + this.S * 0.4;
      if (this.X > left - wide && this.X < right + wide) return;
      others.push({ i, far: Math.abs(this.aside(shot, px, py)) + (px < bx ? 6 : 0) });
    });
    others.sort((a, b) => a.far - b.far);
    for (const o of others.slice(0, stage.cfg.shotView.others)) this.order.push(o.i);
  }

  /** Metres of a point from the way of the ball. */
  private aside(shot: ShotScene, x: number, y: number): number {
    const ax = shot.ballX[shot.strike] as number;
    const ay = shot.ballY[shot.strike] as number;
    const dx = (shot.ballX[shot.last] as number) - ax;
    const dy = (shot.ballY[shot.last] as number) - ay;
    const d = Math.hypot(dx, dy) || 1;
    return ((x - ax) * dy - (y - ay) * dx) / -d;
  }

  /** He comes out on purpose. If not he is in front of his goal, also when on the pitch he is still on his way back. */
  private rushes = false;
  private guardX(x: number): number {
    return this.rushes ? x : Math.max(x, L - 2.2);
  }
  private guardY(y: number): number {
    return clamp(y, MIDDLE - GOAL.half + 0.8, MIDDLE + GOAL.half - 0.8);
  }

  /** Where the goalkeeper ends: hands on the ball when he saves, clear of it when he does not. */
  private castKeeper(shot: ShotScene): void {
    const { keeper: i, strike, last, outcome } = shot;
    this.stretch = this.keeperZ = 0;
    if (i < 0) return;
    this.rushes = shot.of(shot.x, i, last) < Math.min(L - 3, shot.of(shot.x, i, strike) - 1);
    const sx = this.guardX(shot.of(shot.x, i, strike));
    const sy = this.guardY(shot.of(shot.y, i, strike));
    let ex = this.guardX(shot.of(shot.x, i, last));
    let ey = this.guardY(shot.of(shot.y, i, last));
    const face = Math.atan2((shot.ballY[strike] as number) - sy, (shot.ballX[strike] as number) - sx);
    const rx = -Math.sin(face);
    const ry = Math.cos(face);
    // The ball as it goes past him.
    let n = strike;
    while (n < last && (shot.ballX[n] as number) < ex - 0.2) n++;
    const bx = shot.ballX[n] as number;
    const by = shot.ballY[n] as number;
    const bz = shot.ballZ[n] as number;
    if (outcome === 'save' || outcome === 'hold') {
      const d = (bx - sx) * rx + (by - sy) * ry;
      this.stretch = clamp((Math.abs(d) - 0.45) / 0.9, 0, 1) * Math.sign(d);
      const hand = this.stretch * REACH.right;
      const share = Math.abs(this.stretch);
      ex = bx - rx * hand + Math.cos(face + Math.PI) * REACH.forward * (1 - share);
      ey = by - ry * hand + Math.sin(face + Math.PI) * REACH.forward * (1 - share);
      this.keeperZ = clamp(bz - (REACH.chest + (REACH.up - REACH.chest) * share), -0.42, 1) * Math.max(share, 0.3);
    } else {
      const moved = (ex - sx) * rx + (ey - sy) * ry;
      this.stretch = clamp((Math.abs(moved) - 0.5) / 0.9, 0, 1) * Math.sign(moved);
      const ball = (bx - ex) * rx + (by - ey) * ry;
      if (bz < GOAL.height + 0.5 && outcome !== 'block') {
        const way = ball < 0 ? -1 : 1;
        const reach = this.stretch * way > 0 ? Math.abs(this.stretch) * (REACH.right + 0.1) : 0.35;
        const back = Math.max(0, reach + 0.5 - Math.abs(ball)) * way;
        ex -= rx * back;
        ey -= ry * back;
      }
      this.keeperZ = clamp(bz - REACH.up, -0.35, 0.6) * Math.abs(this.stretch);
    }
    this.keeperX = ex;
    this.keeperY = ey;
  }

  /* ---------------------------------------------------------------- picture */

  draw(show: Show, quality: Quality): void {
    const { ctx, ratio } = this;
    const { shot, stage, effects } = show;
    if (this.drawn !== shot.plan || this.canvas.clientWidth !== this.width || this.canvas.clientHeight !== this.height) this.prepare(show);
    if (this.width === 0 || this.height === 0) return;
    const time = shot.time;
    const n = shot.at(time);
    const flight = clamp((time - shot.strikeTime) / (shot.outcomeTime - shot.strikeTime), 0, 1);
    const after = Math.max(0, time - shot.outcomeTime);
    ctx.save();
    // It closes in on the goal while the ball flies: one picture made larger, nothing drawn again.
    this.point(L, MIDDLE, 1.2);
    const zoom = 1 + stage.cfg.shotView.push * ease((time - shot.strikeTime * 0.7) / (shot.outcomeTime - shot.strikeTime * 0.7));
    const k = ratio * zoom;
    ctx.setTransform(k, 0, 0, k, this.X * ratio * (1 - zoom), this.Y * ratio * (1 - zoom) + this.lift(shot, n, after) * ratio);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.back, 0, -this.height * ABOVE, this.width, this.height * (1 + ABOVE));
    const inside = shot.outcome === 'goal' && after > 0;
    const deep = this.ballDepth(shot, n, after);
    this.sortPeople(shot, n);
    this.drawShadows(shot, n);
    if (inside) this.drawBall(show, n, after, quality);
    this.drawNet(shot, after);
    this.drawFrame(shot, after, effects.amount);
    let ball = !inside;
    for (const i of this.order) {
      if (quality > 2 && i !== shot.shooter && i !== shot.keeper && i !== shot.blocker) continue;
      if (ball && (this.depths[i] as number) < deep) {
        this.drawBall(show, n, after, quality);
        ball = false;
      }
      this.drawPerson(show, i, n, flight, after, quality);
    }
    if (ball) this.drawBall(show, n, after, quality);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (inside && quality < 1 && after < 0.25 && effects.amount > 0) {
      ctx.globalAlpha = 0.2 * effects.amount * (1 - after / 0.25);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.restore();
  }

  /** How far the picture goes up after a ball about to leave it. */
  private lift(shot: ShotScene, n: number, after: number): number {
    if (n <= shot.strike) return 0;
    const { ball } = shot;
    const x = this.X;
    const y = this.Y;
    if (after > 0) this.point(ball.x, ball.y, ball.z);
    else this.point(shot.ballOf(shot.ballX, n), shot.ballOf(shot.ballY, n), shot.ballOf(shot.ballZ, n));
    const up = clamp(this.height * 0.14 - this.Y, 0, this.height * (ABOVE - 0.08));
    this.X = x;
    this.Y = y;
    return up;
  }

  private ballDepth(shot: ShotScene, n: number, after: number): number {
    const x = after > 0 ? shot.ball.x : shot.ballOf(shot.ballX, n);
    const y = after > 0 ? shot.ball.y : shot.ballOf(shot.ballY, n);
    // Held or saved: in front of him.
    return (x - this.cx) * this.ux + (y - this.cy) * this.uy - 0.5;
  }

  /** Farthest first. Nearly in order already: a few swaps at most. */
  private sortPeople(shot: ShotScene, n: number): void {
    const { order, depths } = this;
    for (const i of order) depths[i] = (shot.of(shot.x, i, n) - this.cx) * this.ux + (shot.of(shot.y, i, n) - this.cy) * this.uy;
    for (let a = 1; a < order.length; a++) {
      const i = order[a] as number;
      let b = a - 1;
      while (b >= 0 && (depths[order[b] as number] as number) < (depths[i] as number)) {
        order[b + 1] = order[b] as number;
        b--;
      }
      order[b + 1] = i;
    }
  }

  private drawShadows(shot: ShotScene, n: number): void {
    const { ctx } = this;
    ctx.fillStyle = 'rgb(0 0 0 / 0.3)';
    ctx.beginPath();
    for (const i of this.order) {
      this.place(shot, i, n);
      if (!this.point(this.wx, this.wy, 0)) continue;
      ctx.moveTo(this.X + this.S * 0.5, this.Y);
      ctx.ellipse(this.X, this.Y, this.S * 0.5, this.S * 0.13, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  private wx = 0;
  private wy = 0;
  /** Where somebody stands now. Nobody else is left on the way of the ball: it would go through him. */
  private place(shot: ShotScene, i: number, n: number): void {
    const { strike, last, first } = shot;
    let x = shot.of(shot.x, i, n);
    let y = shot.of(shot.y, i, n);
    if (i === shot.keeper) {
      const k = ease((n - strike) / Math.max(1, last - strike));
      x = this.guardX(x);
      y = this.guardY(y);
      x += (this.keeperX - this.guardX(shot.of(shot.x, i, last))) * k;
      y += (this.keeperY - this.guardY(shot.of(shot.y, i, last))) * k;
    } else if (i === shot.shooter) {
      // The ball is at his right foot when he kicks it.
      const dx = (shot.ballX[last] as number) - (shot.ballX[strike] as number);
      const dy = (shot.ballY[last] as number) - (shot.ballY[strike] as number);
      const d = Math.hypot(dx, dy) || 1;
      const tx = (shot.ballX[strike] as number) - (dx * 0.5 - dy * -0.12) / d;
      const ty = (shot.ballY[strike] as number) - (dy * 0.5 + dx * 0.12) / d;
      const fx = shot.of(shot.x, i, strike);
      const fy = shot.of(shot.y, i, strike);
      const shrink = Math.min(1, RUN / Math.max(0.01, Math.hypot(shot.of(shot.x, i, first) - fx, shot.of(shot.y, i, first) - fy)));
      x = n > strike ? tx : tx + (x - fx) * shrink;
      y = n > strike ? ty : ty + (y - fy) * shrink;
    } else if (i !== shot.blocker) {
      const off = this.aside(shot, x, y);
      const room = 0.95;
      if (Math.abs(off) < room && x > (shot.ballX[strike] as number)) {
        const dx = (shot.ballX[last] as number) - (shot.ballX[strike] as number);
        const dy = (shot.ballY[last] as number) - (shot.ballY[strike] as number);
        const d = Math.hypot(dx, dy) || 1;
        const push = (off < 0 ? -room : room) - off;
        x += (-dy / d) * push;
        y += (dx / d) * push;
      }
    }
    this.wx = x;
    this.wy = y;
  }

  private drawPerson(show: Show, i: number, n: number, flight: number, after: number, quality: Quality): void {
    const { shot } = show;
    const { pose } = this;
    const body = shot.bodies[i] as Body;
    this.place(shot, i, n);
    let face = shot.of(shot.face, i, Math.floor(n));
    const running = clamp((shot.speed(i, n) - 0.6) / 2.4, 0, 1) * (after > 0 ? Math.max(0, 1 - after * 4) : 1);
    const stride = Math.sin((shot.of(shot.run, i, n) * Math.PI) / 1.25 + i);
    pose.set(STAND);
    let z = 0;
    if (i === shot.shooter) {
      const run = clamp((n - shot.first) / Math.max(1, shot.strike - shot.first), 0, 1);
      const s = Math.sin((1 - run) * 9);
      blend(pose, s > 0 ? RUN_R : RUN_L, Math.abs(s) * 0.6 + 0.4);
      const goal = Math.atan2(
        (shot.ballY[shot.last] as number) - (shot.ballY[shot.strike] as number),
        (shot.ballX[shot.last] as number) - (shot.ballX[shot.strike] as number),
      );
      face += angleTo(face, goal) * ease(run * 1.4);
      const kick = show.shot.time - shot.strikeTime;
      blend(pose, BACKSWING, ease((run - 0.55) / 0.27));
      blend(pose, STRIKE, ease((run - 0.85) / 0.15));
      blend(pose, FOLLOW, ease(kick / 0.25));
      blend(pose, STAND, ease((kick - 0.6) / 0.5));
      if (after > 0) blend(pose, shot.outcome === 'goal' ? JOY : DESPAIR, ease((after - 0.15) / 0.35));
    } else if (i === shot.keeper) {
      face = Math.atan2((shot.ballY[shot.strike] as number) - this.wy, (shot.ballX[shot.strike] as number) - this.wx);
      const go = ease((flight - 0.2) / 0.8);
      const share = Math.abs(this.stretch);
      pose.set(READY);
      if (shot.outcome === 'save' || shot.outcome === 'hold') blend(pose, CATCH, go * (1 - share));
      else if (this.rushes) blend(pose, SPREAD, go);
      blend(pose, this.stretch > 0 ? DIVE_R : DIVE_L, go * share);
      z = this.keeperZ * go;
      // He comes down on his side.
      if (after > 0) z += (-0.36 - z) * ease(after / 0.45) * share;
    } else {
      blend(pose, stride > 0 ? RUN_R : RUN_L, running * Math.min(1, Math.abs(stride) * 1.4));
      if (i === shot.blocker) blend(pose, BLOCK, ease((flight - 0.25) / 0.6));
      else if (after > 0 && shot.outcome === 'goal' && body.side === shot.plan?.side) blend(pose, JOY, ease((after - 0.3) / 0.4));
    }
    // One foot is always on the grass, but for a goalkeeper who dives.
    if (i !== shot.keeper) z = 0.06 - Math.min(pose[FOOT_L * 3 + 2] as number, pose[FOOT_R * 3 + 2] as number);
    this.figure(show, i, body, face, z, quality);
  }

  /** Two joints joined by a round line. */
  private limb(a: number, b: number, width: number, colour: string, from = 0, to = 1): void {
    const { ctx, jx, jy } = this;
    const ax = jx[a] as number;
    const ay = jy[a] as number;
    const dx = (jx[b] as number) - ax;
    const dy = (jy[b] as number) - ay;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax + dx * from, ay + dy * from);
    ctx.lineTo(ax + dx * to, ay + dy * to);
    ctx.stroke();
  }

  /** The pose in `this.pose`, standing at (wx, wy) and looking along `face`. */
  private figure(show: Show, i: number, body: Body, face: number, z: number, quality: Quality): void {
    const { ctx, pose, jx, jy, wx, wy, colours } = this;
    if (!this.point(wx, wy, 1)) return;
    const s = this.S;
    const hx = Math.cos(face);
    const hy = Math.sin(face);
    for (let j = 0; j < JOINTS; j++) {
      const r = pose[j * 3] as number;
      const f = pose[j * 3 + 1] as number;
      this.point(wx + hx * f - hy * r, wy + hy * f + hx * r, (pose[j * 3 + 2] as number) + z);
      jx[j] = this.X;
      jy[j] = this.Y;
    }
    const keeper = body.slot === 0;
    const shirt = (keeper ? colours.keepers : colours.shirts)[body.side];
    const shorts = keeper ? '#23272f' : this.shorts[body.side];
    const { skin, hair, long, bald } = this.looks[i] as Look;
    /** Seen from behind. */
    const behind = hx * this.ux + hy * this.uy > 0;
    // Across the body in the picture: his right is on our right only from behind.
    const tx = (jx[NECK] as number) - (jx[HIP] as number);
    const ty = (jy[NECK] as number) - (jy[HIP] as number);
    const long2 = Math.hypot(tx, ty) || 1;
    const turn = Math.abs(hx * this.ux + hy * this.uy);
    const wide = s * (0.1 + 0.1 * turn) * (behind ? 1 : -1);
    const ax = (-ty / long2) * wide;
    const ay = (tx / long2) * wide;
    ctx.lineCap = ctx.lineJoin = 'round';
    // Legs, the farther one first.
    const rightFirst = (pose[FOOT_R * 3 + 1] as number) > (pose[FOOT_L * 3 + 1] as number) === behind;
    for (let leg = 0; leg < 2; leg++) {
      const right = (leg === 0) === rightFirst;
      const knee = right ? KNEE_R : KNEE_L;
      const foot = right ? FOOT_R : FOOT_L;
      const way = right ? 0.55 : -0.55;
      const hipX = jx[HIP] as number;
      const hipY = jy[HIP] as number;
      jx[HIP] = hipX + ax * way;
      jy[HIP] = hipY + ay * way;
      this.limb(HIP, knee, s * 0.15, skin);
      this.limb(knee, foot, s * 0.11, skin, 0, 0.2);
      this.limb(knee, foot, s * 0.12, shirt, 0.22, 0.92);
      this.limb(HIP, knee, s * 0.21, shorts, 0, 0.62);
      jx[HIP] = hipX;
      jy[HIP] = hipY;
      // The boot points where he looks.
      const fx = jx[foot] as number;
      const fy = jy[foot] as number;
      const toe = (hy * this.ux - hx * this.uy) * 0.17 * s;
      ctx.strokeStyle = INK;
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + toe, fy + (behind ? -1 : 1) * s * 0.03);
      ctx.stroke();
    }
    const front = (hand: number) => (pose[hand * 3 + 1] as number) > 0.12;
    // An arm held forward is beyond the body from behind, before it from the front.
    if (front(HAND_L) === behind) this.arm(-1, ax, ay, s, shirt, skin, keeper);
    if (front(HAND_R) === behind) this.arm(1, ax, ay, s, shirt, skin, keeper);
    const nx = jx[NECK] as number;
    const ny = jy[NECK] as number;
    const px = jx[HIP] as number;
    const py = jy[HIP] as number;
    this.limb(NECK, HEAD, s * 0.11, skin);
    ctx.fillStyle = ctx.strokeStyle = shirt;
    ctx.lineWidth = s * 0.12;
    ctx.beginPath();
    ctx.moveTo(nx - ax * 0.85, ny - ay * 0.85 + s * 0.06);
    ctx.lineTo(nx + ax * 0.85, ny + ay * 0.85 + s * 0.06);
    ctx.lineTo(px + ax * 0.62, py + ay * 0.62);
    ctx.lineTo(px - ax * 0.62, py - ay * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (quality < 2) {
      // One side in the shade, as in the faces.
      const way = ax >= 0 ? 1 : -1;
      ctx.fillStyle = 'rgb(0 0 0 / 0.15)';
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(nx + way * (ax * 0.85) + s * 0.06, ny + way * ay * 0.85 + s * 0.02);
      ctx.lineTo(px + way * (ax * 0.62) + s * 0.06, py + way * ay * 0.62 + s * 0.04);
      ctx.lineTo(px, py + s * 0.05);
      ctx.fill();
    }
    if (behind && turn > 0.6) this.number(body.number, shirt, (nx * 0.62 + px * 0.38), (ny * 0.62 + py * 0.38), Math.atan2(tx, -ty), s * 0.3);
    if (front(HAND_L) !== behind) this.arm(-1, ax, ay, s, shirt, skin, keeper);
    if (front(HAND_R) !== behind) this.arm(1, ax, ay, s, shirt, skin, keeper);
    this.head(jx[HEAD] as number, jy[HEAD] as number, s * 0.128, Math.atan2(tx, -ty), behind, skin, hair, long, bald);
    if (show.shot.outcome === 'hold' && i === show.shot.keeper) {
      this.handsX = ((jx[HAND_L] as number) + (jx[HAND_R] as number)) / 2;
      this.handsY = ((jy[HAND_L] as number) + (jy[HAND_R] as number)) / 2;
    }
  }
  private handsX = 0;
  private handsY = 0;

  private arm(way: 1 | -1, ax: number, ay: number, s: number, shirt: string, skin: string, keeper: boolean): void {
    const { ctx, jx, jy } = this;
    const elbow = way > 0 ? ELBOW_R : ELBOW_L;
    const hand = way > 0 ? HAND_R : HAND_L;
    const nx = jx[NECK] as number;
    const ny = jy[NECK] as number;
    jx[NECK] = nx + ax * way;
    jy[NECK] = ny + ay * way + s * 0.07;
    this.limb(NECK, elbow, s * 0.1, skin);
    this.limb(elbow, hand, s * 0.085, keeper ? shirt : skin);
    this.limb(NECK, elbow, s * 0.13, shirt, 0, keeper ? 1 : 0.7);
    jx[NECK] = nx;
    jy[NECK] = ny;
    ctx.fillStyle = keeper ? '#f2f3f5' : skin;
    ctx.beginPath();
    ctx.arc(jx[hand] as number, jy[hand] as number, s * (keeper ? 0.095 : 0.055), 0, Math.PI * 2);
    ctx.fill();
  }

  private head(x: number, y: number, r: number, tilt: number, behind: boolean, skin: string, hair: string, long: boolean, bald: boolean): void {
    const { ctx } = this;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (behind) {
      ctx.moveTo(x + r * 1.18, y + r * 0.15);
      ctx.arc(x, y + r * 0.15, r * 1.12, -0.18, 0.18);
      ctx.arc(x, y + r * 0.15, r * 1.12, Math.PI - 0.18, Math.PI + 0.18);
    }
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    if (behind) {
      if (bald) ctx.arc(x, y, r * 1.04, tilt - 0.15, tilt + Math.PI + 0.15);
      else {
        ctx.arc(x, y - r * 0.06, r * 1.06, tilt + Math.PI - 0.62, tilt + 0.62);
        ctx.quadraticCurveTo(x, y + r * (long ? 1.7 : 0.95), x - r * 0.86, y + r * 0.56);
      }
    } else if (!bald) {
      ctx.arc(x, y - r * 0.04, r * 1.05, tilt + Math.PI + 0.12, tilt - 0.12);
      ctx.quadraticCurveTo(x, y - r * 0.6, x - r, y - r * 0.12);
    }
    ctx.fill();
  }

  private number(value: number, shirt: string, x: number, y: number, tilt: number, size: number): void {
    // Smaller than the smallest text of the game it could not be read.
    if (size < this.rem * 0.875) return;
    const { ctx } = this;
    const px = Math.round(size);
    let font = this.fonts.get(px);
    if (!font) this.fonts.set(px, (font = `800 ${px}px system-ui, sans-serif`));
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ringOf(shirt);
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillText(NUMBERS[value] ?? '', 0, 0);
    ctx.rotate(-tilt);
    ctx.translate(-x, -y);
  }

  /* ---------------------------------------------------------- goal and ball */

  /** How far a thread of the net is pushed where the ball is in it. */
  private bulge(shot: ShotScene, after: number, y: number, z: number): number {
    if (shot.outcome !== 'goal' || after <= 0) return 0;
    const dy = y - shot.ball.y;
    const dz = z - shot.ball.z;
    const push = Math.min(1, after / 0.16) * (0.75 * Math.exp(-after * 1.1) + 0.3 * Math.exp(-after * 2) * Math.sin(after * 13));
    return 1.7 * push * Math.exp(-(dy * dy + dz * dz) / 1.6);
  }

  private netPoint(shot: ShotScene, after: number, y: number, up: number, start: boolean): void {
    const { ctx } = this;
    // From the ground at the back up to the roof, which comes forward to the bar.
    const z = GOAL.height * up;
    const deep = GOAL.depth - 1.1 * up * up;
    // Pushed back, and open around the ball: from the front that is what is seen.
    const push = this.bulge(shot, after, y, z);
    this.point(L + deep + push, y + (y - shot.ball.y) * push * 0.45, z + ((z - shot.ball.z) * 0.45 + 0.12) * push);
    if (start) ctx.moveTo(this.X, this.Y);
    else ctx.lineTo(this.X, this.Y);
  }

  private drawNet(shot: ShotScene, after: number): void {
    const { ctx } = this;
    this.point(L, MIDDLE, 0);
    ctx.strokeStyle = 'rgb(235 240 245 / 0.42)';
    ctx.lineWidth = Math.max(0.7, this.S * 0.022);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= ACROSS; i++) {
      const y = MIDDLE - GOAL.half + (i * 2 * GOAL.half) / ACROSS;
      for (let j = 0; j <= UP; j++) this.netPoint(shot, after, y, j / UP, j === 0);
      this.point(L, y, GOAL.height);
      ctx.lineTo(this.X, this.Y);
    }
    for (let j = 0; j <= UP; j++) {
      this.point(L, MIDDLE - GOAL.half, (GOAL.height * j) / UP);
      ctx.moveTo(this.X, this.Y);
      for (let i = 0; i <= ACROSS; i++) this.netPoint(shot, after, MIDDLE - GOAL.half + (i * 2 * GOAL.half) / ACROSS, j / UP, false);
      this.point(L, MIDDLE + GOAL.half, (GOAL.height * j) / UP);
      ctx.lineTo(this.X, this.Y);
    }
    ctx.stroke();
  }

  /** Posts and bar: they shake and light up when they are hit. */
  private drawFrame(shot: ShotScene, after: number, amount: number): void {
    const { ctx } = this;
    const hit = shot.outcome === 'woodwork' && after > 0 ? Math.max(0, 1 - after / 0.9) : 0;
    const off = hit * amount * 0.05 * Math.sin(after * 70);
    this.point(L, MIDDLE, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, this.S * 0.13);
    ctx.strokeStyle = hit > 0 ? '#ffe58a' : '#ffffff';
    ctx.beginPath();
    this.point(L, MIDDLE - GOAL.half, 0);
    ctx.moveTo(this.X, this.Y);
    this.point(L, MIDDLE - GOAL.half + off, GOAL.height + off);
    ctx.lineTo(this.X, this.Y);
    this.point(L, MIDDLE + GOAL.half + off, GOAL.height - off);
    ctx.lineTo(this.X, this.Y);
    this.point(L, MIDDLE + GOAL.half, 0);
    ctx.lineTo(this.X, this.Y);
    ctx.stroke();
    if (hit > 0) {
      this.point(shot.ballX[shot.last] as number, shot.ballY[shot.last] as number, shot.ballZ[shot.last] as number);
      this.ring(1 - hit, '#ffe58a');
    }
  }

  /** A ring that opens where something has just been stopped. */
  private ring(t: number, colour: string): void {
    const { ctx } = this;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, this.S * 0.07 * (1 - t * 0.5));
    ctx.beginPath();
    ctx.arc(this.X, this.Y, this.S * (0.3 + t * 0.9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawBall(show: Show, n: number, after: number, quality: Quality): void {
    const { ctx } = this;
    const { shot } = show;
    const { ball } = shot;
    const a = show.shotBlend;
    let x = shot.ballOf(shot.ballX, n);
    let y = shot.ballOf(shot.ballY, n);
    let z = shot.ballOf(shot.ballZ, n);
    if (after > 0) {
      x = ball.px + (ball.x - ball.px) * a;
      y = ball.py + (ball.y - ball.py) * a;
      z = ball.pz + (ball.z - ball.pz) * a;
    } else if (n > shot.strike && quality < 2) this.trail(shot, n);
    const saved = (shot.outcome === 'save' || shot.outcome === 'hold' || shot.outcome === 'block') && after > 0 && after < 0.5;
    if (saved) {
      this.point(shot.ballX[shot.last] as number, shot.ballY[shot.last] as number, shot.ballZ[shot.last] as number);
      this.ring(after / 0.5, '#8fe3ff');
    }
    if (!this.point(x, y, 0)) return;
    const near = this.S;
    ctx.fillStyle = 'rgb(0 0 0 / 0.38)';
    ctx.beginPath();
    ctx.ellipse(this.X, this.Y, near * (0.16 + z * 0.02), near * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    this.point(x, y, z + 0.13);
    let bx = this.X;
    let by = this.Y;
    if (shot.outcome === 'hold' && after > 0) {
      bx = this.handsX;
      by = this.handsY;
    }
    // Larger than it is when far: it has to be followed.
    const r = Math.max(this.rem * 0.36, near * 0.14);
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (r < this.rem * 0.42) return;
    const spin = n * 0.35;
    ctx.fillStyle = INK;
    for (let i = 0; i < 3; i++) {
      const w = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(w) * r * 0.55, by + Math.sin(w) * r * 0.55, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private trail(shot: ShotScene, n: number): void {
    const { ctx, rem } = this;
    ctx.strokeStyle = '#fff7d6';
    ctx.lineCap = 'round';
    for (let i = TRAIL; i > 0; i--) {
      const from = Math.max(shot.strike, n - i);
      const to = Math.max(shot.strike, n - i + 1);
      if (to <= from) continue;
      const k = 1 - i / (TRAIL + 1);
      ctx.globalAlpha = 0.6 * k;
      this.point(shot.ballOf(shot.ballX, from), shot.ballOf(shot.ballY, from), shot.ballOf(shot.ballZ, from) + 0.13);
      ctx.lineWidth = Math.max(rem * 0.36, this.S * 0.14) * 1.5 * k;
      ctx.beginPath();
      ctx.moveTo(this.X, this.Y);
      this.point(shot.ballOf(shot.ballX, to), shot.ballOf(shot.ballY, to), shot.ballOf(shot.ballZ, to) + 0.13);
      ctx.lineTo(this.X, this.Y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
