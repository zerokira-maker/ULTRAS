/**
 * The "shot view" (sez. 16.5): a shot of the followed side seen from behind the footballer who takes it.
 * When it opens, the stage plays the shot at once and unseen, up to its outcome, and the scene keeps where
 * everybody was: so the two views tell the same shot, and the match stands still while it is shown. What the
 * stage had to say (text, score, sounds) is kept too, and told when it is seen. Pure, no DOM; every position
 * is turned so that the side attacks towards x = 105. Nothing is allocated while it runs.
 */
import type { StageConfig } from '@/data/schemas/presentation';
import { TICK, type Cue, type ShotPlan, type Stage } from './director';
import { inNet, kick, newBall, stepBall, type Ball, type Body } from './motion';
import { clamp, MIDDLE, PITCH } from './pitch';

export type ShotMode = 'always' | 'goals' | 'never';
export type ShotOutcome = 'goal' | 'save' | 'hold' | 'woodwork' | 'miss' | 'block';

const PEOPLE = 22;
/** More ticks than any run-up and flight last. */
const LONGEST = 240;
const SAVES: readonly ShotPlan['end'][] = ['hold', 'parry', 'fingertips', 'punch'];

export class ShotScene {
  active = false;
  /** Seconds of the scene, and when the kick, the outcome and the end come. */
  time = 0;
  strikeTime = 0;
  outcomeTime = 0;
  endTime = 0;
  plan: ShotPlan | null = null;
  outcome: ShotOutcome = 'miss';
  bodies: readonly Body[] = [];
  /** Places in `bodies`; -1 = nobody. */
  shooter = -1;
  keeper = -1;
  blocker = -1;
  /** Records: the first shown, the one of the kick, the last. */
  first = 0;
  strike = 0;
  last = 0;
  /** By record, then by footballer. */
  readonly x = new Float32Array(LONGEST * PEOPLE);
  readonly y = new Float32Array(LONGEST * PEOPLE);
  readonly face = new Float32Array(LONGEST * PEOPLE);
  /** Metres run since the first record. */
  readonly run = new Float32Array(LONGEST * PEOPLE);
  readonly ballX = new Float32Array(LONGEST);
  readonly ballY = new Float32Array(LONGEST);
  readonly ballZ = new Float32Array(LONGEST);
  private readonly seconds = new Float32Array(LONGEST);
  /** The ball after the outcome: it goes on by itself, the same way as on the pitch. */
  readonly ball: Ball = newBall();
  private flip = false;
  private readonly held: Cue[] = [];
  private told = 0;

  constructor(private readonly cfg: StageConfig) {}

  /** The next tick of the stage starts the run-up of a shot to be shown. */
  due(stage: Stage, followed: Stage['followed'], mode: ShotMode): boolean {
    const { shot, t } = stage;
    if (mode === 'never' || !shot || shot === this.plan || !shot.slow || shot.side !== followed) return false;
    if (mode === 'goals' && !shot.goal && !shot.penalty) return false;
    return t >= shot.at - this.cfg.shotView.lead && t < shot.at;
  }

  open(stage: Stage): void {
    const plan = stage.shot as ShotPlan;
    this.plan = plan;
    this.bodies = stage.all;
    this.flip = stage.x(plan.side, PITCH.length) < PITCH.length / 2;
    this.held.length = this.told = 0;
    this.strike = 0;
    let n = 0;
    this.record(stage, n);
    // Up to the tick that tells the outcome, included.
    while (!stage.over && stage.t <= stage.revealAt && n < LONGEST - 1) {
      stage.tick();
      n++;
      this.record(stage, n);
      for (const cue of stage.cues) {
        if (cue.kind === 'strike') this.strike = n;
        this.held.push(cue);
      }
      stage.cues.length = 0;
    }
    this.last = n;
    this.shooter = plan.shooter ? stage.all.indexOf(plan.shooter) : -1;
    this.blocker = plan.blocker ? stage.all.indexOf(plan.blocker) : -1;
    this.keeper = stage.all.indexOf(stage.keeper(plan.side === 'home' ? 'away' : 'home'));
    this.first = this.runFrom();
    this.outcome = this.outcomeOf(plan);
    this.letGo(stage.ball, plan);
    const { seconds } = this.cfg.shotView;
    this.time = 0;
    this.strikeTime = seconds.hold + seconds.runUp;
    this.outcomeTime = this.strikeTime + (plan.end === 'near' ? seconds.flightNear : seconds.flight);
    this.endTime = this.outcomeTime + seconds.after;
    this.active = true;
  }

  private record(stage: Stage, n: number): void {
    const { ball, all } = stage;
    const at = n * PEOPLE;
    for (let i = 0; i < all.length; i++) {
      const b = all[i] as Body;
      const x = this.fx(b.x);
      const y = this.fy(b.y);
      this.x[at + i] = x;
      this.y[at + i] = y;
      this.face[at + i] = b.face + (this.flip ? Math.PI : 0);
      const before = at - PEOPLE + i;
      this.run[at + i] = n === 0 ? 0 : (this.run[before] as number) + Math.hypot(x - (this.x[before] as number), y - (this.y[before] as number));
    }
    this.ballX[n] = this.fx(ball.x);
    this.ballY[n] = this.fy(ball.y);
    this.ballZ[n] = ball.z;
    this.seconds[n] = stage.seconds;
  }

  private fx(x: number): number {
    return this.flip ? PITCH.length - x : x;
  }
  private fy(y: number): number {
    return this.flip ? PITCH.width - y : y;
  }

  /** The run-up starts a few steps from the ball: before that he may be far out of the picture. */
  private runFrom(): number {
    const { shooter: i, strike } = this;
    if (i < 0) return 0;
    const x = this.x[strike * PEOPLE + i] as number;
    const y = this.y[strike * PEOPLE + i] as number;
    let n = strike;
    while (n > 0 && Math.hypot((this.x[(n - 1) * PEOPLE + i] as number) - x, (this.y[(n - 1) * PEOPLE + i] as number) - y) < this.cfg.shotView.runFrom) n--;
    return n;
  }

  private outcomeOf(plan: ShotPlan): ShotOutcome {
    if (plan.goal) return 'goal';
    if (plan.end === 'hold') return 'hold';
    if (SAVES.includes(plan.end)) return 'save';
    if (plan.end === 'in' || plan.end === 'out') return 'woodwork';
    return plan.end === 'near' || plan.end === 'line' ? 'block' : 'miss';
  }

  /** The ball as the stage leaves it; where the pitch makes it wait for a moment, it comes back at once. */
  private letGo(from: Ball, plan: ShotPlan): void {
    const { ball } = this;
    Object.assign(ball, from);
    ball.x = ball.px = this.fx(from.x);
    ball.y = ball.py = this.fy(from.y);
    if (this.flip) {
      ball.vx = -ball.vx;
      ball.vy = -ball.vy;
    }
    const out = ball.y < MIDDLE ? -1 : 1;
    if (this.outcome === 'save') {
      if (plan.end === 'fingertips') kick(ball, 1.5, out * 11, 3);
      else if (plan.end === 'punch') kick(ball, -10, out * 4, 6);
      else kick(ball, -6, out * 7, 2.5);
    } else if (this.outcome === 'block') kick(ball, -5, out * 6, 3);
    else if (plan.end === 'in') kick(ball, -8, (ball.y - MIDDLE) * 0.8, 1.5);
  }

  /** One step (TICK); what is seen now is told by `tell`. */
  tick(tell: (cue: Cue) => void): void {
    this.time += TICK;
    if (this.time > this.outcomeTime) {
      const { ball, cfg } = this;
      ball.px = ball.x;
      ball.py = ball.y;
      ball.pz = ball.z;
      if (this.outcome !== 'hold') {
        stepBall(ball, null, cfg.ball, TICK * cfg.shotView.afterRate);
        if (this.outcome === 'goal') inNet(ball);
      }
      this.tellAll(tell);
    } else if (this.time >= this.strikeTime && this.told === 0) {
      while (this.told < this.held.length) {
        const cue = this.held[this.told] as Cue;
        if (cue.kind !== 'strike' && cue.kind !== 'pass') break;
        this.told++;
        tell(cue);
      }
    }
  }

  tellAll(tell: (cue: Cue) => void): void {
    while (this.told < this.held.length) tell(this.held[this.told++] as Cue);
  }

  get over(): boolean {
    return this.time >= this.endTime;
  }
  /** What the pitch still has to be told when it comes back. */
  get cues(): readonly Cue[] {
    return this.held;
  }

  /* ------------------------------------------------ the picture at a moment */

  /** Record shown at a moment, with its fraction. */
  at(time: number): number {
    const { strikeTime, outcomeTime } = this;
    const from = strikeTime - this.cfg.shotView.seconds.runUp;
    if (time <= strikeTime) return this.first + (this.strike - this.first) * clamp((time - from) / (strikeTime - from), 0, 1);
    return this.strike + (this.last - this.strike) * clamp((time - strikeTime) / (outcomeTime - strikeTime), 0, 1);
  }

  /** A value of a footballer between two records; `row` = one of the tables above. */
  of(row: Float32Array, i: number, at: number): number {
    const n = Math.min(Math.floor(at), this.last);
    const a = row[n * PEOPLE + i] as number;
    const b = row[Math.min(n + 1, this.last) * PEOPLE + i] as number;
    return a + (b - a) * (at - n);
  }
  ballOf(row: Float32Array, at: number): number {
    const n = Math.min(Math.floor(at), this.last);
    const a = row[n] as number;
    return a + ((row[Math.min(n + 1, this.last)] as number) - a) * (at - n);
  }

  /** How fast he is running (m/s of the pitch). */
  speed(i: number, at: number): number {
    const a = Math.max(0, Math.floor(at) - 4);
    const b = Math.min(this.last, Math.floor(at) + 4);
    const time = (this.seconds[b] as number) - (this.seconds[a] as number);
    return time > 1e-4 ? ((this.run[b * PEOPLE + i] as number) - (this.run[a * PEOPLE + i] as number)) / time : 0;
  }
}
