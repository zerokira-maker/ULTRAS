/**
 * Camera of the 2D pitch (sez. 16.5): wide and calm in open play, it opens early towards the goal under attack,
 * closes in on a chance, stays a moment on who made the difference and shakes on goals and woodwork.
 * It never jumps but for a cut. Pure: one step per tick, in metres of the model.
 */
import type { StageConfig } from '@/data/schemas/presentation';
import { TICK, type Cue, type Stage, type View } from './director';
import type { Body } from './motion';
import { clamp, GOAL, MIDDLE, PITCH } from './pitch';

/** Metres around the lines, so that the goals and a ball gone out stay visible. */
export const MARGIN = 3;
export const VIEW = { width: PITCH.length + 2 * MARGIN, height: PITCH.width + 2 * MARGIN } as const;

export class Camera {
  x: number = PITCH.length / 2;
  y: number = MIDDLE;
  zoom = 1;
  px = this.x;
  py = this.y;
  pzoom = 1;
  /** Offset of the shake (metres) now and one tick ago. */
  sx = 0;
  sy = 0;
  psx = 0;
  psy = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  /** Where it wants to be. */
  private tx = this.x;
  private ty = this.y;
  private tz = 1;
  /** The same, eased: a new view starts the movement gently. */
  private ex = this.x;
  private ey = this.y;
  private ez = 1;
  /** The goalkeeper or the piece of the frame it stays on, for how long still. */
  private body: Body | null = null;
  private spotX = 0;
  private spotY = 0;
  private dwell = 0;
  private hurry = 0;
  private trauma = 0;
  private t = 0;

  /**
   * @param still the whole pitch, never moving (reduced motion)
   * @param shake share of the shake wanted in the settings (0-1)
   */
  constructor(
    private readonly cfg: StageConfig['camera'],
    public still: boolean,
    public shake: number,
  ) {}

  take(cue: Cue): void {
    const { shake } = this.cfg;
    if (cue.kind === 'cut') this.reset();
    else if (cue.kind === 'goal') this.trauma = Math.max(this.trauma, shake.goal);
    else if (cue.kind === 'woodwork') {
      this.trauma = Math.max(this.trauma, shake[cue.part]);
      this.stay(null, cue.x, cue.y);
    } else if (cue.kind === 'save') {
      this.trauma = Math.max(this.trauma, shake.save);
      this.stay(cue.body, cue.body.x, cue.body.y);
    }
  }

  private stay(body: Body | null, x: number, y: number): void {
    this.body = body;
    this.spotX = x;
    this.spotY = y;
    this.dwell = this.cfg.dwell;
  }

  reset(): void {
    this.x = this.px = this.tx = this.ex = PITCH.length / 2;
    this.y = this.py = this.ty = this.ey = MIDDLE;
    this.zoom = this.pzoom = this.tz = this.ez = 1;
    this.vx = this.vy = this.vz = this.trauma = this.dwell = this.hurry = 0;
    this.sx = this.sy = this.psx = this.psy = 0;
  }

  /** A cut: straight to where it wants to be. */
  snap(stage: Stage): void {
    if (this.still) return;
    this.aim(stage);
    this.zoom = this.pzoom = this.ez = this.tz;
    this.x = this.px = this.ex = this.tx;
    this.y = this.py = this.ey = this.ty;
    this.vx = this.vy = this.vz = 0;
  }

  tick(stage: Stage): void {
    this.px = this.x;
    this.py = this.y;
    this.pzoom = this.zoom;
    this.psx = this.sx;
    this.psy = this.sy;
    if (this.still) return this.reset();
    const { follow, zoomFollow, shake } = this.cfg;
    const view = this.aim(stage);
    if (this.dwell > 0) this.dwell -= TICK;
    // The nearer the ball is to the edge of the picture, the faster it goes after it.
    const { ball } = stage;
    const edge = this.dwell > 0 ? 0 : Math.max((2 * Math.abs(ball.x - this.x)) / VIEW.width, (2 * Math.abs(ball.y - this.y)) / VIEW.height) * this.zoom;
    this.hurry += (this.cfg.hurry * clamp((edge - 0.45) / 0.45, 0, 1) - this.hurry) * TICK * 5;
    const hurry = 1 + this.hurry;
    const soft = this.cfg.soften * TICK;
    this.ex += (this.tx - this.ex) * soft;
    this.ey += (this.ty - this.ey) * soft;
    this.ez += (this.tz - this.ez) * soft;
    const f = follow[view] * hurry;
    const zf = zoomFollow[view] * (this.tz < this.zoom ? hurry : 1);
    this.vz += (zf * zf * (this.ez - this.zoom) - 2 * zf * this.vz) * TICK;
    this.zoom = Math.max(1, this.zoom + this.vz * TICK);
    // Never beyond the edges of the picture: the target neither, so that it slows down before them.
    const w = VIEW.width / this.zoom / 2;
    const h = VIEW.height / this.zoom / 2;
    const toX = clamp(this.ex, w - MARGIN, PITCH.length + MARGIN - w);
    const toY = clamp(this.ey, h - MARGIN, PITCH.width + MARGIN - h);
    this.vx += (f * f * (toX - this.x) - 2 * f * this.vx) * TICK;
    this.vy += (f * f * (toY - this.y) - 2 * f * this.vy) * TICK;
    this.x = clamp(this.x + this.vx * TICK, w - MARGIN, PITCH.length + MARGIN - w);
    this.y = clamp(this.y + this.vy * TICK, h - MARGIN, PITCH.width + MARGIN - h);
    // Stopped by an edge: no speed is kept for later.
    this.vx = (this.x - this.px) / TICK;
    this.vy = (this.y - this.py) / TICK;
    this.t += TICK;
    this.trauma = Math.max(0, this.trauma - shake.decay * TICK * (0.35 + this.trauma));
    const amount = this.trauma * this.trauma * shake.metres * this.shake;
    this.sx = amount * Math.sin(this.t * shake.rate);
    this.sy = amount * Math.sin(this.t * shake.rate * 1.37 + 1);
  }

  /** What has to be in the picture now; returns the view it is framed as. */
  private aim(stage: Stage): View {
    const { cfg } = this;
    const { ball, owner, focus } = stage;
    let view = stage.view;
    let x = ball.x;
    let y = ball.y;
    let zoom = cfg.zoom[view];
    if (this.dwell > 0 || (view === 'goal' && focus)) {
      // Who made it, for a moment.
      const body = this.dwell > 0 ? this.body : focus;
      x = body ? body.x : this.spotX;
      y = body ? body.y : this.spotY;
      view = 'goal';
      zoom = cfg.zoom.goal;
    } else if (view === 'play') {
      // It moves only when the ball leaves the middle of the picture: short passes do not drag it along.
      x = this.tx + Math.sign(ball.x - this.tx) * Math.max(0, Math.abs(ball.x - this.tx) - cfg.calm);
      y = this.ty + Math.sign(ball.y - this.ty) * Math.max(0, Math.abs(ball.y - this.ty) - cfg.calm);
    } else if (view !== 'goal') {
      // Ball, who has it and the goal, as close as they allow.
      const gx = stage.x(stage.attacking, PITCH.length);
      const left = Math.min(ball.x, gx, owner?.x ?? ball.x);
      const right = Math.max(ball.x, gx, owner?.x ?? ball.x);
      const top = Math.min(ball.y, MIDDLE - GOAL.half, owner?.y ?? ball.y);
      const bottom = Math.max(ball.y, MIDDLE + GOAL.half, owner?.y ?? ball.y);
      x = (left + right) / 2;
      y = (top + bottom) / 2;
      zoom = Math.max(1, Math.min(zoom, VIEW.width / (right - left + 2 * cfg.margin), VIEW.height / (bottom - top + 2 * cfg.margin)));
    }
    const w = VIEW.width / zoom / 2;
    const h = VIEW.height / zoom / 2;
    this.tz = zoom;
    this.tx = clamp(x, w - MARGIN, PITCH.length + MARGIN - w);
    this.ty = clamp(y, h - MARGIN, PITCH.width + MARGIN - h);
    return view;
  }
}
