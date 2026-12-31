/**
 * Stages a match on the 2D pitch (sez. 16.5) from its chronicle lines, one at a time. Pure, no DOM.
 *
 * Time: one tick = 1/60 s of playback at 1x, and a line lasts as many ticks as its pause
 * (balance chronicle.pacing). The speed of the playback only decides how many ticks run per frame, so the
 * same match goes through exactly the same states at any speed, frame rate, or with pauses in between.
 * Within a line the pitch may run faster or slower than the clock (`rate`): quiet minutes are hurried,
 * the shots that matter are in slow motion.
 *
 * A line is a list of beats (scenes.ts) followed by open play. The line is `revealed` when the ball gets
 * where the text says: text and scoreboard wait for it. When a line ends the ball is always at somebody's
 * feet, or still on the spot of a dead ball: the next one starts from there.
 */
import type { ChronicleLine, WoodworkPart } from '@/sim/football/chronicle';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { MatchStageView } from '@/sim/football/stageView';
import type { Side } from '@/sim/football/liveTypes';
import type { Presentation, ShotPhrase, StageConfig } from '@/data/schemas/presentation';
import { inNet, launch, newBall, newBody, place, remember, separate, stepBall, stepBody, stop, type Ball, type Body } from './motion';
import { BOX, clamp, MIDDLE, other, PITCH, unit, unitOf } from './pitch';
import { sceneFor } from './scenes';
import { frameX, frameY, holdShape, type Mode, type Scene } from './shape';

export const TICKS_PER_SECOND = 60;
export const TICK = 1 / TICKS_PER_SECOND;

/** Seconds a footballer loses getting up to speed. */
const START = 0.4;

/** Ticks a line of that weight lasts at 1x. */
export const lineTicks = (pacing: MatchChronicleView['pacing'], weight: number): number =>
  Math.max(1, Math.round(((pacing.pauseMs[Math.min(3, Math.max(0, weight))] ?? 0) * TICKS_PER_SECOND) / 1000));

export type WhistleReason = 'start' | 'foul' | 'offside' | 'penalty' | 'card' | 'halfTime' | 'fullTime';
/** What has just happened: camera, effects and stands (and the sounds of block B) react to these. */
export type Cue =
  /** The picture jumps: a period starts. */
  | { kind: 'cut' }
  | { kind: 'whistle'; why: WhistleReason }
  | { kind: 'pass'; side: Side; x: number; y: number; toX: number; toY: number }
  | { kind: 'strike'; side: Side }
  | { kind: 'goal'; side: Side; x: number; y: number }
  | { kind: 'woodwork'; side: Side; part: WoodworkPart; x: number; y: number }
  | { kind: 'save'; side: Side; body: Body }
  | { kind: 'block'; side: Side }
  | { kind: 'miss'; side: Side }
  | { kind: 'foul' | 'offside' | 'penalty' | 'corner'; side: Side }
  | { kind: 'card'; side: Side; color: 'yellow' | 'secondYellow' | 'red' }
  /** Text and scoreboard of the line change now. */
  | { kind: 'reveal'; line: ChronicleLine };

export interface Beat {
  ticks: number;
  /** Speed of the pitch during the beat; set again by `start` when it depends on how far people are. */
  rate: number;
  start?: () => void;
  end?: () => void;
}

/** A footballer to point out: ring, number and (if the text names him) family name. */
export interface Mark {
  body: Body | null;
  named: boolean;
  card: 'yellow' | 'red' | null;
  until: number;
}

/** A shot of the line being staged, for who draws it another way (shotScene.ts). */
export interface ShotPlan {
  side: Side;
  end: ShotPhrase['end'];
  penalty: boolean;
  goal: boolean;
  /** The kind of shot shown in slow motion. */
  slow: boolean;
  /** Tick of the line the ball leaves at. */
  at: number;
  /** Known from the kick on. */
  shooter: Body | null;
  blocker: Body | null;
}

export type View = keyof StageConfig['camera']['zoom'];
export type Danger = 0 | 1 | 2 | 3;
interface DeadBall {
  side: Side;
  x: number;
  y: number;
  keeper: boolean;
}

const MARKS = 4;
/** Places an unnamed footballer sent off may have. */
export const SENT_OFF = [2, 3, 5, 6];

export class Stage implements Scene {
  readonly sides: Record<Side, Body[]>;
  readonly all: Body[];
  readonly ball: Ball = newBall();
  readonly slots: Scene['slots'];
  readonly cfg: StageConfig;
  readonly marks: Mark[] = Array.from({ length: MARKS }, () => ({ body: null, named: false, card: null, until: 0 }));
  /** Emptied by whoever reads them, after each tick. */
  readonly cues: Cue[] = [];

  owner: Body | null = null;
  poss: Side | null = null;
  mode: Mode = 'kickOff';
  taking: Side;
  seconds = 0;
  /** Ticks since the start. */
  now = 0;
  view: View = 'play';
  danger: Danger = 0;
  /** Side attacking in the scene (danger bar, camera). */
  attacking: Side = 'home';
  /** Everybody is about to start a period: how dark the picture is (0-1). */
  fade = 0;
  shootout = false;
  /** Whom the camera stays on after a goal. */
  focus: Body | null = null;
  shot: ShotPlan | null = null;

  line: ChronicleLine | null = null;
  /** Ticks spent on the line, its length, and when text and scoreboard change. */
  t = 0;
  duration = 0;
  revealAt = 0;

  /** Restart owed: who takes it and from where. */
  dead: DeadBall | null = null;
  private beats: Beat[] = [];
  private index = 0;
  private left = 0;
  /** Lowest speed of the pitch while somebody has a long way to run (`hurry`). */
  private haste = 0;
  private rate = 1;
  /** Open play: seconds before the next pass, and who it is for. */
  private hold = 0.6;
  private target: Body | null = null;
  private waited = 0;
  private netted = false;
  readonly seed: number;

  constructor(
    readonly view0: MatchStageView,
    readonly followed: Side,
    readonly presentation: Presentation,
    private readonly pacing: MatchChronicleView['pacing'],
  ) {
    this.cfg = presentation.stage;
    this.seed = Math.floor(unit(view0.matchId) * 0xffffffff);
    this.taking = unit(`${view0.matchId}:kickOff`) < 0.5 ? 'home' : 'away';
    const { formations } = presentation.formations;
    this.slots = { home: formations[view0.home.formation], away: formations[view0.away.formation] };
    const eleven = (side: Side) => {
      const bodies = this.slots[side].map((s, i) => newBody(side, i, s.number));
      for (const [id, p] of Object.entries(view0[side].people)) {
        const b = bodies[p.slot];
        if (b && b.number === p.number) Object.assign(b, { id, name: p.name });
      }
      return bodies;
    };
    this.sides = { home: eleven('home'), away: eleven('away') };
    this.all = [...this.sides.home, ...this.sides.away];
    this.lineUp();
  }

  /* ------------------------------------------------------------- the clock */

  /** Starts a line. `next` = the line after it, when it is already here (same minute). */
  begin(line: ChronicleLine, next: ChronicleLine | null): void {
    this.line = line;
    this.t = 0;
    this.duration = lineTicks(this.pacing, line.weight);
    this.beats = [];
    this.index = 0;
    this.left = 0;
    this.haste = 0;
    this.revealAt = 0;
    this.shootout = line.period === 'PENS';
    this.focus = null;
    this.shot = null;
    sceneFor(this, line, next);
    this.revealAt = clamp(this.revealAt, 0, this.duration - 1);
    this.startBeat();
  }

  /** The line is over: the next one can start. */
  get over(): boolean {
    return this.line === null || this.t >= this.duration;
  }

  tick(): void {
    remember(this.all, this.ball);
    if (this.line && this.t === this.revealAt) this.cues.push({ kind: 'reveal', line: this.line });
    this.now++;
    this.t++;
    const beat = this.beats[this.index];
    const rate = beat ? this.rate : this.cfg.rate.idle;
    const dt = TICK * rate;
    this.seconds += dt;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - 1 / this.cfg.ticks.fade);
    if (!beat) this.openPlay(dt);
    holdShape(this, this.cfg);
    for (const b of this.all) if (b.on) stepBody(b, this.ball, this.cfg.motion, dt);
    separate(this.all, this.cfg.motion, dt);
    stepBall(this.ball, this.owner, this.cfg.ball, dt);
    if (this.netted) inNet(this.ball);
    if (beat && --this.left <= 0) {
      beat.end?.();
      this.index++;
      this.startBeat();
    }
  }

  private startBeat(): void {
    const beat = this.beats[this.index];
    if (!beat) return;
    this.left = beat.ticks;
    this.rate = Math.max(beat.rate, this.haste);
    beat.start?.();
  }

  /* ------------------------------------------------------ writing the beats */

  /** Ticks of the beats written so far. */
  get written(): number {
    return this.beats.reduce((n, b) => n + b.ticks, 0);
  }

  add(ticks: number, start?: () => void, end?: () => void, rate = this.cfg.rate.build): void {
    if (ticks >= 1) this.beats.push({ ticks: Math.round(ticks), rate, ...(start ? { start } : {}), ...(end ? { end } : {}) });
  }

  /** Nothing happens until that tick of the line. */
  until(tick: number, start?: () => void, rate?: number): void {
    this.add(tick - this.written, start, undefined, rate);
  }

  /** The text changes at the end of the beats written so far. */
  reveal(): void {
    this.revealAt = this.written;
  }

  /** Uniform number for the line being staged: the same line always gives the same. */
  u(salt: number): number {
    return unitOf(this.seed, (this.line?.seq ?? 0) * 8 + (this.line?.sub ?? 0), salt);
  }

  cue(cue: Cue): void {
    this.cues.push(cue);
  }

  /** Makes the running beat as fast as `seconds` of the pitch need, within limits; returns the seconds it lasts. */
  pace(seconds: number, min: number = this.cfg.rate.build, max: number = this.cfg.rate.max): number {
    this.rate = clamp(seconds / (this.left * TICK), Math.max(min, this.haste), Math.max(max, this.haste));
    return this.left * TICK * this.rate;
  }

  /**
   * Sends a footballer where the scene needs him within `ticks` from now: until `calm` the pitch runs fast
   * enough. Too far even so (a defender about to shoot): he and the nearest team-mate trade places in the
   * formation, so that nobody has to jump across the pitch. Returns the body he has now.
   */
  hurry(b: Body, x: number, y: number, ticks: number): Body {
    const { motion, rate } = this.cfg;
    const seconds = (from: Body) => 0.4 + Math.hypot(from.x - x, from.y - y) / (motion.sprint * 0.9);
    let body = b;
    if (seconds(b) > ticks * TICK * rate.max) {
      const near = this.nearest(b.side, x, y);
      if (seconds(near) < seconds(b)) {
        this.trade(b, near);
        body = near;
      }
    }
    this.haste = Math.max(this.haste, clamp(seconds(body) / (ticks * TICK), 0, rate.max));
    this.send(body, x, y);
    return body;
  }

  /** Two team-mates trade shirt and place: the bodies stay where they are. */
  private trade(a: Body, b: Body): void {
    const mine = this.sides[a.side];
    const { slot, id, number, name } = a;
    Object.assign(a, { slot: b.slot, id: b.id, number: b.number, name: b.name });
    Object.assign(b, { slot, id, number, name });
    mine[a.slot] = a;
    mine[b.slot] = b;
  }

  calm(): void {
    this.haste = 0;
  }

  /* ------------------------------------------------------------------ people */

  /** The footballer of an event; an unnamed one is always the same for the same line. */
  who(side: Side, id: string | null | undefined, from: readonly number[] = [10, 9, 8, 7, 6]): Body {
    const mine = this.sides[side];
    const person = id ? this.view0[side].people[id] : undefined;
    if (id && person) {
      let b = mine[person.slot] as Body;
      // He has changed place since, or somebody sent off had it: then he comes on for a man still there.
      if (!b.on) b = mine.find((x) => x.on && x.id === id) ?? mine.find((x) => x.on && x.slot !== 0) ?? b;
      if (b.id !== id) Object.assign(b, { id, number: person.number, name: person.name });
      return b;
    }
    const free = from.map((slot) => mine[slot] as Body).filter((b) => b.on);
    return free[Math.floor(this.u(3) * free.length)] ?? this.nearest(side, this.ball.x, this.ball.y);
  }

  keeper(side: Side): Body {
    return this.sides[side][0] as Body;
  }

  /** Off the pitch for good. When it is the goalkeeper, the most advanced team-mate goes between the posts. */
  sendOff(b: Body): void {
    b.on = false;
    if (b.slot !== 0) return;
    const mine = this.sides[b.side];
    const next = mine.findLast((x) => x.on);
    if (!next) return;
    b.slot = next.slot;
    next.slot = 0;
    mine[b.slot] = b;
    mine[0] = next;
  }

  /** Nearest outfield footballer of a side to a point of the model. */
  nearest(side: Side, x: number, y: number, except: Body | null = null, also: Body | null = null): Body {
    let best: Body | null = null;
    let min = Infinity;
    for (const b of this.sides[side]) {
      if (!b.on || b.slot === 0 || b === except || b === also) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < min) {
        min = d;
        best = b;
      }
    }
    return best ?? (this.sides[side][1] as Body);
  }

  /** Orders a footballer somewhere: the shape leaves him alone until `free`. */
  send(b: Body, x: number, y: number, top: number = this.cfg.motion.sprint): void {
    b.busy = true;
    b.tx = clamp(x, -6, PITCH.length + 6);
    b.ty = clamp(y, -5, PITCH.width + 5);
    b.top = top;
  }

  free(): void {
    for (const b of this.all) b.busy = false;
  }

  /** Points a footballer out for a while; `named` = the text says who he is. */
  mark(body: Body, named: boolean, card: Mark['card'] = null): void {
    const until = this.now + (card ? this.cfg.ticks.icon : this.cfg.ticks.label);
    const m = this.marks.find((x) => x.body === body) ?? this.marks.reduce((a, b) => (b.until < a.until ? b : a));
    m.card = card ?? (m.body === body && m.until > this.now ? m.card : null);
    m.body = body;
    m.named = named;
    m.until = until;
  }

  /* -------------------------------------------------------------------- ball */

  /** From "the side attacks to the right" to the model. In a shoot-out everybody kicks at the same goal. */
  x(side: Side, x: number): number {
    return this.shootout ? x : frameX(side, x);
  }
  y(side: Side, y: number): number {
    return this.shootout ? y : frameY(side, y);
  }

  take(b: Body): void {
    this.owner = b;
    this.poss = b.side;
    this.ball.mode = 'held';
    this.ball.vz = 0;
    this.dead = null;
    this.target = null;
    this.netted = false;
    this.mode = 'open';
    b.busy = false;
  }

  /** Ball in the air or on the ground towards a point: nobody has it. */
  roll(x: number, y: number, z: number, seconds: number, loft = 0): void {
    this.owner = null;
    this.target = null;
    this.netted = false;
    launch(this.ball, x, y, z, seconds, loft);
  }

  /** A goal: the ball stays in the net. */
  inGoal(side: Side): void {
    this.ball.mode = 'loose';
    this.ball.vx = this.x(side, PITCH.length) > PITCH.length / 2 ? 14 : -14;
    this.ball.vy *= 0.25;
    this.ball.vz = Math.min(0, this.ball.vz);
    this.owner = null;
    this.netted = true;
  }

  /** The ball stops here, and `side` will restart from (x, y). */
  deadAt(side: Side, x: number, y: number, keeper = false): void {
    this.dead = { side, x, y, keeper };
    this.owner = null;
    this.target = null;
    this.waited = 0;
    if (Math.hypot(this.ball.x - x, this.ball.y - y) < 0.05) stop(this.ball);
  }

  /**
   * A pass within the running beat: the receiver runs to where the ball lands, and the landing is drawn
   * back to where he can be on time.
   */
  passTo(b: Body, x: number, y: number, loft = 0, z = 0): void {
    const { motion, ball: cfg } = this.cfg;
    const from = this.ball;
    const away = Math.hypot(b.x - x, b.y - y);
    const far = Math.hypot(from.x - x, from.y - y);
    const seconds = this.pace(Math.max(far / (far > 30 ? cfg.longPass : cfg.pass), START + Math.max(0, away - 1) / (motion.sprint * 0.8)));
    const reach = 1 + motion.sprint * 0.8 * Math.max(0, seconds - START);
    const k = away > reach ? reach / away : 1;
    const toX = clamp(b.x + (x - b.x) * k, 1, PITCH.length - 1);
    const toY = clamp(b.y + (y - b.y) * k, 1, PITCH.width - 1);
    const side = this.poss ?? b.side;
    this.roll(toX, toY, z, seconds, loft || (far > 28 ? far * 0.09 : 0));
    this.send(b, toX, toY);
    this.cue({ kind: 'pass', side, x: from.x, y: from.y, toX, toY });
  }

  /* --------------------------------------------------------------- open play */

  /** Between one event and the next: short passes, never into the box; a dead ball is put back into play. */
  private openPlay(dt: number): void {
    if (this.mode === 'break' || this.mode === 'shootout' || this.mode === 'penalty') return;
    const { ball } = this;
    if (this.target && ball.mode === 'flight') {
      if (ball.t >= ball.time) {
        this.take(this.target);
        const [min, max] = this.cfg.idle.hold;
        this.hold = min + (max - min) * this.u(100 + this.t);
      }
      return;
    }
    if (this.dead) return this.restart(dt);
    if (!this.owner) {
      // Should not happen between two lines: whoever is nearest takes it.
      const b = this.nearest(this.poss ?? 'home', ball.x, ball.y);
      this.send(b, ball.x, ball.y);
      if (Math.hypot(b.x - ball.x, b.y - ball.y) < 1.6) this.take(b);
      return;
    }
    this.hold -= dt;
    if (this.hold <= 0) this.idlePass(this.owner);
  }

  private restart(dt: number): void {
    const { ball, dead } = this;
    if (!dead) return;
    if (ball.mode === 'flight' && ball.t < ball.time) return;
    if (ball.mode !== 'dead' && Math.hypot(ball.x - dead.x, ball.y - dead.y) > 0.3)
      return launch(ball, dead.x, dead.y, 0, 0.8);
    stop(ball);
    const b = dead.keeper ? this.keeper(dead.side) : this.nearest(dead.side, ball.x, ball.y);
    this.poss = dead.side;
    this.send(b, ball.x + (frameX(dead.side, 0) - ball.x) * 0.012, ball.y);
    this.waited += dt;
    if (this.waited > 0.7 && Math.hypot(b.x - ball.x, b.y - ball.y) < 1.8) {
      this.take(b);
      this.hold = 0.15;
    }
  }

  private idlePass(from: Body): void {
    const { idle, rate, ball: cfg } = this.cfg;
    const side = from.side;
    // Seconds of the pitch left before the line ends: a pass must arrive within them.
    const left = (this.duration - this.t - 4) * TICK * rate.idle;
    const fx = frameX(side, from.x);
    let best: Body | null = null;
    let top = -Infinity;
    for (const b of this.sides[side]) {
      if (!b.on || b === from || b.slot === 0) continue;
      const x = frameX(side, b.x);
      const d = Math.hypot(b.x - from.x, b.y - from.y);
      if (d < idle.passMin || d > idle.passMax || d / cfg.pass > left) continue;
      if (x > PITCH.length - BOX.depth - 1.5 && Math.abs(b.y - MIDDLE) < BOX.half + 1) continue;
      const score =
        Math.min(6, this.room(b, other(side))) + Math.min(10, x - fx) * 0.2 + 4 * this.u(1000 + this.t * 11 + b.slot) - d * 0.05;
      if (score > top) {
        top = score;
        best = b;
      }
    }
    if (!best) {
      this.hold = 0.3;
      return;
    }
    const time = Math.max(0.2, Math.hypot(best.x - from.x, best.y - from.y) / cfg.pass);
    // To where he is going, not to where he is.
    const y = clamp(best.y + best.vy * time * 0.6, 2, PITCH.width - 2);
    const x = this.outside(side, clamp(best.x + best.vx * time * 0.6, 2, PITCH.length - 2), y);
    this.cue({ kind: 'pass', side, x: this.ball.x, y: this.ball.y, toX: x, toY: y });
    this.roll(x, y, 0, time);
    this.send(best, x, y, this.cfg.motion.run);
    this.target = best;
  }

  /** The same x, or the edge of the box for a point inside the one `side` attacks: only events go in there. */
  outside(side: Side, x: number, y: number): number {
    const edge = PITCH.length - BOX.depth - 2;
    return Math.abs(y - MIDDLE) < BOX.half + 2 ? frameX(side, Math.min(frameX(side, x), edge)) : x;
  }

  /** Metres between a footballer and the nearest opponent. */
  private room(b: Body, against: Side): number {
    let min = 99;
    for (const o of this.sides[against]) if (o.on) min = Math.min(min, Math.hypot(o.x - b.x, o.y - b.y));
    return min;
  }

  /* ----------------------------------------------------------------- periods */

  /** Everybody in his own half for a kick-off, the ball in the middle. Only while the picture is dark. */
  lineUp(): void {
    this.free();
    // Always in the same order, whoever has traded places in the period before.
    this.all.splice(0, this.all.length, ...this.sides.home, ...this.sides.away);
    this.owner = null;
    this.target = null;
    this.netted = false;
    this.dead = null;
    this.mode = this.shootout ? 'shootout' : 'kickOff';
    this.poss = null;
    this.danger = 0;
    this.view = 'play';
    // Every period starts from the same state, also when the match is opened again half way.
    this.hold = 0.6;
    this.waited = this.seconds = 0;
    Object.assign(this.ball, { x: PITCH.length / 2, y: MIDDLE, z: 0, px: PITCH.length / 2, py: MIDDLE, pz: 0 });
    stop(this.ball);
    holdShape(this, this.cfg);
    for (const b of this.all) if (b.on) place(b, b.tx, b.ty, b.side === 'home' ? 0 : Math.PI);
  }

  /** A substitution: whoever comes on takes the place of the man who goes off; hurt with no changes left, he just goes. */
  swap(line: ChronicleLine): void {
    if (!line.side || !line.footballerId) return;
    const out = this.who(line.side, line.footballerId);
    if (line.eventKind === 'injury') {
      if (line.family.startsWith('injury.short')) this.sendOff(out);
      return;
    }
    const on = line.inId ? this.view0[line.side].people[line.inId] : undefined;
    const taken = this.sides[line.side].map((b) => b.number);
    let number = on?.number ?? 12 + Math.floor(unit(`${this.view0.matchId}:${line.id}`) * 18);
    while (!on && taken.includes(number)) number += 1;
    Object.assign(out, { id: line.inId ?? null, number, name: on?.name ?? null });
  }

  /** A line of a period already over, when the match is opened again. */
  skip(line: ChronicleLine): void {
    if (line.eventKind === 'periodStart' && line.period !== 'H1' && line.period !== 'PENS') this.taking = other(this.taking);
    if (!line.side || line.footballerId === undefined) return;
    this.line = line;
    if (line.eventKind === 'sub' || line.eventKind === 'injury') {
      this.swap(line);
      this.line = null;
      return;
    }
    const body = this.who(line.side, line.footballerId, SENT_OFF);
    if (line.tab?.type === 'card' && line.tab.color !== 'yellow') this.sendOff(body);
    this.line = null;
  }
}
