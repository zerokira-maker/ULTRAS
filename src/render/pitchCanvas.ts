/**
 * Draws a show (show.ts) on a canvas: plain Canvas 2D, everything made in code (sez. 16.5).
 * What does not move is drawn once on canvases of its own, and texts are measured once.
 * `quality` takes things away in order: 1 = no particles, 2 = no lights and trails either, 3 = simple supporters.
 */
import { PRESENTATION } from '@/data/presentation';
import type { Side } from '@/sim/football/liveTypes';
import { MARGIN, VIEW } from './camera';
import { TRAIL } from './effects';
import { angleTo, type Body } from './motion';
import { BOX, GOAL, MIDDLE, PITCH, ringOf } from './pitch';
import type { Show } from './show';
import { StandsPainter } from './standsCanvas';

export type Quality = 0 | 1 | 2 | 3;

export interface Colours {
  /** Shirts of the two sides, already told apart. */
  shirts: Record<Side, string>;
  /** Shirt of each goalkeeper. */
  keepers: Record<Side, string>;
  /** The two colours of each club: particles and stands. */
  clubs: Record<Side, readonly [string, string]>;
}

const GRASS = ['#2c7049', '#266341'] as const;
const LINES = 'rgb(255 255 255 / 0.8)';
const DANGER = ['', '#f0d35b', '#f59b3a', '#ef4b4b'] as const;
const INK = '#0d1016';
const NUMBERS = Array.from({ length: 100 }, (_, i) => String(i));
/** Largest side of the drawing kept for the pitch (pixels). */
const MAX_LAYER = 2400;

const layer = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D];
};

export class PitchPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stands: StandsPainter;
  /** Outline and number of each shirt. */
  private readonly rings: { shirts: Record<Side, string>; keepers: Record<Side, string> };
  private grass: HTMLCanvasElement | null = null;
  private glow: HTMLCanvasElement | null = null;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private rem = 16;
  /** CSS pixels per metre with the whole pitch in view, and the corner of the pitch on the canvas. */
  private scale = 1;
  private left = 0;
  private top = 0;
  /** From metres of the model to CSS pixels, for the frame being drawn. */
  private k = 1;
  private dir = 1;
  private ox = 0;
  private oy = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly colours: Colours,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
    this.stands = new StandsPainter(colours.clubs);
    const { shirts, keepers } = colours;
    this.rings = {
      shirts: { home: ringOf(shirts.home), away: ringOf(shirts.away) },
      keepers: { home: ringOf(keepers.home), away: ringOf(keepers.away) },
    };
  }

  /** Follows the size of the element; true when something changed. */
  resize(): boolean {
    const { canvas } = this;
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth: w, clientHeight: h } = canvas;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (w === this.width && h === this.height && ratio === this.ratio && rem === this.rem && this.grass) return false;
    Object.assign(this, { width: w, height: h, ratio, rem });
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    // The pitch takes the height; where the box is narrower than that, the stands keep their share of it.
    this.scale = Math.min((w * (1 - 2 * PRESENTATION.stands.share)) / VIEW.width, h / VIEW.height);
    this.left = (w - VIEW.width * this.scale) / 2;
    this.top = (h - VIEW.height * this.scale) / 2;
    this.drawGrass();
    this.stands.resize(this.left, h, ratio, rem);
    return true;
  }

  /** Pitch, lines and lights, once: big enough for the closest view. */
  private drawGrass(): void {
    const s = Math.min(this.scale * this.ratio * 1.7, MAX_LAYER / VIEW.width);
    const [canvas, ctx] = layer(VIEW.width * s, VIEW.height * s);
    ctx.setTransform(s, 0, 0, s, MARGIN * s, MARGIN * s);
    ctx.fillStyle = GRASS[1];
    ctx.fillRect(-MARGIN, -MARGIN, VIEW.width, VIEW.height);
    // Mowing stripes, and a second pass across them.
    const stripe = PITCH.length / 18;
    ctx.fillStyle = GRASS[0];
    for (let i = 0; i < 18; i += 2) ctx.fillRect(i * stripe, -MARGIN, stripe, VIEW.height);
    ctx.fillStyle = 'rgb(255 255 255 / 0.018)';
    for (let i = 0; i < 8; i += 2) ctx.fillRect(-MARGIN, (i * PITCH.width) / 8, VIEW.width, PITCH.width / 8);
    ctx.strokeStyle = LINES;
    ctx.fillStyle = LINES;
    ctx.lineWidth = 0.18;
    ctx.strokeRect(0, 0, PITCH.length, PITCH.width);
    ctx.beginPath();
    ctx.moveTo(PITCH.length / 2, 0);
    ctx.lineTo(PITCH.length / 2, PITCH.width);
    ctx.moveTo(PITCH.length / 2 + 9.15, MIDDLE);
    ctx.arc(PITCH.length / 2, MIDDLE, 9.15, 0, Math.PI * 2);
    ctx.stroke();
    for (const end of [0, 1]) {
      const x = (m: number) => (end ? PITCH.length - m : m);
      ctx.strokeRect(x(0), MIDDLE - BOX.half, x(BOX.depth) - x(0), BOX.half * 2);
      ctx.strokeRect(x(0), MIDDLE - 9.16, x(5.5) - x(0), 18.32);
      ctx.beginPath();
      ctx.arc(x(BOX.spot), MIDDLE, 0.25, 0, Math.PI * 2);
      ctx.fill();
      const a = Math.acos((BOX.depth - BOX.spot) / 9.15);
      ctx.beginPath();
      ctx.arc(x(BOX.spot), MIDDLE, 9.15, end ? Math.PI - a : -a, end ? Math.PI + a : a);
      ctx.stroke();
      for (const y of [0, PITCH.width]) {
        const from = y === 0 ? (end ? Math.PI / 2 : 0) : end ? Math.PI : -Math.PI / 2;
        ctx.beginPath();
        ctx.arc(x(0), y, 1, from, from + Math.PI / 2);
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(PITCH.length / 2, MIDDLE, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Floodlights: brighter in the middle, darker in the corners.
    const light = ctx.createRadialGradient(PITCH.length / 2, MIDDLE, 12, PITCH.length / 2, MIDDLE, 66);
    light.addColorStop(0, 'rgb(255 255 235 / 0.1)');
    light.addColorStop(0.55, 'rgb(255 255 235 / 0)');
    light.addColorStop(1, 'rgb(0 0 0 / 0.24)');
    ctx.fillStyle = light;
    ctx.fillRect(-MARGIN, -MARGIN, VIEW.width, VIEW.height);
    this.grass = canvas;

    const [glow, g] = layer(64, 64);
    const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    soft.addColorStop(0, 'rgb(255 255 240 / 0.75)');
    soft.addColorStop(0.35, 'rgb(255 255 220 / 0.25)');
    soft.addColorStop(1, 'rgb(255 255 220 / 0)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 64, 64);
    this.glow = glow;
  }

  /**
   * @param a how far between the last two ticks the picture is (0-1)
   * @param right side attacking to the right of the screen
   */
  draw(show: Show, a: number, right: Side, quality: Quality): void {
    const { ctx, ratio, width, height, scale } = this;
    const { stage, camera, effects } = show;
    if (!this.grass || width === 0 || height === 0) return;
    const mix = (from: number, to: number) => from + (to - from) * a;
    const zoom = mix(camera.pzoom, camera.zoom);
    const k = scale * zoom;
    const dir = right === 'home' ? 1 : -1;
    const midX = this.left + (VIEW.width * scale) / 2;
    const midY = this.top + (VIEW.height * scale) / 2;
    this.k = k;
    this.dir = dir;
    this.ox = midX - dir * k * (mix(camera.px, camera.x) + mix(camera.psx, camera.sx));
    this.oy = midY - dir * k * (mix(camera.py, camera.y) + mix(camera.psy, camera.sy));

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, width, height);
    this.stands.draw(ctx, show.stands, stage.now + a, quality, width, camera.still);

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.left, this.top, VIEW.width * scale, VIEW.height * scale);
    ctx.clip();
    // The pitch looks the same from both ends: no need to turn it.
    const gx = dir > 0 ? this.sx(-MARGIN) : this.sx(PITCH.length + MARGIN);
    const gy = dir > 0 ? this.sy(-MARGIN) : this.sy(PITCH.width + MARGIN);
    ctx.drawImage(this.grass, gx, gy, VIEW.width * k, VIEW.height * k);

    this.drawDanger(show);
    this.drawGoals(show, a);
    if (quality < 2) this.drawPassAndTrail(show);
    this.drawPeople(show, a, quality);
    this.drawBall(show, a, quality);
    this.drawSparks(show);
    if (quality < 1) this.drawParticles(show);
    this.drawMarks(show, a);
    if (effects.flash > 0 && effects.amount > 0) {
      ctx.globalAlpha = 0.34 * effects.amount * (effects.flash / stage.cfg.effects.flash);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(this.left, this.top, VIEW.width * scale, VIEW.height * scale);
    }
    if (stage.fade > 0 && !camera.still) {
      ctx.globalAlpha = stage.fade;
      ctx.fillStyle = INK;
      ctx.fillRect(this.left, this.top, VIEW.width * scale, VIEW.height * scale);
    }
    ctx.restore();
  }

  private sx(x: number): number {
    return this.ox + this.dir * this.k * x;
  }
  private sy(y: number): number {
    return this.oy + this.dir * this.k * y;
  }

  /** Bars beside the penalty area under attack: the longer, the more dangerous. */
  private drawDanger(show: Show): void {
    const { stage } = show;
    const level = stage.danger;
    if (level === 0) return;
    const { ctx, k } = this;
    const goal = this.sx(stage.x(stage.attacking, PITCH.length));
    const inwards = this.sx(stage.x(stage.attacking, PITCH.length - 1)) > goal ? 1 : -1;
    const long = (BOX.depth * k) / 3;
    const thick = Math.max(3, 0.9 * k);
    ctx.fillStyle = DANGER[level];
    for (const y of [this.sy(MIDDLE - BOX.half - 2.2), this.sy(MIDDLE + BOX.half + 2.2)]) {
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = i < level ? 0.95 : 0.18;
        const x = goal + inwards * i * long;
        ctx.fillRect(Math.min(x, x + inwards * (long - 2)), y - thick / 2, long - 2, thick);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawGoals(show: Show, a: number): void {
    const { ctx, k } = this;
    const { effects, stage } = show;
    const { cfg } = stage;
    for (const line of [0, PITCH.length]) {
      const out = line === 0 ? -1 : 1;
      const shaken = effects.frame > 0 && Math.abs(effects.frameX - line) < 8 && effects.amount > 0;
      const net = effects.net > 0 && Math.abs(effects.netX - line) < 8 ? effects.net / cfg.effects.net : 0;
      const wobble = shaken ? Math.sin(effects.frame * 95) * 0.28 * (effects.frame / cfg.effects.frame) * effects.amount : 0;
      ctx.lineWidth = Math.max(0.6, 0.07 * k);
      ctx.strokeStyle = 'rgb(255 255 255 / 0.4)';
      ctx.beginPath();
      const wave = (stage.now + a) * 0.32;
      for (let i = 0; i <= 8; i++) {
        // Threads from the line to the back of the net, pushed out where the ball hits it.
        const y = MIDDLE - GOAL.half + (i * GOAL.half) / 4;
        const near = Math.exp(-((y - effects.netY) * (y - effects.netY)) / 5);
        const push = net * (0.9 * near + 0.3 * Math.sin(wave - i * 0.9));
        ctx.moveTo(this.sx(line), this.sy(y));
        ctx.lineTo(this.sx(line + out * (GOAL.depth + push)), this.sy(y));
      }
      for (let j = 1; j <= 3; j++) {
        for (let i = 0; i <= 8; i++) {
          const y = MIDDLE - GOAL.half + (i * GOAL.half) / 4;
          const near = Math.exp(-((y - effects.netY) * (y - effects.netY)) / 5);
          const push = (net * (0.9 * near + 0.3 * Math.sin(wave - i * 0.9)) * j) / 3;
          const x = this.sx(line + out * ((GOAL.depth * j) / 3 + push));
          if (i === 0) ctx.moveTo(x, this.sy(y));
          else ctx.lineTo(x, this.sy(y));
        }
      }
      ctx.stroke();
      // The frame: thicker, and it trembles when it is hit.
      ctx.strokeStyle = shaken ? '#fff3c4' : '#ffffff';
      ctx.lineWidth = Math.max(2, 0.34 * k);
      ctx.beginPath();
      ctx.moveTo(this.sx(line + wobble), this.sy(MIDDLE - GOAL.half));
      ctx.lineTo(this.sx(line - wobble), this.sy(MIDDLE + GOAL.half));
      ctx.stroke();
    }
  }

  private drawPassAndTrail(show: Show): void {
    const { ctx, k } = this;
    const { effects, stage } = show;
    if (effects.pass > 0 && stage.ball.mode === 'flight') {
      ctx.globalAlpha = 0.5 * (effects.pass / stage.cfg.effects.passLine);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 0.16 * k);
      ctx.beginPath();
      ctx.moveTo(this.sx(effects.passFrom.x), this.sy(effects.passFrom.y));
      ctx.lineTo(this.sx(effects.passTo.x), this.sy(effects.passTo.y));
      ctx.stroke();
    }
    if (effects.trail > 0) {
      ctx.strokeStyle = '#fff7d6';
      ctx.lineCap = 'round';
      for (let i = 0; i < TRAIL - 1; i++) {
        const now = (effects.head - i + TRAIL) % TRAIL;
        const before = (now - 1 + TRAIL) % TRAIL;
        const fade = 1 - i / TRAIL;
        ctx.globalAlpha = 0.55 * fade * effects.trail;
        ctx.lineWidth = Math.max(1, 0.55 * k * fade);
        ctx.beginPath();
        ctx.moveTo(this.sx(effects.trailX[now] as number), this.lift(effects.trailY[now] as number, effects.trailZ[now] as number));
        ctx.lineTo(this.sx(effects.trailX[before] as number), this.lift(effects.trailY[before] as number, effects.trailZ[before] as number));
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    ctx.globalAlpha = 1;
  }

  /** Height is drawn as a small shift up the screen: the shadow stays on the ground. */
  private lift(y: number, z: number): number {
    return this.sy(y) - z * this.k * 0.45;
  }

  /** Radius of a footballer on the screen. */
  private get radius(): number {
    return Math.max(this.rem * 0.34, 1.12 * this.k);
  }

  /** Size of a number on a shirt, and whether it can be read there (14px at 720p). */
  private get digits(): number {
    return this.radius * 1.12;
  }
  private get readable(): boolean {
    return this.digits >= this.rem * 0.875;
  }

  private drawPeople(show: Show, a: number, quality: Quality): void {
    const { ctx, ratio, colours, rings, digits, readable } = this;
    const { stage } = show;
    const r = this.radius;
    const turn = this.dir > 0 ? 0 : Math.PI;
    if (quality < 2) {
      ctx.fillStyle = 'rgb(0 0 0 / 0.28)';
      ctx.beginPath();
      for (const b of stage.all) {
        if (!b.on) continue;
        const x = this.sx(b.px + (b.x - b.px) * a) + r * 0.3;
        const y = this.sy(b.py + (b.y - b.py) * a) + r * 0.45;
        ctx.moveTo(x + r, y);
        ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    const { owner } = stage;
    if (owner) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, r * 0.2);
      ctx.beginPath();
      ctx.arc(this.sx(owner.px + (owner.x - owner.px) * a), this.sy(owner.py + (owner.y - owner.py) * a), r * 1.55, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const b of stage.all) {
      if (!b.on) continue;
      const shirt = (b.slot === 0 ? colours.keepers : colours.shirts)[b.side];
      const ring = (b.slot === 0 ? rings.keepers : rings.shirts)[b.side];
      const x = this.sx(b.px + (b.x - b.px) * a);
      const y = this.sy(b.py + (b.y - b.py) * a);
      const face = b.pface + angleTo(b.pface, b.face) * a + turn;
      const cos = Math.cos(face) * r * ratio;
      const sin = Math.sin(face) * r * ratio;
      // Shoulders across the way he looks, a head on top of them: which way he is turned can be seen.
      ctx.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.78, 1.04, 0, 0, Math.PI * 2);
      ctx.fillStyle = shirt;
      ctx.fill();
      ctx.lineWidth = 0.2;
      ctx.strokeStyle = ring;
      ctx.stroke();
      ctx.fillStyle = ring;
      if (!readable) {
        ctx.beginPath();
        ctx.arc(0.34, 0, 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0.98, -0.42);
        ctx.lineTo(1.42, 0);
        ctx.lineTo(0.98, 0.42);
        ctx.fill();
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.font = this.font(digits);
        ctx.fillText(NUMBERS[b.number] ?? '', x, y + digits * 0.06);
      }
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private fontSize = 0;
  private fontText = '';
  /** The same font string until the size really changes: building one per frame would cost more than the text. */
  private font(size: number): string {
    const rounded = Math.round(size * 2) / 2;
    if (rounded !== this.fontSize) {
      this.fontSize = rounded;
      this.fontText = `700 ${rounded}px system-ui, sans-serif`;
    }
    return this.fontText;
  }

  private drawBall(show: Show, a: number, quality: Quality): void {
    const { ctx, k, ratio } = this;
    const { ball, danger } = show.stage;
    const x = this.sx(ball.px + (ball.x - ball.px) * a);
    const ground = this.sy(ball.py + (ball.y - ball.py) * a);
    const z = ball.pz + (ball.z - ball.pz) * a;
    const y = ground - z * k * 0.45;
    const r = Math.max(this.rem * 0.24, 0.56 * k) * (1 + Math.min(z, 8) * 0.06);
    ctx.fillStyle = 'rgb(0 0 0 / 0.4)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3 + z * k * 0.12, ground + r * 0.4, r * (1 + z * 0.05), r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    if (quality < 2 && danger === 3 && this.glow) {
      ctx.globalAlpha = 0.6;
      ctx.drawImage(this.glow, x - r * 4, y - r * 4, r * 8, r * 8);
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (r < this.rem * 0.3) return;
    // Two dark panels that turn with it, when they can be seen.
    const spin = ball.pspin + (ball.spin - ball.pspin) * a;
    const cos = Math.cos(spin) * r * ratio;
    const sin = Math.sin(spin) * r * ratio;
    ctx.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0.42, 0, 0.27, 0, Math.PI * 2);
    ctx.arc(-0.42, 0.1, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private drawSparks(show: Show): void {
    const { ctx, k } = this;
    const { effects, stage } = show;
    const { cfg } = stage;
    if (effects.spark > 0) {
      const t = 1 - effects.spark / cfg.effects.spark;
      const x = this.sx(effects.frameX);
      const y = this.sy(effects.frameY);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#ffe58a';
      ctx.lineWidth = Math.max(1.5, 0.25 * k);
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const angle = i * 0.7 + 0.2;
        const from = (0.6 + 2.6 * t) * k;
        const to = (1.2 + 4.2 * t) * k;
        ctx.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
        ctx.lineTo(x + Math.cos(angle) * to, y + Math.sin(angle) * to);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (effects.ring > 0 && effects.ringBody) {
      const t = 1 - effects.ring / cfg.effects.ring;
      ctx.globalAlpha = 1 - t * t;
      ctx.strokeStyle = '#8fe3ff';
      ctx.lineWidth = Math.max(2, 0.4 * k * (1 - t * 0.5));
      ctx.beginPath();
      ctx.arc(this.sx(effects.ringBody.x), this.sy(effects.ringBody.y), this.radius * (1.5 + t * 2.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private drawParticles(show: Show): void {
    const { ctx, k } = this;
    const { effects } = show;
    const [first, second] = this.colours.clubs[effects.scorer];
    for (const p of effects.particles) {
      if (p.life <= 0) continue;
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.colour === 0 ? first : p.colour === 1 ? second : '#ffffff';
      const size = p.size * k;
      ctx.fillRect(this.sx(p.x) - size / 2, this.sy(p.y) - p.z * k * 0.45 - size / 2, size, size * 0.7);
    }
    ctx.globalAlpha = 1;
  }

  /** Who the text is about: ring, number, family name, card. Who has the ball: his number. */
  private drawMarks(show: Show, a: number): void {
    const { ctx, rem, readable } = this;
    const { stage } = show;
    const r = this.radius;
    let { owner } = stage;
    for (const m of stage.marks) {
      const { body } = m;
      if (!body?.on || m.until <= stage.now) continue;
      if (body === owner) owner = null;
      const x = this.sx(body.px + (body.x - body.px) * a);
      const y = this.sy(body.py + (body.y - body.py) * a);
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = Math.max(2, r * 0.24);
      ctx.beginPath();
      ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      if (m.card) {
        const h = rem * 1.15;
        ctx.fillStyle = m.card === 'red' ? '#e5383b' : '#ffd21f';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.fillRect(x + r * 1.5, y - r * 1.4 - h, h * 0.68, h);
        ctx.strokeRect(x + r * 1.5, y - r * 1.4 - h, h * 0.68, h);
      }
      if (m.named && body.name) this.tag(body, true, x, y, r);
      else if (!readable) this.tag(body, false, x, y, r);
    }
    if (owner && !readable) this.tag(owner, false, this.sx(owner.px + (owner.x - owner.px) * a), this.sy(owner.py + (owner.y - owner.py) * a), r);
  }

  private readonly tags = new Map<Body, { name: string | null; number: number; rem: number; text: string; width: number }>();
  /** Label under a footballer: number and name, or the number alone. */
  private tag(body: Body, named: boolean, x: number, y: number, r: number): void {
    const { ctx, rem } = this;
    ctx.font = this.font(rem * 0.875);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let tag = this.tags.get(body);
    // Measured once per name.
    const name = named ? body.name : null;
    if (!tag || tag.name !== name || tag.number !== body.number || tag.rem !== rem) {
      const text = name ? `${body.number} ${name}` : (NUMBERS[body.number] ?? '');
      tag = { name, number: body.number, rem, text, width: ctx.measureText(text).width };
      this.tags.set(body, tag);
    }
    const w = tag.width + rem * (named ? 0.6 : 0.4);
    const h = rem * (named ? 1.25 : 1.05);
    // Inside the picture, below him, or above when there is no room.
    const min = this.left + 2;
    const cx = Math.max(min + w / 2, Math.min(this.left + VIEW.width * this.scale - 2 - w / 2, x));
    const bottom = this.top + VIEW.height * this.scale;
    const cy = y + r * 1.8 + h > bottom ? y - r * 1.9 - h / 2 : y + r * 1.9 + h / 2;
    ctx.fillStyle = named ? 'rgb(13 16 22 / 0.86)' : 'rgb(13 16 22 / 0.6)';
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag.text, cx, cy + 0.5);
  }
}

/** Shirts of the goalkeepers: told apart from both sides and from each other. */
export function keeperShirts(shirts: Record<Side, string>, alike: (a: string, b: string) => boolean): Record<Side, string> {
  const options = ['#f2c230', '#33b27b', '#e0752d', '#9b6bd6', '#c9ced6'];
  const free = options.filter((c) => !alike(c, shirts.home) && !alike(c, shirts.away));
  return { home: free[0] ?? '#f2c230', away: free[1] ?? '#33b27b' };
}

