/**
 * Draws the two sectors beside the pitch (stands.ts): ours on the left, theirs on the right. The supporters are
 * small pictures made once, in the colours of the club; each sector has its own canvas and only one of the
 * two is drawn again per frame, so that a full stand costs as little as an empty one.
 */
import type { Side } from '@/sim/football/liveTypes';
import type { StandsConfig } from '@/data/schemas/presentation';
import { PRESENTATION } from '@/data/presentation';
import { ringOf, unitOf } from './pitch';
import type { Sector, Stands } from './stands';
import type { Quality } from './pitchCanvas';

const POSES = ['still', 'up', 'clap', 'down', 'scarf', 'whistle'] as const;
type Pose = 0 | 1 | 2 | 3 | 4 | 5;
/** Shirts: the two colours of the club, a dark jacket. */
const COATS = 4;
const SKINS = ['#e3b591', '#c98f66', '#f0c9a8'] as const;
const STEPS = '#3b4554';
const SEAT = '#4b586b';

const layer = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D];
};

interface Drawn {
  sector: 'ours' | 'theirs';
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Empty steps, and the pictures of the supporters (a row per coat, a column per pose). */
  steps: HTMLCanvasElement;
  people: HTMLCanvasElement;
  fresh: boolean;
}

export class StandsPainter {
  private readonly cfg: StandsConfig = PRESENTATION.stands;
  private drawn: Drawn[] = [];
  private width = 0;
  private height = 0;
  private ratio = 1;
  private cols = 0;
  private rows = 0;
  private seatW = 0;
  private seatH = 0;
  private turn = 0;

  constructor(private readonly clubs: Record<Side, readonly [string, string]>) {}

  /** Room beside the pitch, in CSS pixels. */
  resize(width: number, height: number, ratio: number, rem: number): void {
    this.width = Math.max(0, Math.floor(width) - 4);
    this.height = height;
    this.ratio = ratio;
    this.cols = Math.floor(this.width / (this.cfg.seat.width * rem));
    this.rows = Math.floor(height / (this.cfg.seat.height * rem));
    this.drawn = [];
    if (this.cols < 1 || this.rows < 1) return;
    this.seatW = this.width / this.cols;
    this.seatH = height / this.rows;
  }

  private prepare(sector: Sector, which: 'ours' | 'theirs'): Drawn {
    const { width, height, ratio, seatW, seatH } = this;
    const [canvas, ctx] = layer(width * ratio, height * ratio);
    const [steps, s] = layer(width * ratio, height * ratio);
    s.setTransform(ratio, 0, 0, ratio, 0, 0);
    s.fillStyle = STEPS;
    s.fillRect(0, 0, width, height);
    for (let r = 0; r < this.rows; r++) {
      s.fillStyle = 'rgb(0 0 0 / 0.28)';
      s.fillRect(0, (r + 1) * seatH - 1.5, width, 1.5);
      s.fillStyle = SEAT;
      for (let c = 0; c < this.cols; c++) s.fillRect(c * seatW + seatW * 0.2, (r + 0.55) * seatH, seatW * 0.6, seatH * 0.3);
    }
    const [people, p] = layer(seatW * POSES.length * ratio, seatH * 1.5 * COATS * ratio);
    const [first, second] = this.clubs[sector.side];
    const coats = [first, second, '#1b2029', first];
    for (let coat = 0; coat < COATS; coat++)
      for (let pose = 0; pose < POSES.length; pose++) {
        p.setTransform(ratio * seatW, 0, 0, ratio * seatW, pose * seatW * ratio, coat * seatH * 1.5 * ratio);
        supporter(p, pose as Pose, coats[coat] as string, first, second, SKINS[coat % SKINS.length] as string, (seatH * 1.5) / seatW);
      }
    return { sector: which, canvas, ctx, steps, people, fresh: false };
  }

  draw(ctx: CanvasRenderingContext2D, stands: Stands, now: number, quality: Quality, width: number, still: boolean): void {
    if (this.cols < 1 || this.rows < 1) return;
    if (this.drawn.length === 0) this.drawn = [this.prepare(stands.ours, 'ours'), this.prepare(stands.theirs, 'theirs')];
    this.turn = 1 - this.turn;
    this.drawn.forEach((d, i) => {
      if (!d.fresh || i === this.turn || still) {
        this.paint(d, stands[d.sector], now / 60, quality, still);
        d.fresh = true;
      }
      ctx.drawImage(d.canvas, i === 0 ? 0 : width - this.width, 0, this.width, this.height);
    });
  }

  private paint(d: Drawn, s: Sector, seconds: number, quality: Quality, still: boolean): void {
    const { ctx } = d;
    const { ratio, cols, rows, seatW, seatH, cfg } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(d.steps, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (s.filled === 0) return;
    const seed = s.side === 'home' ? 11 : 23;
    const level = s.level / 100;
    const jump = (cfg.jump.min + (cfg.jump.max - cfg.jump.min) * level) * seatH;
    const moving = cfg.moving.min + (cfg.moving.max - cfg.moving.min) * level;
    const singing = s.mood === 'chant' || s.mood === 'clap';
    // The beat: up on it, down halfway. Without a chant everybody sways at his own pace.
    const beat = s.beat % 1;
    const bounce = Math.abs(Math.sin(beat * Math.PI));
    const cards = s.mood === 'choreography' && (s.drawing === 'cards' || s.drawing === 'levels');
    const cw = d.people.width / POSES.length;
    const ch = d.people.height / COATS;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const u = unitOf(seed, i, 1);
        if (u >= s.filled) continue;
        const v = unitOf(seed, i, 2);
        const lively = v < moving;
        let pose: Pose = 0;
        let up = 0;
        switch (s.mood) {
          case 'joy':
            pose = 1;
            up = Math.abs(Math.sin(seconds * 9 + v * 3)) * cfg.jump.max * seatH * 1.3;
            break;
          case 'grief':
            pose = v < 0.75 ? 3 : 0;
            break;
          case 'gasp':
            pose = v < 0.8 ? 3 : 1;
            break;
          case 'chant':
            pose = lively ? (v < moving * 0.35 && beat < 0.5 ? 1 : 2) : 0;
            up = lively ? bounce * jump : 0;
            break;
          case 'clap':
            pose = lively && beat < 0.45 ? 2 : 0;
            up = lively ? bounce * jump * 0.4 : 0;
            break;
          case 'whistle':
            pose = v < 0.7 ? 5 : 1;
            break;
          case 'protest':
            pose = v < 0.6 ? 1 : 5;
            up = v < 0.6 ? Math.max(0, Math.sin(seconds * 6 + v * 9)) * seatH * 0.12 : 0;
            break;
          case 'choreography':
            pose = s.drawing === 'scarves' ? 4 : 0;
            break;
          case 'flags':
          case 'pyro':
          case 'banner':
            pose = lively ? 1 : 0;
            up = lively ? Math.max(0, Math.sin(seconds * 5 + v * 6)) * jump * 0.6 : 0;
            break;
          case 'silence':
            break;
          default:
            up = lively ? Math.max(0, Math.sin(seconds * (1.6 + v * 1.8) + u * 40)) * jump * 0.35 : 0;
            pose = lively && v < moving * 0.12 ? 2 : 0;
        }
        // Simple supporters: they stand still, only the whole sector moves on the beat.
        if (still) up = 0;
        else if (quality >= 3) up = singing || s.mood === 'joy' ? bounce * jump * (r % 2 ? 1 : 0.4) : 0;
        const x = c * seatW;
        const y = (r - 0.5) * seatH - up;
        if (cards) {
          this.card(ctx, s, seconds, i, r, c, x, y);
          continue;
        }
        const coat = Math.floor(unitOf(seed, i, 3) * COATS);
        ctx.drawImage(d.people, pose * cw, coat * ch, cw, ch, x, y, seatW, seatH * 1.5);
      }
    }
    this.overlay(ctx, s, still ? 0 : seconds, seed);
  }

  /** Mosaic: everybody holds up a card; when it fails half of them are the wrong way round. */
  private card(ctx: CanvasRenderingContext2D, s: Sector, seconds: number, i: number, r: number, c: number, x: number, y: number): void {
    const { seatW, seatH, rows, cols } = this;
    const [first, second] = this.clubs[s.side];
    const up = Math.min(1, Math.max(0, s.spent * 1.6 - r * 0.05));
    const wrong = s.failed && unitOf(97, i, 4) < 0.45;
    const middle = Math.abs(r - rows / 2) / rows + (Math.abs(c - (cols - 1) / 2) / cols) * 0.5 < 0.24;
    ctx.fillStyle = middle !== wrong ? second : first;
    if (wrong && i % 3 === 0) return;
    const h = seatH * 0.82 * up;
    ctx.fillRect(x + 0.6, y + seatH * 0.5 + (seatH * 0.82 - h) + Math.sin(seconds * 2 + i) * 0.5, seatW - 1.2, h);
  }

  /** Flags, cloths, smoke and banners over the people. */
  private overlay(ctx: CanvasRenderingContext2D, s: Sector, seconds: number, seed: number): void {
    const { cfg, width: w, height: h, seatH } = this;
    const [first, second] = this.clubs[s.side];
    const places = this.cols * this.rows * s.filled;
    const open = Math.min(1, s.spent * 0.9);
    const quiet = s.mood === 'silence' || s.mood === 'grief';
    const drawing = s.mood === 'choreography' ? s.drawing : null;
    if (drawing === 'cloth' || drawing === 'levels') {
      // A cloth over the sector, unrolled from the top; when it fails it stops halfway, crooked.
      const down = (s.failed ? Math.min(open, 0.45) : open) * h * (drawing === 'levels' ? 0.4 : 0.78);
      const stripes = 6;
      ctx.save();
      if (s.failed) ctx.transform(1, 0.12, 0, 1, 0, 0);
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 ? second : first;
        const sway = Math.sin(seconds * 1.7 + i) * 1.6;
        ctx.fillRect(3, h * 0.08 + (down * i) / stripes, w - 6 + sway, down / stripes + 0.6);
      }
      ctx.restore();
    }
    const busy = s.mood === 'flags' || s.mood === 'joy' || drawing === 'flags' || drawing === 'bigFlags' || drawing === 'levels';
    const count = quiet ? 0 : Math.max(places > 0 ? 1 : 0, Math.round((places * (busy ? cfg.flags.display : cfg.flags.usual)) / 100));
    const size = (drawing === 'bigFlags' ? 2.6 : 1.7) * seatH;
    for (let i = 0; i < count; i++) {
      const x = unitOf(seed, i, 41) * (w - size * 1.2);
      const y = size + unitOf(seed, i, 42) * (h - size * 1.6);
      this.flag(ctx, x, y, size, i % 2 ? second : first, i % 2 ? first : second, seconds * (busy ? 5 : 2.4) + i * 1.7, s.failed && i % 3 === 0);
    }
    if (s.mood === 'pyro' || drawing === 'smoke') this.smoke(ctx, s, seconds, seed, drawing === 'smoke' ? first : null);
    if (s.mood === 'banner' || s.mood === 'protest') {
      // A banner with lines where the words are: the pitch never writes them.
      const y = h * 0.42;
      const long = (w - 6) * open;
      ctx.fillStyle = '#f2f2ee';
      ctx.fillRect(3 + (w - 6 - long) / 2, y, long, seatH * 1.7);
      ctx.fillStyle = '#20242c';
      for (let i = 0; i < 2; i++) ctx.fillRect(3 + (w - 6 - long * 0.8) / 2, y + seatH * (0.45 + i * 0.6), long * (i ? 0.6 : 0.8), seatH * 0.24);
    }
  }

  private flag(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, a: string, b: string, t: number, low: boolean): void {
    const lean = Math.sin(t) * 0.5;
    const top = low ? y - size * 0.2 : y - size;
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean * 3, top);
    ctx.stroke();
    const wide = size * 1.05;
    const tall = size * 0.62;
    for (let half = 0; half < 2; half++) {
      ctx.fillStyle = half ? b : a;
      const y0 = top + (tall * half) / 2;
      const wave = Math.sin(t + 1.2) * tall * 0.22;
      ctx.beginPath();
      ctx.moveTo(x + lean * 3, y0);
      ctx.quadraticCurveTo(x + wide * 0.5, y0 + wave, x + wide, y0 - wave * 0.6);
      ctx.lineTo(x + wide, y0 - wave * 0.6 + tall / 2);
      ctx.quadraticCurveTo(x + wide * 0.5, y0 + wave + tall / 2, x + lean * 3, y0 + tall / 2);
      ctx.fill();
    }
  }

  private smoke(ctx: CanvasRenderingContext2D, s: Sector, seconds: number, seed: number, colour: string | null): void {
    const { width: w, height: h, seatH } = this;
    const strength = Math.min(1, s.spent * 1.2) * Math.min(1, Math.max(0, s.left));
    for (let i = 0; i < 4; i++) {
      const x = w * (0.15 + 0.7 * unitOf(seed, i, 51));
      const y = h * (0.35 + 0.45 * unitOf(seed, i, 52));
      if (!colour) {
        // Flares: a red light that flickers.
        ctx.globalAlpha = strength * (0.55 + 0.25 * Math.sin(seconds * 17 + i * 2));
        ctx.fillStyle = '#ff5a3c';
        ctx.beginPath();
        ctx.arc(x, y, seatH * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let j = 0; j < 7; j++) {
        const age = (seconds * 0.35 + j / 7 + i * 0.13) % 1;
        ctx.globalAlpha = strength * 0.34 * (1 - age);
        ctx.fillStyle = colour ?? '#d9d2cf';
        ctx.beginPath();
        ctx.arc(x + Math.sin(age * 5 + i) * seatH * 0.8, y - age * h * 0.3, seatH * (0.5 + age * 1.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** One supporter seen from the front, in a cell 1 wide and `tall` high. */
function supporter(ctx: CanvasRenderingContext2D, pose: Pose, coat: string, first: string, second: string, skin: string, tall: number): void {
  const head = tall * 0.46;
  const shoulder = head + 0.24;
  const outline = ringOf(coat) === '#FFFFFF' ? 'rgb(255 255 255 / 0.35)' : 'rgb(0 0 0 / 0.4)';
  ctx.lineCap = 'round';
  const arm = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = coat;
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x1, y1, 0.09, 0, Math.PI * 2);
    ctx.fill();
  };
  // Body.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(0.18, tall);
  ctx.lineTo(0.2, shoulder + 0.1);
  ctx.quadraticCurveTo(0.24, shoulder - 0.04, 0.5, shoulder - 0.06);
  ctx.quadraticCurveTo(0.76, shoulder - 0.04, 0.8, shoulder + 0.1);
  ctx.lineTo(0.82, tall);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  if (pose === 1) {
    arm(0.24, shoulder + 0.06, 0.1, head - 0.42);
    arm(0.76, shoulder + 0.06, 0.9, head - 0.42);
  } else if (pose === 2) {
    arm(0.24, shoulder + 0.08, 0.43, head - 0.24);
    arm(0.76, shoulder + 0.08, 0.57, head - 0.24);
  }
  const y = pose === 3 ? head + 0.1 : head;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0.5, y, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b211b';
  ctx.beginPath();
  ctx.arc(0.5, y - 0.05, 0.2, Math.PI, 0);
  ctx.fill();
  if (pose === 3) {
    // Hands on the head.
    arm(0.22, shoulder + 0.1, 0.36, y - 0.16);
    arm(0.78, shoulder + 0.1, 0.64, y - 0.16);
  } else if (pose === 5) arm(0.76, shoulder + 0.1, 0.56, y + 0.1);
  if (pose === 4) {
    arm(0.22, shoulder + 0.04, 0.08, head - 0.32);
    arm(0.78, shoulder + 0.04, 0.92, head - 0.32);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? second : first;
      ctx.fillRect(0.02 + i * 0.24, head - 0.46, 0.24, 0.2);
    }
  } else {
    // Scarf around the neck.
    ctx.fillStyle = coat === first ? second : first;
    ctx.fillRect(0.32, shoulder - 0.08, 0.36, 0.12);
  }
}
