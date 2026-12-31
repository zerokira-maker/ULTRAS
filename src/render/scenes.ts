/**
 * What each chronicle line looks like on the pitch: a list of beats for the director. The phrase decides the
 * details (presentation/phrases.json), so that picture and text tell the same thing. Points are written as
 * seen by the side that attacks to the right. Nothing here changes the match: it only draws it.
 */
import type { PlayPhrase, ShotOrigin, ShotPhrase } from '@/data/schemas/presentation';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { Side } from '@/sim/football/liveTypes';
import { SENT_OFF, type ShotPlan, type Stage } from './director';
import { kick, stop, type Body } from './motion';
import { BOX, clamp, GOAL, MIDDLE, other, PITCH } from './pitch';

const L = PITCH.length;
const W = PITCH.width;
const SPOT = L - BOX.spot;

/** The phrase of a line in its table; null = staged from the event alone. */
export function shotPhrase(s: Stage, line: ChronicleLine): ShotPhrase | null {
  return s.presentation.phrases.shots[line.family]?.[line.variant - 1] ?? null;
}
export function playPhrase(s: Stage, line: ChronicleLine): PlayPhrase {
  return s.presentation.phrases.play[line.family]?.[line.variant - 1] ?? {};
}

/** Writes the beats of a line on the stage. */
export function sceneFor(s: Stage, line: ChronicleLine, next: ChronicleLine | null): void {
  const { side } = line;
  const chance = line.eventKind === 'shot' || line.eventKind === 'goal';
  // A shot goes on from the pass before it, with the same picture.
  if (!chance) {
    s.free();
    s.danger = 0;
    s.view = 'play';
  }
  switch (line.eventKind) {
    case 'periodStart':
      return periodStart(s, line);
    case 'periodEnd':
      // The last period: three whistles now, and the line of the result only says how it ended.
      return whistleAll(s, next?.eventKind === 'fullTime' ? 'fullTime' : 'halfTime');
    case 'fullTime':
      return s.mode === 'break' ? s.reveal() : whistleAll(s, 'fullTime');
    case 'possession':
      if (side) gain(s, side);
      return s.reveal();
    case 'recovery':
      if (side) gain(s, side);
      return s.reveal();
    case 'sub':
    case 'injury':
      s.swap(line);
      return;
    case 'attack':
      return side && attack(s, line, side);
    case 'keyPass':
      return side && keyPass(s, line, side, next && next.side === side && next.shot ? next : null);
    case 'corner':
      return side && corner(s, line, side);
    case 'offside':
      return side && offside(s, line, side);
    case 'foul':
      return side && foul(s, line, side);
    case 'card':
      return side && card(s, line, side);
    case 'penaltyAwarded':
      return side && penaltyAwarded(s, line, side, next && next.side === side && next.shot ? next : null);
    case 'shootoutKick':
      return side && spotKick(s, line, side, true);
    case 'shot':
    case 'goal':
      if (!side) return;
      return line.shot?.penalty ? spotKick(s, line, side, false) : shot(s, line, side);
    default:
      // Crowd, curva, stoppage, colour lines: the match goes on under the text.
      return;
  }
}

/* ------------------------------------------------------------------ helpers */

/** `side` gets the ball, if it has not got it: the other side loses a pass, or it takes its own restart. */
function gain(s: Stage, side: Side, except: Body | null = null): void {
  if (s.poss === side && s.owner && s.owner.side === side) return;
  let to: Body;
  // The goalkeeper kicks long, the others look for somebody near.
  const far = s.owner?.slot === 0 || Math.abs(s.ball.x - L / 2) > L / 2 - 8;
  s.add(
    far ? s.cfg.ticks.gainFar : s.cfg.ticks.gain,
    () => {
      const { ball } = s;
      const from = s.owner?.side ?? s.dead?.side ?? other(side);
      s.dead = null;
      s.mode = 'open';
      const ahead = far ? 26 : 9;
      const x = clamp(ball.x + (s.x(from, ahead) - s.x(from, 0)), 6, L - 6);
      const y = clamp(ball.y + (MIDDLE - ball.y) * 0.35, 6, W - 6);
      to = s.nearest(side, x, y, s.owner, except);
      const ty = to.y + (y - to.y) * 0.5;
      // Nobody gets it in the box he attacks, nor loses it there: that takes an event of the match.
      s.passTo(to, s.outside(from, s.outside(side, to.x + (x - to.x) * 0.5, ty), ty), ty);
    },
    () => s.take(to),
  );
}


/** The ball gets to a point through a team-mate, or its carrier takes it there when it is near. */
function carry(s: Stage, side: Side, x: number, y: number, ticks: number, to?: () => Body): void {
  const reach = ticks * s.cfg.ball.reach;
  let body: Body;
  s.add(
    ticks,
    () => {
      let [px, py] = [s.x(side, x), s.y(side, y)];
      const wanted = to?.();
      const owner = s.owner;
      // From very far it gets only part of the way: the next pass does the rest.
      const far = Math.hypot(px - s.ball.x, py - s.ball.y);
      if (!wanted && far > reach) {
        px = s.ball.x + ((px - s.ball.x) * reach) / far;
        py = s.ball.y + ((py - s.ball.y) * reach) / far;
      }
      body = wanted ?? s.nearest(side, px, py);
      if (owner && body === owner) {
        s.pace(0.25 + Math.hypot(owner.x - px, owner.y - py) / (s.cfg.motion.run * 0.9));
        s.send(owner, px, py, s.cfg.motion.run);
      } else s.passTo(body, px, py);
    },
    () => {
      if (s.owner !== body) s.take(body);
      else body.busy = false;
    },
  );
}

/** The ball goes to a point and `side` gets it there. */
function clear(s: Stage, side: Side, x: number, y: number, ticks: number, loft = 1.5, from?: () => void): void {
  let to: Body;
  s.add(
    ticks,
    () => {
      from?.();
      const [px, py] = [s.x(side, x), s.y(side, y)];
      to = s.nearest(side, px, py, s.owner);
      s.passTo(to, px, py, loft);
    },
    () => s.take(to),
  );
}

/** A defender gets to the ball before the man it was meant for. */
function cutOut(s: Stage, side: Side, x: number, y: number, ticks: number, loft = 0): void {
  const against = other(side);
  let to: Body;
  s.add(
    ticks,
    () => {
      const [px, py] = [s.x(side, x), s.y(side, y)];
      const runner = s.nearest(side, px, py, s.owner);
      to = s.nearest(against, px, py);
      s.passTo(to, px, py, loft);
      if (runner !== s.owner) s.send(runner, px - (s.x(side, 2) - s.x(side, 0)), py + 1.5);
    },
    () => s.take(to),
  );
}

/** Ball over the goal line: it comes back for the goal kick. The last beat of the scene. */
function goalKick(s: Stage, side: Side, run: number, back: number): void {
  const x = s.x(side, L - 5.5);
  const y = s.y(side, MIDDLE + (s.u(9) < 0.5 ? -5 : 5));
  s.add(run, undefined, undefined, 1);
  s.add(back, () => s.roll(x, y, 0, s.pace(1)), () => s.deadAt(other(side), x, y, true));
}

/* ------------------------------------------------------------------ periods */

function periodStart(s: Stage, line: ChronicleLine): void {
  const { ticks, rate } = s.cfg;
  // Ends and kick-off change with the half.
  if (line.period !== 'H1' && line.period !== 'PENS') s.taking = other(s.taking);
  s.lineUp();
  s.fade = 1;
  s.cue({ kind: 'cut' });
  if (s.shootout) {
    s.add(ticks.whistle, undefined, () => s.cue({ kind: 'whistle', why: 'start' }), 1);
    return s.reveal();
  }
  const side = s.taking;
  let kicker: Body;
  s.add(
    ticks.whistle,
    () => {
      kicker = s.nearest(side, L / 2, MIDDLE);
      s.send(kicker, s.x(side, L / 2 - 0.9), MIDDLE);
    },
    () => s.cue({ kind: 'whistle', why: 'start' }),
    1,
  );
  s.reveal();
  kickOff(s, side, ticks.kickOff);
  s.add(1, undefined, undefined, rate.idle);
}

/** First touch from the centre spot, backwards. */
function kickOff(s: Stage, side: Side, ticks: number): void {
  let to: Body;
  s.add(
    ticks,
    () => {
      s.mode = 'open';
      s.poss = side;
      to = s.nearest(side, s.x(side, 36), MIDDLE + (s.u(1) - 0.5) * 20);
      s.passTo(to, to.x, to.y);
    },
    () => s.take(to),
  );
}

function whistleAll(s: Stage, why: 'halfTime' | 'fullTime'): void {
  s.add(s.cfg.ticks.whistle, undefined, () => {
    s.cue({ kind: 'whistle', why });
    s.free();
    s.owner = null;
    s.dead = null;
    s.mode = 'break';
    const near = Math.min(s.ball.x, L - s.ball.x, s.ball.y, W - s.ball.y) < 4;
    if (s.ball.z > 0 && !near) kick(s.ball, s.ball.vx * 0.3, s.ball.vy * 0.3, 0);
    else stop(s.ball);
    // Just gone out when it blows: it lies on the line.
    s.ball.x = clamp(s.ball.x, 0, L);
    s.ball.y = clamp(s.ball.y, 0, W);
    if (near) s.ball.z = 0;
  });
  s.reveal();
}

/* ------------------------------------------------------------------ attacks */

/** Lane of an attack: y as seen by who attacks. */
function laneOf(s: Stage, phrase: PlayPhrase): number {
  const wing = s.u(11) < 0.5 ? 9 : W - 9;
  switch (phrase.lane) {
    case 'left':
      return 9;
    case 'right':
      return W - 9;
    case 'wing':
    case 'switch':
      return wing;
    case 'centre':
    case 'box':
      return MIDDLE - 8 + s.u(12) * 16;
    default:
      return 14 + s.u(13) * 40;
  }
}

function attack(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks } = s.cfg;
  const p = playPhrase(s, line);
  const y = laneOf(s, p);
  const x = 74 + s.u(14) * 9;
  const def = other(side);
  s.attacking = side;
  const near = () => {
    s.view = 'attack';
    s.danger = 1;
  };
  if (p.how === 'press') {
    // They have it in their own third, and lose it there.
    clear(s, def, L - 78, W - y, ticks.zone, 0.4);
    s.add(4, near);
    cutOut(s, def, L - 80, W - y, ticks.finish);
    return s.reveal();
  }
  gain(s, side);
  // A long change of side takes its time from the way up the pitch.
  const zone = ticks.zone - Math.max(0, s.written - ticks.gain) / 2;
  if (p.how === 'long') {
    s.add(8);
    s.add(1, near);
    if (p.end === 'cut') cutOut(s, side, x + 4, y, ticks.zone + 6, 5);
    else if (p.end === 'keeper') toKeeper(s, side, ticks.zone + 6, 5);
    else out(s, side, y, ticks.zone + 6, 4);
    s.reveal();
    return after(s, side, p);
  }
  // Up the pitch in two passes; a change of play starts from the other side.
  carry(s, side, x - 15, p.lane === 'switch' ? W - y : y + (MIDDLE - y) * 0.35, zone - 8);
  s.add(1, near);
  carry(s, side, x, y, zone - 4);
  switch (p.end) {
    case 'cleared':
      if (p.how === 'cross') cutOut(s, side, 96, MIDDLE + (y < MIDDLE ? -3 : 3), ticks.finish, 3.2);
      else {
        carry(s, side, 91, MIDDLE + (s.u(15) - 0.5) * 16, ticks.finish - 10);
        cutOut(s, side, 93, MIDDLE + (s.u(16) - 0.5) * 14, 12);
      }
      break;
    case 'cut':
      cutOut(s, side, x + 9, y + (MIDDLE - y) * 0.5, ticks.finish - 6);
      break;
    case 'keeper':
      toKeeper(s, side, ticks.finish, p.how === 'cross' ? 3.5 : 1);
      break;
    case 'out':
      out(s, side, y, ticks.finish, 0.6);
      break;
    case 'back':
      s.add(10);
      carry(s, side, x - 16, y + (MIDDLE - y) * 0.6, ticks.finish - 6);
      break;
    default:
  }
  s.reveal();
  after(s, side, p);
}

/** What follows an attack once the text is out: a clearance, or the goal kick. */
function after(s: Stage, side: Side, p: PlayPhrase): void {
  const left = s.duration - s.written;
  if (p.end === 'cleared') clear(s, other(side), 34 + s.u(17) * 8, 12 + s.u(18) * 44, Math.min(22, left - 1), 3);
  else if (p.end === 'out') goalKick(s, side, 5, Math.min(20, left - 6));
}

function toKeeper(s: Stage, side: Side, ticks: number, loft: number): void {
  const keeper = s.keeper(other(side));
  s.add(
    ticks,
    () => s.passTo(keeper, s.x(side, L - 6), s.y(side, MIDDLE + (s.u(19) - 0.5) * 8), loft),
    () => s.take(keeper),
  );
}

function out(s: Stage, side: Side, y: number, ticks: number, loft: number): void {
  const wide = y < MIDDLE ? Math.min(y, MIDDLE - 9) : Math.max(y, MIDDLE + 9);
  s.add(ticks, () => s.roll(s.x(side, L + 2.5), s.y(side, wide), 0, s.pace(Math.abs(s.ball.x - s.x(side, L)) / s.cfg.ball.pass), loft));
}

function keyPass(s: Stage, line: ChronicleLine, side: Side, next: ChronicleLine | null): void {
  const { ticks } = s.cfg;
  const p = playPhrase(s, line);
  const passer = () => s.who(side, line.footballerId, [8, 6, 7, 5]);
  const wing = s.u(21) < 0.5 ? 10 : W - 10;
  const from: [number, number] =
    p.how === 'cross' ? [87, wing] : p.how === 'long' ? [54, 16 + s.u(22) * 36] : [70 + s.u(22) * 5, 18 + s.u(23) * 32];
  s.attacking = side;
  s.danger = 1;
  const first = s.hurry(passer(), s.x(side, from[0]), s.y(side, from[1]), ticks.gain + ticks.zone);
  if (s.owner !== first) gain(s, side, first);
  carry(s, side, from[0], from[1], ticks.zone, passer);
  s.until(ticks.keyPassAt, () => {
    s.calm();
    s.view = 'pass';
    s.danger = 2;
    s.mark(passer(), true);
  });
  let to: Body;
  // Who will shoot is already on his way.
  const wide = p.lane === 'wing';
  const y = p.how === 'cross'
    ? MIDDLE + (wing < MIDDLE ? 1 : -1) * (1 + s.u(24) * 5)
    : wide ? wing : MIDDLE + (s.u(24) - 0.5) * 22;
  const at: [number, number] = [s.x(side, p.how === 'cross' ? 95 : (wide ? 80 : 87) + s.u(25) * 4), s.y(side, y)];
  const receiver = () => {
    const who = passer();
    const wanted = next ? shooterOf(s, next, side) : who;
    return wanted === who ? s.nearest(side, at[0], at[1], who) : wanted;
  };
  s.hurry(receiver(), at[0] - (s.x(side, 9) - s.x(side, 0)), at[1], ticks.keyPassAt);
  s.add(
    ticks.zone,
    () => {
      to = receiver();
      s.passTo(to, at[0], at[1], p.how === 'cross' ? 3 : 0);
    },
    () => {
      s.take(to);
      s.mark(to, false);
    },
  );
  s.reveal();
  // Towards the goal while the text says it.
  s.add(s.duration - s.written, () => s.send(to, to.x + (s.x(side, 3) - s.x(side, 0)), to.y + (MIDDLE - to.y) * 0.1, s.cfg.motion.run * 0.7));
}

/* -------------------------------------------------------------------- shots */

const shooterOf = (s: Stage, line: ChronicleLine, side: Side): Body =>
  // Own goals: the text names who turns it in, not who had shot.
  s.who(side, line.tab?.type === 'goal' && line.tab.ownGoal ? null : line.footballerId, [10, 9, 8, 7]);

function originOf(s: Stage, origin: ShotOrigin, u: number, v: number): [number, number] {
  const { x: [from, to], off } = s.cfg.origins[origin];
  // From a tight angle there are only the two sides.
  return [from + u * (to - from), MIDDLE + off * (origin === 'side' ? (v < 0.5 ? -1 : 1) : 2 * v - 1)];
}

/** Where the ball ends on the goal line (y, z), as seen by who shoots. `from` = y of the shot. */
function aim(s: Stage, p: ShotPhrase, line: ChronicleLine, from: number, penalty: boolean): [number, number] {
  const u = s.u(31);
  const v = s.u(32);
  const far = from < MIDDLE ? 1 : -1;
  const side = p.post === 'centre' ? 0 : p.post === 'near' ? -far : p.post === 'far' ? far : u < 0.62 ? far : -far;
  const low = p.low || p.end === 'low';
  switch (p.end) {
    case 'over':
      return [MIDDLE + side * v * 3, GOAL.height + 0.7 + u];
    case 'stand':
      return [MIDDLE + side * v * 4, GOAL.height + 5 + u * 2];
    case 'wide':
      return [MIDDLE + side * (GOAL.half + 1 + v * 1.8), low ? 0 : u * 1.4];
    case 'veryWide':
      return [MIDDLE + side * (GOAL.half + 7 + v * 5), u * 2];
    case 'in':
    case 'out': {
      const part = line.shot?.part ?? 'post';
      if (part === 'bar') return [MIDDLE + side * v * 2.7, GOAL.height];
      return [MIDDLE + side * GOAL.half, part === 'angle' ? GOAL.height : low ? 0 : 0.3 + v * 1.4];
    }
    case 'corner':
      return [MIDDLE + side * (GOAL.half - 0.45), GOAL.height - 0.5];
    case 'centre':
      return [MIDDLE + (v - 0.5) * 0.8, 1.2];
    case 'low':
      return [MIDDLE + side * (2.4 + v * 0.7), 0];
    case 'any':
      return [MIDDLE + side * (1.9 + v * 1.3), low ? 0 : u * 1.7];
    default:
      // Saved: within the reach of the goalkeeper.
      return [MIDDLE + side * (penalty ? 1.5 : p.end === 'hold' ? 0.4 : 1.4) + (v - 0.5) * 0.8, low ? 0.1 : p.end === 'hold' ? 0.6 : 0.4 + u * 1.3];
  }
}

function shot(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks, slowFromWeight } = s.cfg;
  const p = shotPhrase(s, line) ?? { end: line.shot?.outcome === 'goal' ? 'any' : line.shot?.outcome === 'off' ? 'wide' : 'parry' };
  const slow = line.weight >= slowFromWeight;
  const strikeAt = slow ? ticks.buildSlow : ticks.build;
  const own = line.tab?.type === 'goal' && line.tab.ownGoal;
  const shooter = () => shooterOf(s, line, side);
  const origin = p.from ?? (s.u(33) < 0.35 ? 'edge' : 'box');
  let [x, y] = originOf(s, origin, s.u(34), s.u(35));
  if (own) [x, y] = p.own === 'shot' ? [86, MIDDLE + (s.u(35) < 0.5 ? -8 : 8)] : [91, s.u(35) < 0.5 ? 12 : W - 12];
  s.attacking = side;
  s.view = 'attack';
  s.danger = 2;
  const first = s.hurry(shooter(), s.x(side, x), s.y(side, y), strikeAt - ticks.control - 4);
  if (s.owner !== first) {
    gain(s, side, first);
    // The ball reaches him while he is running, a few steps before the shot.
    s.add(strikeAt - ticks.control - ticks.zone - s.written);
    carry(s, side, x - 2, y, ticks.zone, shooter);
  }
  s.until(strikeAt, () => {
    const b = s.owner ?? shooter();
    s.view = 'shot';
    s.danger = 3;
    s.mark(b, !own && line.footballerId !== null);
    // To the spot he shoots from; whoever is marking him closes in.
    s.calm();
    s.pace(Math.hypot(b.x - s.x(side, x), b.y - s.y(side, y)) / s.cfg.motion.run, 0.8, 2.4);
    s.send(b, s.x(side, x), s.y(side, y));
    if (p.end === 'line') s.send(s.nearest(other(side), s.x(side, L - 1), MIDDLE), s.x(side, L - 1), s.y(side, MIDDLE));
  });
  if (own) return ownGoal(s, line, side, p);
  finish(s, line, side, p, false, y);
}

/** From the kick to the end of the line, for shots in play and from the spot. `from` = y of the shot. */
function finish(s: Stage, line: ChronicleLine, side: Side, p: ShotPhrase, penalty: boolean, from = MIDDLE): void {
  const { rate, ball: ballCfg, slowFromWeight, motion, ticks } = s.cfg;
  const def = other(side);
  const slow = line.weight >= slowFromWeight;
  const keeper = s.keeper(def);
  const near = p.end === 'near';
  const flight = near ? ticks.flightNear : slow ? ticks.flightSlow : ticks.flight;
  const [goalY, z] = aim(s, p, line, from, penalty);
  const goal = line.shot?.outcome === 'goal' || line.tab?.type === 'goal';
  const plan: ShotPlan = { side, end: p.end, penalty, goal, slow, at: s.written, shooter: null, blocker: null };
  s.shot = plan;
  s.add(flight, () => {
    const { ball } = s;
    plan.shooter = s.owner ?? s.nearest(side, ball.x, ball.y);
    s.calm();
    let blocker: Body;
    let [tx, ty, tz] = [s.x(side, L), s.y(side, goalY), z];
    s.cue({ kind: 'strike', side });
    if (near) {
      // Somebody throws himself in front of it.
      blocker = s.nearest(def, ball.x + (tx - ball.x) * 0.2, ball.y + (ty - ball.y) * 0.2);
      const k = clamp(Math.hypot(blocker.x - ball.x, blocker.y - ball.y) / Math.hypot(tx - ball.x, ty - ball.y), 0.16, 0.45);
      [tx, ty, tz] = [ball.x + (tx - ball.x) * k, ball.y + (ty - ball.y) * k, 0.6];
      s.send(blocker, tx, ty, motion.sprint * 1.3);
      plan.blocker = blocker;
    } else if (p.end === 'line') {
      blocker = s.nearest(def, s.x(side, L), MIDDLE);
      [tx, ty, tz] = [s.x(side, L - 0.7), s.y(side, MIDDLE + (goalY - MIDDLE) * 0.5), 0.5];
      s.send(blocker, tx, ty);
      plan.blocker = blocker;
    }
    const saved = p.end === 'hold' || p.end === 'parry' || p.end === 'fingertips' || p.end === 'punch';
    if (saved) tx = s.x(side, L - 1.2);
    const d = Math.hypot(tx - ball.x, ty - ball.y);
    const seconds = s.pace(d / (penalty ? ballCfg.shot * 0.75 : ballCfg.shot), slow ? rate.slow * 0.75 : 0.8, slow ? rate.slow * 1.5 : 1.6);
    s.roll(tx, ty, tz, seconds, p.end === 'over' || p.end === 'stand' || p.low || z < 0.2 ? 0 : 0.5);
    dive(s, side, keeper, p, goalY, saved ? ty : null);
  });
  s.reveal();
  if (s.shootout) return afterKick(s, line, side, p, goalY);

  const left = () => s.duration - s.written;
  switch (p.end) {
    case 'over':
    case 'stand':
    case 'wide':
    case 'veryWide':
      s.add(1, () => {
        s.cue({ kind: 'miss', side });
        s.danger = 0;
        // On behind the goal, until somebody stops it.
        const { ball } = s;
        kick(ball, clamp(ball.vx, -16, 16) * 0.55, clamp(ball.vy, -16, 16) * 0.55, clamp(ball.vz, -4, 6));
      });
      if (left() > 60) {
        s.add(left() - 40, undefined, undefined, 1);
        s.add(1, () => s.free());
      }
      return goalKick(s, side, 6, left() - 7);
    case 'near':
    case 'line':
      s.add(1, () => {
        s.cue({ kind: 'block', side: def });
        s.danger = 1;
      });
      return clear(s, def, 17, goalY < MIDDLE ? W - 14 : 14, Math.min(24, left()), 1.2, () => (s.poss = def));
    case 'in':
    case 'out': {
      const y = goalY;
      s.add(1, () => {
        const { ball } = s;
        s.cue({ kind: 'woodwork', side, part: line.shot?.part ?? 'post', x: ball.x, y: ball.y });
        s.danger = p.end === 'in' ? 2 : 0;
        if (p.end === 'out') kick(ball, s.x(side, 9) - s.x(side, 0), (s.y(side, y) - MIDDLE) * 1.6, 3);
      });
      if (p.end === 'out') {
        if (left() > 60) s.add(left() - 34, undefined, undefined, 1);
        return goalKick(s, side, 10, Math.min(24, left() - 11));
      }
      if (p.post === 'far') {
        // From one post along the line to the other side.
        s.add(12, () => s.roll(s.x(side, L - 1), s.y(side, MIDDLE - Math.sign(y - MIDDLE) * 6), 0, s.pace(0.5)));
      } else s.add(12, () => s.roll(s.x(side, L - 7), s.y(side, y + (y - MIDDLE) * 0.8 + (s.u(36) - 0.5) * 4), 0, s.pace(0.45), 1));
      clear(s, def, 24, y < MIDDLE ? W - 12 : 12, 24, 3, () => (s.poss = def));
      return s.add(1, () => (s.danger = 0));
    }
    case 'hold':
      s.add(1, () => {
        s.cue({ kind: 'save', side: def, body: keeper });
        s.danger = 0;
        s.take(keeper);
        keeper.busy = true;
      });
      return s.add(Math.min(40, left()), undefined, () => (keeper.busy = false), 1);
    case 'parry':
    case 'fingertips':
    case 'punch': {
      s.add(1, () => {
        s.cue({ kind: 'save', side: def, body: keeper });
        s.poss = def;
      });
      const y = goalY < MIDDLE ? 1 : -1;
      const [bx, by, loft] = p.end === 'punch' ? [26, MIDDLE + y * 8, 4] : p.end === 'fingertips' ? [6, MIDDLE + y * 21, 1.5] : [13, MIDDLE + y * 17, 1];
      clear(s, def, bx, by, 30, loft);
      return s.add(1, () => (s.danger = 0));
    }
    default:
      return celebrate(s, line, side, p, goalY);
  }
}

/** Shoot-out: the ball goes in, or it stops around there; the next one walks up in the next line. */
function afterKick(s: Stage, line: ChronicleLine, side: Side, p: ShotPhrase, goalY: number): void {
  s.add(s.duration - s.written, () => {
    const { ball } = s;
    const keeper = s.keeper(other(side));
    s.danger = 0;
    if (line.shot?.outcome === 'goal') {
      s.cue({ kind: 'goal', side, x: ball.x, y: ball.y });
      s.inGoal(side);
      return;
    }
    if (p.end === 'hold' || p.end === 'parry') s.cue({ kind: 'save', side: keeper.side, body: keeper });
    else s.cue({ kind: 'miss', side });
    if (p.end === 'hold') {
      s.take(keeper);
      s.mode = 'shootout';
      keeper.busy = true;
    } else if (p.end === 'parry') kick(ball, -9, goalY < MIDDLE ? -8 : 8, 2);
    else kick(ball, 9, (goalY - MIDDLE) * 1.2, 1);
  }, undefined, 1);
}

/** The goalkeeper reacts to a shot: he gets there, he is a moment late, he goes the wrong way. */
function dive(s: Stage, side: Side, keeper: Body, p: ShotPhrase, y: number, at: number | null): void {
  const { sprint } = s.cfg.motion;
  if (p.keeper === 'still') return s.send(keeper, keeper.x, at ?? keeper.y, sprint * (at === null ? 0.1 : 0.8));
  if (p.keeper === 'out') return s.send(keeper, s.x(side, L - 6), s.y(side, MIDDLE + (y - MIDDLE) * 0.4), sprint);
  if (at !== null) return s.send(keeper, s.x(side, L - 0.9), at, sprint * 1.4);
  const wrong = p.keeper === 'wrong' ? -1 : 1;
  const reach = Math.abs(y - MIDDLE) > GOAL.half + 1 ? 0.3 : 0.62;
  s.send(keeper, s.x(side, L - 0.7), s.y(side, MIDDLE + (y - MIDDLE) * reach * wrong - (wrong < 0 ? 0.8 * Math.sign(y - MIDDLE) : 0)), sprint);
}

function ownGoal(s: Stage, line: ChronicleLine, side: Side, p: ShotPhrase): void {
  const def = other(side);
  let who: Body;
  const y = MIDDLE + (s.u(37) - 0.5) * 5;
  s.add(26, () => {
    who = s.nearest(def, s.x(side, 99), s.y(side, y));
    s.cue({ kind: 'strike', side });
    s.passTo(who, s.x(side, 99), s.y(side, y), p.own === 'cross' ? 2.6 : 0.3, 0.4);
  });
  s.add(30, () => {
    s.mark(who, false);
    s.roll(s.x(side, L), s.y(side, MIDDLE + (s.u(38) < 0.5 ? -1 : 1) * 2.2), 0.4, s.pace(0.35, 0.3, 1));
    dive(s, side, s.keeper(def), { end: 'any', keeper: 'wrong' }, MIDDLE + 2, null);
  });
  s.reveal();
  celebrate(s, line, side, p, y);
}

function celebrate(s: Stage, line: ChronicleLine, side: Side, p: ShotPhrase, y: number): void {
  const { ticks, motion } = s.cfg;
  const back = ticks.walkBack;
  const own = line.tab?.type === 'goal' && line.tab.ownGoal;
  s.add(
    s.duration - s.written - back,
    () => {
      const { ball } = s;
      s.cue({ kind: 'goal', side, x: ball.x, y: ball.y });
      s.inGoal(side);
      s.danger = 0;
      s.view = 'goal';
      s.free();
      s.poss = null;
      s.mode = 'kickOff';
      s.taking = other(side);
      const scorer = own ? s.nearest(side, ball.x, ball.y) : shooterOf(s, line, side);
      s.focus = scorer;
      if (!own) s.mark(scorer, line.footballerId !== null);
      const low = y < MIDDLE;
      const [cx, cy] =
        p.cheer === 'bench' ? [L / 2 + 14, W - 1.5] : p.cheer === 'ball' ? [L - 1, MIDDLE] : [L - 4, low ? 5 : W - 5];
      s.send(scorer, s.x(side, cx), s.y(side, cy), motion.run);
      // The nearest ones run after him, the others go back slowly.
      let n = 0;
      for (const b of s.all) {
        if (!b.on || b === scorer) continue;
        if (b.side === side && b.slot > 3 && n < 5) {
          const a = (n * Math.PI) / 3 + 0.4;
          s.send(b, scorer.tx + Math.cos(a) * 2.6, scorer.ty + Math.sin(a) * 2.6, motion.run * 0.9);
          n++;
        } else s.send(b, b.x + (b.side === side ? 0 : s.x(side, L / 2) - b.x) * 0.25, b.y, motion.walk);
      }
    },
    undefined,
    1.1,
  );
  s.add(back, () => {
    s.free();
    s.view = 'play';
    // Somebody takes it out of the net and brings it back to the middle.
    s.roll(L / 2, MIDDLE, 0, s.pace(5));
  }, () => {
    s.deadAt(other(side), L / 2, MIDDLE);
    s.mode = 'kickOff';
  });
}

/* --------------------------------------------------------------- dead balls */

function corner(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks } = s.cfg;
  const p = playPhrase(s, line);
  const def = other(side);
  const low = s.u(41) < 0.5;
  const flag: [number, number] = [L - 0.4, low ? 0.4 : W - 0.4];
  const taker = () => s.who(side, line.footballerId, [6, 8, 9]);
  s.attacking = side;
  const away = Math.hypot(s.ball.x - s.x(side, L), s.ball.y - MIDDLE);
  s.hurry(taker(), s.x(side, flag[0]), s.y(side, flag[1]), ticks.finish + ticks.cornerWalk - 6);
  // Put behind by the defence.
  const long = away > 45 ? 11 : 0;
  let mate: Body;
  s.add(ticks.finish + long, () => {
    const from = s.ball;
    // Played short: somebody comes near for it.
    mate = s.nearest(side, s.x(side, L - 9), s.y(side, low ? 9 : W - 9), taker());
    if (p.how === 'short') s.send(mate, s.x(side, L - 9), s.y(side, low ? 9 : W - 9));
    s.view = 'attack';
    s.poss = side;
    s.roll(s.x(side, L + 1.5), s.y(side, low ? 14 : W - 14), 0.2, s.pace(away / 30), away > 45 ? 5 : 1);
    s.dead = null;
    if (from.z > 0) from.z = 0;
  });
  s.add(
    ticks.cornerWalk - long / 2,
    () => {
      s.cue({ kind: 'corner', side });
      s.mode = 'corner';
      s.taking = side;
      s.danger = 1;
      s.dead = null;
      s.owner = null;
      s.mark(taker(), line.footballerId != null);
      s.send(taker(), s.x(side, flag[0] + 0.6), s.y(side, low ? -0.6 : W + 0.6));
      s.roll(s.x(side, flag[0]), s.y(side, flag[1]), 0, s.pace(2.4) * 0.6);
    },
    () => {
      stop(s.ball);
      s.calm();
    },
  );
  const swing = p.how === 'short' ? 17 : ticks.cross;
  if (p.how === 'short') {
    s.add(12, () => {
      s.passTo(mate, s.x(side, L - 9), s.y(side, low ? 9 : W - 9));
      s.mode = 'corner';
    });
  }
  const spot: [number, number] = [L - 7.5, MIDDLE + (low ? -2 : 2) * (s.u(42) * 1.4)];
  const right = s.written + swing;
  if (p.end === 'out') {
    s.add(swing, () => s.roll(s.x(side, L + 2), s.y(side, low ? MIDDLE + 13 : MIDDLE - 13), 0.5, s.pace(1.3), 3.5));
    s.reveal();
    return goalKick(s, side, 4, s.duration - right - 5);
  }
  if (p.end === 'keeper') {
    toKeeper(s, side, swing, 3.5);
    return s.reveal();
  }
  let head: Body;
  s.add(swing, () => {
    head = s.nearest(def, s.x(side, spot[0]), s.y(side, spot[1]));
    s.passTo(head, s.x(side, spot[0]), s.y(side, spot[1]), 3.2, 1.7);
  });
  s.reveal();
  if (p.end === 'again') {
    // Headed behind: the next one is from the other flag.
    return s.add(s.duration - s.written, () => {
      s.free();
      s.danger = 0;
      s.roll(s.x(side, L + 0.4), s.y(side, low ? MIDDLE + 10 : MIDDLE - 10), 0, s.pace(1.1), 1.5);
    }, () => {
      s.mode = 'open';
      s.poss = side;
      s.deadAt(side, s.x(side, L - 0.5), s.y(side, low ? W - 0.5 : 0.5));
    });
  }
  clear(s, def, 27 + s.u(43) * 6, low ? W - 20 : 20, s.duration - s.written - 1, 3, () => {
    s.poss = def;
    s.mode = 'open';
    s.danger = 0;
    s.free();
  });
}

function offside(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks } = s.cfg;
  const p = playPhrase(s, line);
  const who = () => s.who(side, line.footballerId, [10, 9, 8]);
  s.attacking = side;
  // Near enough to put it in all the same, when the text says so.
  const deep = p.end === 'net' ? 84 : 72;
  const has = s.poss === side && s.owner?.side === side;
  s.hurry(who(), s.x(side, deep), MIDDLE + (s.u(61) - 0.5) * (p.end === 'net' ? 24 : 36), (has && p.end !== 'net' ? 0 : ticks.gain) + ticks.zone);
  // The man in front does not pass to himself.
  if (s.owner === who() || (has && p.end === 'net')) carry(s, side, 54, MIDDLE, ticks.gain, () => s.nearest(side, s.x(side, 54), MIDDLE, who()));
  else gain(s, side, who());
  s.add(
    ticks.zone,
    () => {
      const b = who();
      s.view = 'attack';
      s.mark(b, true);
      s.passTo(b, s.x(side, clamp(s.x(side, b.x) + 14, 62, deep + 10)), b.y + (MIDDLE - b.y) * 0.3);
    },
    () => {
      s.cue({ kind: 'whistle', why: 'offside' });
      s.cue({ kind: 'offside', side });
    },
  );
  s.reveal();
  if (p.end === 'net') {
    // He puts it in all the same: nobody celebrates, the goalkeeper takes it from there.
    s.add(12, () => s.roll(s.x(side, L + 1.2), s.y(side, MIDDLE + 1.5), 0.2, s.pace(1.2)));
    return goalKick(s, side, 1, s.duration - s.written - 2);
  }
  s.add(4, () => {
    s.free();
    s.roll(clamp(s.ball.x, 6, L - 6), clamp(s.ball.y, 4, W - 4), 0, s.pace(0.2, 1));
  }, () => {
    stop(s.ball);
    s.deadAt(other(side), s.ball.x, s.ball.y);
  });
}

/** `side` committed it: the other one was on the ball. */
function foul(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks, motion } = s.cfg;
  const p = playPhrase(s, line);
  const victims = other(side);
  const who = () => s.who(side, line.footballerId, [5, 6, 2, 3, 7]);
  gain(s, victims);
  // The ball goes towards who will commit it.
  s.add(16, () => {
    const b = who();
    let x = p.lane === 'centre' ? clamp(L / 2, b.x - 14, b.x + 14) : b.x;
    let y = b.y;
    if (s.owner && Math.hypot(b.x - s.owner.x, b.y - s.owner.y) < 9) return;
    const far = Math.hypot(x - s.ball.x, y - s.ball.y);
    const reach = 16 * s.cfg.ball.reach;
    if (far > reach) {
      // Too far for one pass: he comes towards the ball.
      x = s.ball.x + ((x - s.ball.x) * reach) / far;
      y = s.ball.y + ((y - s.ball.y) * reach) / far;
      s.hurry(b, x, y, 16 + ticks.gain);
    }
    const mate = s.nearest(victims, x, y, s.owner);
    s.passTo(mate, mate.x + (x - mate.x) * 0.4, mate.y + (y - mate.y) * 0.3);
  }, () => {
    if (!s.owner) s.take(s.nearest(victims, s.ball.x, s.ball.y));
  });
  let at: [number, number];
  s.add(
    ticks.gain + 4,
    () => {
      const b = who();
      const o = s.owner ?? s.nearest(victims, s.ball.x, s.ball.y);
      s.pace(Math.hypot(b.x - o.x, b.y - o.y) / motion.sprint + 0.15);
      s.send(o, o.x + (b.x - o.x) * 0.35, o.y + (b.y - o.y) * 0.35, motion.run * 0.8);
      s.send(b, o.tx, o.ty);
    },
    () => {
      const b = who();
      s.calm();
      s.cue({ kind: 'whistle', why: 'foul' });
      s.cue({ kind: 'foul', side });
      s.mark(b, line.footballerId != null);
      at = [clamp(s.ball.x, 3, L - 3), clamp(s.ball.y, 3, W - 3)];
      s.roll(at[0], at[1], 0, 0.05);
    },
  );
  s.reveal();
  s.add(3, undefined, () => {
    stop(s.ball);
    s.deadAt(victims, at[0], at[1]);
  });
  // A breath before the free kick.
  s.add(Math.min(ticks.hold, s.duration - s.written - 1), () => s.free(), undefined, 1);
}

function card(s: Stage, line: ChronicleLine, side: Side): void {
  const { ticks, motion, rate } = s.cfg;
  const color = line.tab?.type === 'card' ? line.tab.color : 'yellow';
  const who = () => s.who(side, line.footballerId, SENT_OFF);
  let whistle = false;
  s.add(
    ticks.hold,
    () => {
      whistle = !s.dead;
      const { ball } = s;
      if (whistle) s.roll(clamp(ball.x, 3, L - 3), clamp(ball.y, 3, W - 3), 0, 0.1);
      s.send(who(), who().x, who().y, motion.walk);
    },
    () => {
      if (whistle) {
        stop(s.ball);
        s.cue({ kind: 'whistle', why: 'card' });
        s.deadAt(other(side), s.ball.x, s.ball.y);
      }
      s.cue({ kind: 'card', side, color });
      s.mark(who(), line.footballerId != null, color === 'yellow' ? 'yellow' : 'red');
    },
    1,
  );
  s.reveal();
  if (color === 'yellow') return s.add(Math.min(40, s.duration - s.written - 1), undefined, () => s.free(), 1);
  // He walks off, by the nearest touchline.
  s.add(
    s.duration - s.written,
    () => {
      const b = who();
      s.send(b, b.x + (L / 2 - b.x) * 0.2, b.y < MIDDLE ? -4 : W + 4, motion.run * 0.62);
    },
    () => {
      s.sendOff(who());
      s.free();
    },
    rate.walk,
  );
}

function penaltyAwarded(s: Stage, line: ChronicleLine, side: Side, next: ChronicleLine | null): void {
  const { ticks, motion, rate } = s.cfg;
  const def = other(side);
  const fouled = () => s.who(side, line.footballerId, [10, 9, 8]);
  s.attacking = side;
  s.view = 'attack';
  s.danger = 2;
  const y = MIDDLE - 10 + s.u(51) * 20;
  const first = s.hurry(fouled(), s.x(side, 91), s.y(side, y), ticks.gain + ticks.zone);
  if (s.owner !== first) gain(s, side, first);
  carry(s, side, 91, y, ticks.zone, fouled);
  s.until(ticks.penaltyFoul, () => {
    s.calm();
    const b = fouled();
    const against = s.nearest(def, b.x, b.y);
    s.view = 'shot';
    s.send(b, b.x + (s.x(side, 2) - s.x(side, 0)), b.y, motion.run);
    s.send(against, b.tx, b.ty);
  });
  s.reveal();
  s.add(
    70,
    () => {
      s.cue({ kind: 'whistle', why: 'penalty' });
      s.cue({ kind: 'penalty', side });
      s.danger = 3;
      s.mark(fouled(), line.footballerId != null);
      const { ball } = s;
      s.roll(ball.x + (s.x(side, 1) - s.x(side, 0)), ball.y, 0, 0.6);
      s.free();
      s.poss = side;
      s.taking = side;
      s.mode = 'penalty';
    },
    undefined,
    0.8,
  );
  setUpPenalty(s, side, next ? () => shooterOf(s, next, side) : fouled, s.duration - s.written, rate.walk);
}

/** Ball on the spot, taker behind it, goalkeeper on his line, everybody else out of the box. */
function setUpPenalty(s: Stage, side: Side, taker: () => Body, ticks: number, rate: number, near = false): void {
  s.add(
    ticks,
    () => {
      const b = taker();
      if (near) s.pace(2);
      s.view = 'attack';
      s.owner = null;
      s.dead = null;
      s.poss = side;
      s.taking = side;
      s.mode = s.shootout ? 'shootout' : 'penalty';
      s.roll(s.x(side, SPOT), MIDDLE, 0, near ? 0.9 : 2.2);
      s.send(b, s.x(side, SPOT - 4), s.y(side, MIDDLE - 1.6), s.cfg.motion.run);
    },
    () => {
      stop(s.ball);
      s.dead = { side, x: s.ball.x, y: s.ball.y, keeper: false };
    },
    rate,
  );
}

/** Penalties, in the match and in the shoot-out: run-up, kick, outcome. */
function spotKick(s: Stage, line: ChronicleLine, side: Side, shootout: boolean): void {
  const { ticks, motion } = s.cfg;
  const p = shotPhrase(s, line) ?? { end: line.shot?.outcome === 'goal' ? 'any' : 'parry' };
  const taker = () => shooterOf(s, line, side);
  s.attacking = side;
  s.view = 'attack';
  s.danger = 3;
  if (shootout) {
    s.free();
    s.danger = 0;
    let b: Body;
    s.add(
      ticks.kickerWalk - ticks.runUp,
      () => {
        b = taker();
        s.owner = null;
        s.dead = null;
        s.poss = side;
        s.taking = side;
        s.mode = 'shootout';
        s.view = 'play';
        s.pace(4.4, 2, 3.4);
        s.roll(s.x(side, SPOT), MIDDLE, 0, 2.4);
        s.send(b, SPOT - 3, MIDDLE - 1.4, motion.sprint);
      },
      () => stop(s.ball),
    );
  } else if (s.mode !== 'penalty') setUpPenalty(s, side, taker, ticks.buildSlow - ticks.runUp, s.cfg.rate.max, true);
  else
    s.add(
      ticks.buildSlow - ticks.runUp,
      () => {
        s.mark(taker(), line.footballerId != null);
        s.send(taker(), s.x(side, SPOT - 4), s.y(side, MIDDLE - 1.6), motion.run);
      },
      undefined,
      1,
    );
  s.add(
    ticks.runUp,
    () => {
      const b = taker();
      s.view = 'shot';
      s.danger = 3;
      s.dead = null;
      s.mark(b, line.footballerId != null);
      s.send(b, s.x(side, SPOT - 0.8), s.y(side, MIDDLE - 0.3), motion.run);
    },
    undefined,
    1.3,
  );
  finish(s, line, side, p, true);
}
