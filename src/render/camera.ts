/**
 * Camera of the 2D pitch (sez. 16.5): it follows the ball with inertia, closes in near the goal and shakes
 * on goals and woodwork. Pure: one step per tick, in metres of the model.
 */
import type { StageConfig } from '@/data/schemas/presentation';
import { TICK, type Cue, type Stage } from './director';
import { clamp, MIDDLE, PITCH } from './pitch';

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
    else if (cue.kind === 'woodwork') this.trauma = Math.max(this.trauma, shake[cue.part]);
    else if (cue.kind === 'save') this.trauma = Math.max(this.trauma, shake.save);
  }

  reset(): void {
    this.x = this.px = PITCH.length / 2;
    this.y = this.py = MIDDLE;
    this.zoom = this.pzoom = 1;
    this.vx = this.vy = this.vz = this.trauma = 0;
    this.sx = this.sy = this.psx = this.psy = 0;
  }

  tick(stage: Stage): void {
    this.px = this.x;
    this.py = this.y;
    this.pzoom = this.zoom;
    this.psx = this.sx;
    this.psy = this.sy;
    if (this.still) return this.reset();
    const { follow, zoomFollow, ahead, zoom, shake, towardsGoal } = this.cfg;
    const { ball } = stage;
    this.vz += (zoomFollow * zoomFollow * (zoom[stage.view] - this.zoom) - 2 * zoomFollow * this.vz) * TICK;
    this.zoom = Math.max(1, this.zoom + this.vz * TICK);
    const goal = towardsGoal[stage.view];
    const gx = stage.x(stage.attacking, PITCH.length);
    const moving = ball.mode === 'dead' ? 0 : ahead;
    let tx = ball.x + clamp(ball.vx * moving, -9, 9);
    let ty = ball.y + clamp(ball.vy * moving, -6, 6);
    tx += (gx - tx) * goal;
    ty += (MIDDLE - ty) * goal;
    // Never beyond the edges of the picture.
    const w = VIEW.width / this.zoom / 2;
    const h = VIEW.height / this.zoom / 2;
    tx = clamp(tx, w - MARGIN, PITCH.length + MARGIN - w);
    ty = clamp(ty, h - MARGIN, PITCH.width + MARGIN - h);
    this.vx += (follow * follow * (tx - this.x) - 2 * follow * this.vx) * TICK;
    this.vy += (follow * follow * (ty - this.y) - 2 * follow * this.vy) * TICK;
    this.x = clamp(this.x + this.vx * TICK, w - MARGIN, PITCH.length + MARGIN - w);
    this.y = clamp(this.y + this.vy * TICK, h - MARGIN, PITCH.width + MARGIN - h);
    this.t += TICK;
    this.trauma = Math.max(0, this.trauma - shake.decay * TICK * (0.35 + this.trauma));
    const amount = this.trauma * this.trauma * shake.metres * this.shake;
    this.sx = amount * Math.sin(this.t * shake.rate);
    this.sy = amount * Math.sin(this.t * shake.rate * 1.37 + 1);
  }
}
