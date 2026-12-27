/**
 * What the outcomes look like (sez. 16.5): each has its own sign. Goal = flash, net and particles; woodwork =
 * the frame shakes and sparks; save = ring on the goalkeeper; shots and long balls leave a trail, passes a line.
 * Pure state, one step per tick, fixed pools: nothing is allocated while the match runs.
 */
import type { StageConfig } from '@/data/schemas/presentation';
import type { Side } from '@/sim/football/liveTypes';
import { TICK, type Cue, type Stage } from './director';
import type { Body } from './motion';
import { PITCH, unitOf } from './pitch';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds left; 0 = free. */
  life: number;
  size: number;
  /** 0 and 1 = the two colours of the side, 2 = white. */
  colour: number;
}

export const TRAIL = 16;

export class Effects {
  /** Seconds left of each sign (0 = nothing to draw). */
  flash = 0;
  net = 0;
  frame = 0;
  spark = 0;
  ring = 0;
  pass = 0;
  /** Side that has just scored: colour of the particles, end of the net. */
  scorer: Side = 'home';
  netX = 0;
  netY = 0;
  frameX = 0;
  frameY = 0;
  ringBody: Body | null = null;
  passFrom = { x: 0, y: 0 };
  passTo = { x: 0, y: 0 };
  readonly particles: Particle[];
  /** Last places of the ball, newest at `head`; `trail` = how visible it is (0-1). */
  readonly trailX = new Float32Array(TRAIL);
  readonly trailY = new Float32Array(TRAIL);
  readonly trailZ = new Float32Array(TRAIL);
  head = 0;
  trail = 0;

  /** @param amount share of flash and particles wanted in the settings (0-1) */
  constructor(
    private readonly cfg: StageConfig['effects'],
    public amount: number,
  ) {
    this.particles = Array.from({ length: cfg.maxParticles }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 1, colour: 0,
    }));
  }

  take(cue: Cue, stage: Stage): void {
    const { cfg } = this;
    switch (cue.kind) {
      case 'cut':
        this.clear();
        break;
      case 'goal':
        this.flash = cfg.flash;
        this.net = cfg.net;
        this.scorer = cue.side;
        this.netX = cue.x;
        this.netY = cue.y;
        this.burst(cue.x, cue.y, Math.round(cfg.particles * this.amount), stage);
        break;
      case 'woodwork':
        this.frame = cfg.frame;
        this.spark = cfg.spark;
        this.frameX = cue.x;
        this.frameY = cue.y;
        break;
      case 'save':
        this.ring = cfg.ring;
        this.ringBody = cue.body;
        break;
      case 'pass':
        this.pass = cfg.passLine;
        this.passFrom.x = cue.x;
        this.passFrom.y = cue.y;
        this.passTo.x = cue.toX;
        this.passTo.y = cue.toY;
        break;
      case 'strike':
        this.trail = 1;
        break;
      default:
    }
  }

  private clear(): void {
    this.flash = this.net = this.frame = this.spark = this.ring = this.pass = this.trail = 0;
    for (const p of this.particles) p.life = 0;
  }

  private burst(x: number, y: number, count: number, stage: Stage): void {
    const { cfg } = this;
    const { particle } = cfg;
    const [slow, fast] = particle.up;
    const [small, big] = particle.size;
    // Out of the goal, towards the pitch.
    const out = x > PITCH.length / 2 ? Math.PI : 0;
    for (let i = 0; i < Math.min(count, this.particles.length); i++) {
      const p = this.particles[i] as Particle;
      const a = out + (unitOf(stage.seed, stage.now, i * 3) - 0.5) * particle.spread;
      const v = cfg.particleSpeed * (0.25 + 0.75 * unitOf(stage.seed, stage.now, i * 3 + 1));
      const u = unitOf(stage.seed, stage.now, i * 3 + 2);
      p.x = x;
      p.y = y;
      p.z = 1;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.vz = slow + u * (fast - slow);
      p.life = cfg.particleLife * (0.55 + 0.45 * u);
      p.size = small + (big - small) * unitOf(stage.seed, i, 77);
      p.colour = i % 5 === 4 ? 2 : i % 2;
    }
  }

  tick(stage: Stage): void {
    const down = (v: number) => (v > 0 ? Math.max(0, v - TICK) : 0);
    this.flash = down(this.flash);
    this.net = down(this.net);
    this.frame = down(this.frame);
    this.spark = down(this.spark);
    this.ring = down(this.ring);
    this.pass = down(this.pass);
    const { ball } = stage;
    this.head = (this.head + 1) % TRAIL;
    this.trailX[this.head] = ball.x;
    this.trailY[this.head] = ball.y;
    this.trailZ[this.head] = ball.z;
    // Shots and long balls only.
    const flying = ball.mode === 'flight' && (ball.loft > 1.2 || stage.danger === 3);
    this.trail = flying ? Math.min(1, this.trail + TICK / 0.08) : Math.max(0, this.trail - TICK / this.cfg.trail);
    const { drag, gravity, bounce } = this.cfg.particle;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= TICK;
      p.vx *= 1 - drag * TICK;
      p.vy *= 1 - drag * TICK;
      p.vz -= gravity * TICK;
      p.x += p.vx * TICK;
      p.y += p.vy * TICK;
      p.z += p.vz * TICK;
      if (p.z < 0) {
        p.z = 0;
        p.vx *= bounce;
        p.vy *= bounce;
      }
    }
  }
}
