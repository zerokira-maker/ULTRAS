/**
 * Event-based match engine (M4a): one engine for every match. A step-wise state
 * machine over LiveMatchState (plain JSON): each step is a period transition, a
 * simulated minute or a shoot-out kick. Pure: no World access (day.ts / live.ts
 * build the setup and record the result).
 *
 * Determinism: the match has its own RNG stream (matchSeed(world seed, match id)),
 * so the result never depends on the order matches are played or on the main
 * stream, and Simula (runToEnd) = Gioca (advance step by step) for the same setup.
 * Every minute consumes exactly MINUTE_DRAWS floats whatever happens (common
 * random numbers): a curva intervention changes rates, not the random sequence,
 * so its effect is local and measurable.
 *
 * Per minute (balance football.match + football.liveMatch, support.live):
 *   adv        = homeAdvantage(live barometers)         (0 on neutral ground, capped)
 *   xg         = expectedGoals(eff - reds * penalty, adv) per 90'
 *   goal rate  = xg / 90 * late-goal slope * game state (trailing pushes, leader sits back) * ET factor
 *   shots      = perTeamPerMatch / 90 * (rate / base rate)^elasticity;  P(goal|shot) = rate / shots
 *   both rates also follow the inertia of the match (flow.ts), the legs and the coach's stance (bench.ts) and what
 *   the minute before left open (`chain`: a corner, a ball won back, an attack)
 *   then one secondary event (penalty, foul [+card], corner, recovery, offside, attack, possession note; after a
 *   shot saved or blocked it may be the corner that comes from it), injuries, the two coaches,
 *   possession shares, barometer minute, crowd events.
 */
import { active, coachMinute, initialBench, injuryMinute, missing, pickWith, stanceFactors, tire, tiredness } from './bench';
import { flowMinute, flowOf, push } from './flow';
import { cyrb53 } from '@/core/hash';
import { Rng } from '@/core/rng';
import type { FootballBalance, Position } from '@/data/schemas/footballBalance';
import type { SupportBalance } from '@/data/schemas/supportBalance';
import type { MatchdayBalance } from '@/data/schemas/matchdayBalance';
import type { ClosureChoice } from '@/sim/club/types';
import { curvaGoal, curvaMinute, crowdShift, initCurva } from '@/sim/support/barometer';
import { initPanel, panelMinute } from '@/sim/support/panel';
import type { PanelSetup } from '@/sim/support/types';
import type {
  CardColor,
  ChainKind,
  EventWeight,
  LiveEvent,
  LiveMatchState,
  LiveSideState,
  PlayingPeriod,
  ShotOutcome,
  Side,
  SquadEntry,
  TeamStats,
} from './liveTypes';
import { effectiveStrength, expectedGoals, homeAdvantage, newShootout, shootoutKick } from './matchEngine';
import { clamp } from './math';
import type { CompetitionKind } from './state';
import type { MatchResult } from './types';

export interface EngineConfig {
  football: FootballBalance;
  support: SupportBalance;
  matchday: MatchdayBalance;
}

export interface LiveSideSetup {
  clubId: string;
  strength: number;
  coachQuality: number;
  squad: SquadEntry[];
  /** Pre-match IT (0-100). */
  support: number;
  /** Curva energy at kickoff (weather, sim/weather/effects.ts); default balance support.live.energy.start. */
  energy?: number;
}

export interface LiveMatchSetup {
  matchId: string;
  date: string;
  kickoff: string;
  kind: CompetitionKind;
  competitionId: string;
  neutral: boolean;
  knockout: boolean;
  drawWinner: Side | null;
  detailed: boolean;
  /** Curva panel of the followed side (M4b); detailed matches only, null = none. */
  panel?: PanelSetup | null;
  /** Our sector is closed: where the curva is (sim/club/sector.ts). */
  curvaOut?: ClosureChoice;
  /** The away fans are kept out (sim/politics/measures.ts). */
  guestsOut?: true;
  /** matchSeed(world.seed, matchId). */
  seed: number;
  home: LiveSideSetup;
  away: LiveSideSetup;
}

/** Floats consumed by every simulated minute (see header). */
const MINUTE_DRAWS = 18;
/** Football rules, not balance. */
const HALF = 45;
const ET_HALF = 15;
/** Shoot-out takers cycle over a full side. */
const SIDE_SIZE = 11;

export type NewEvent = LiveEvent extends infer E
  ? E extends LiveEvent
    ? Omit<E, 'seq' | 'period' | 'minute' | 'added' | 'score'>
    : never
  : never;

/** Seed of a match's dedicated stream. */
export function matchSeed(worldSeed: number, matchId: string): number {
  return parseInt(cyrb53(matchId, worldSeed).slice(-8), 16) >>> 0;
}

function emptyStats(): TeamStats {
  return {
    shots: 0,
    onTarget: 0,
    woodwork: 0,
    corners: 0,
    fouls: 0,
    offsides: 0,
    yellow: 0,
    red: 0,
    possession: 0,
  };
}

export function createLiveMatch(cfg: EngineConfig, setup: LiveMatchSetup): LiveMatchState {
  const m = cfg.football.match;
  const st = cfg.football.liveMatch.stoppage;
  const rng = Rng.fromSeed(setup.seed);
  const side = (s: LiveSideSetup): LiveSideState => ({
    clubId: s.clubId,
    eff: effectiveStrength(m, s, rng),
    squad: s.squad.map((f) => ({ ...f })),
    booked: [],
    sentOff: [],
    bench: initialBench(s.squad),
    stats: emptyStats(),
    scorers: [],
    curva: initCurva(cfg.support.live, s.support, s.energy),
  });
  const home = side(setup.home);
  const away = side(setup.away);
  const stoppage = {
    H1: rng.int(st.firstHalf.min, st.firstHalf.max),
    H2: rng.int(st.secondHalf.min, st.secondHalf.max),
    ET1: rng.int(st.extraTimeHalf.min, st.extraTimeHalf.max),
    ET2: rng.int(st.extraTimeHalf.min, st.extraTimeHalf.max),
  };
  const state: LiveMatchState = {
    matchId: setup.matchId,
    date: setup.date,
    kickoff: setup.kickoff,
    kind: setup.kind,
    competitionId: setup.competitionId,
    neutral: setup.neutral,
    knockout: setup.knockout,
    drawWinner: setup.drawWinner,
    detailed: setup.detailed,
    rng: rng.getState(),
    period: 'pre',
    minute: 0,
    added: 0,
    stoppage,
    minutesPlayed: 0,
    score: [0, 0],
    home,
    away,
    shootout: null,
    events: [],
    seq: 0,
    trace: [],
    result: null,
  };
  if (setup.curvaOut) state.curvaOut = setup.curvaOut;
  if (setup.guestsOut) state.guestsOut = setup.guestsOut;
  if (setup.detailed && setup.panel) state.panel = initPanel(cfg.matchday, setup.seed, setup.panel);
  return state;
}

export function isFinished(s: LiveMatchState): boolean {
  return s.period === 'FT';
}

export interface AdvanceOptions {
  /** Max minutes (or shoot-out kicks) to simulate. Default: 1. */
  minutes?: number;
  /** Stop right after an event of at least this weight (detailed matches only). */
  untilWeight?: EventWeight;
}

/** Advances the match; returns the events produced (detailed matches). */
export function advanceLiveMatch(
  cfg: EngineConfig,
  s: LiveMatchState,
  opts: AdvanceOptions = {},
): LiveEvent[] {
  const maxTicks = opts.minutes ?? 1;
  const firstNew = s.events.length;
  const rng = Rng.fromState(s.rng);
  let ticks = 0;
  for (let guard = 0; s.period !== 'FT' && ticks < maxTicks && guard < 10_000; guard++) {
    const before = s.events.length;
    if (step(cfg, s, rng)) ticks += 1;
    if (opts.untilWeight !== undefined) {
      let hit = false;
      for (let i = before; i < s.events.length; i++)
        if ((s.events[i] as LiveEvent).weight >= opts.untilWeight) hit = true;
      if (hit) break;
    }
  }
  s.rng = rng.getState();
  return s.events.slice(firstNew);
}

/** Simulates whatever is left of the match. */
export function runToEnd(cfg: EngineConfig, s: LiveMatchState): void {
  advanceLiveMatch(cfg, s, { minutes: Number.POSITIVE_INFINITY });
}

/** Creates and fully simulates a match (Simula and every non-followed match). */
export function simulateLiveMatch(cfg: EngineConfig, setup: LiveMatchSetup): LiveMatchState {
  const s = createLiveMatch(cfg, setup);
  runToEnd(cfg, s);
  return s;
}

/* ------------------------------------------------------------------ steps */

/** One step. Returns true if it consumed match time (a minute or a kick). */
function step(cfg: EngineConfig, s: LiveMatchState, rng: Rng): boolean {
  switch (s.period) {
    case 'pre':
      return startPeriod(s, 'H1', 0);
    case 'H1':
      return playOrEnd(cfg, s, rng, 'H1', HALF, s.stoppage.H1, () => (s.period = 'HT'));
    case 'HT':
      return startPeriod(s, 'H2', HALF);
    case 'H2':
      return playOrEnd(cfg, s, rng, 'H2', 2 * HALF, s.stoppage.H2, () => afterRegulation(s));
    case 'ETB':
      return startPeriod(s, 'ET1', 2 * HALF);
    case 'ET1':
      return playOrEnd(cfg, s, rng, 'ET1', 2 * HALF + ET_HALF, s.stoppage.ET1, () => (s.period = 'ETHT'));
    case 'ETHT':
      return startPeriod(s, 'ET2', 2 * HALF + ET_HALF);
    case 'ET2':
      return playOrEnd(cfg, s, rng, 'ET2', 2 * HALF + 2 * ET_HALF, s.stoppage.ET2, () => afterExtraTime(s));
    case 'PENS':
      kick(cfg, s, rng);
      return true;
    case 'FT':
      return false;
  }
}

function startPeriod(s: LiveMatchState, phase: PlayingPeriod, fromMinute: number): false {
  s.period = phase;
  s.minute = fromMinute;
  s.added = 0;
  emit(s, { kind: 'periodStart', side: null, phase, weight: 2 });
  return false;
}

function playOrEnd(
  cfg: EngineConfig,
  s: LiveMatchState,
  rng: Rng,
  phase: PlayingPeriod,
  endMinute: number,
  stoppage: number,
  onEnd: () => void,
): boolean {
  if (s.minute < endMinute) {
    s.minute += 1;
    playMinute(cfg, s, rng, phase);
    return true;
  }
  if (s.added < stoppage) {
    if (s.added === 0) emit(s, { kind: 'stoppage', side: null, minutes: stoppage, weight: 1 });
    s.added += 1;
    playMinute(cfg, s, rng, phase);
    return true;
  }
  emit(s, { kind: 'periodEnd', side: null, phase, weight: 2 });
  onEnd();
  return false;
}

function afterRegulation(s: LiveMatchState): void {
  if (!s.knockout || s.score[0] !== s.score[1] || s.drawWinner !== null) finish(s);
  else s.period = 'ETB';
}

function afterExtraTime(s: LiveMatchState): void {
  if (s.score[0] !== s.score[1]) {
    finish(s);
    return;
  }
  s.period = 'PENS';
  s.added = 0;
  s.shootout = newShootout();
  emit(s, { kind: 'periodStart', side: null, phase: 'PENS', weight: 2 });
}

function finish(s: LiveMatchState): void {
  const [h, a] = s.score;
  const result: MatchResult = {
    home: h,
    away: a,
    aet: s.minute > 2 * HALF,
    pens: s.shootout ? [s.shootout.score[0], s.shootout.score[1]] : null,
    winnerId: null,
  };
  if (s.knockout) {
    let homeWins: boolean;
    if (h !== a) homeWins = h > a;
    else if (result.pens) homeWins = result.pens[0] > result.pens[1];
    else homeWins = s.drawWinner === 'home';
    result.winnerId = homeWins ? s.home.clubId : s.away.clubId;
  }
  s.result = result;
  s.period = 'FT';
  emit(s, { kind: 'fullTime', side: null, winnerId: result.winnerId, weight: 3 });
}

/* ---------------------------------------------------------------- minute */

const other = (side: Side): Side => (side === 'home' ? 'away' : 'home');
const idx = (side: Side): 0 | 1 => (side === 'home' ? 0 : 1);

function pickFootballer(
  squad: readonly SquadEntry[],
  weights: Partial<Record<Position, number>>,
  u: number,
  exclude: string | null = null,
): string | null {
  const pool = exclude === null ? squad : squad.filter((f) => f.id !== exclude);
  return pickWith(pool, (f) => weights[f.position] ?? 0, u)?.id ?? null;
}

interface MinuteRates {
  shots: [number, number];
  conversion: [number, number];
  /** Home share of attacking threat (shots). */
  attackHome: number;
  possessionHome: number;
}

function minuteRates(cfg: EngineConfig, s: LiveMatchState, phase: PlayingPeriod): MinuteRates {
  const M = cfg.football.match;
  const L = cfg.football.liveMatch;
  const eff = (side: LiveSideState) => side.eff - missing(side) * L.redCardStrengthPenalty - tiredness(L.bench, side);
  const effH = eff(s.home);
  const effA = eff(s.away);
  const adv = s.neutral
    ? 0
    : homeAdvantage(M.homeAdvantage, { home: s.home.curva.level, away: s.away.curva.level });
  const xg = expectedGoals(M, effH, effA, adv);
  const t = Math.min(s.minute, 2 * HALF) / (2 * HALF);
  const timeMult = 1 + L.lateGoalSlope * (t - 0.5);
  const etMult = phase === 'ET1' || phase === 'ET2' ? (M.extraTimeFactor * 2 * HALF) / (2 * ET_HALF) : 1;
  const d = s.score[0] - s.score[1];
  const push = 1 + L.gameState.trailingBoost * t;
  const sit = 1 - L.gameState.leadingDamp * t;
  const gsH = d < 0 ? push : d > 0 ? sit : 1;
  const gsA = d > 0 ? push : d < 0 ? sit : 1;
  const base = M.baseGoals / (2 * HALF);
  const shotBase = L.shots.perTeamPerMatch / (2 * HALF);
  const rate = (xgTeam: number, gs: number) => (xgTeam / (2 * HALF)) * timeMult * etMult * gs;
  const [ownH, againstH] = stanceFactors(L.bench, s.home);
  const [ownA, againstA] = stanceFactors(L.bench, s.away);
  const flow = s.flow ?? 0;
  const tide = Math.exp(L.flow.goalRate * flow);
  const chained = (side: Side) => (s.chain?.side === side ? L.chain.boost[s.chain.kind] : L.chain.otherwise);
  const rH = rate(xg.home, gsH) * ownH * againstA * tide;
  const rA = (rate(xg.away, gsA) * ownA * againstH) / tide;
  // A chance left open means more shots, not better ones.
  const plainH = shotBase * Math.pow(rH / base, L.shots.elasticity);
  const plainA = shotBase * Math.pow(rA / base, L.shots.elasticity);
  const shH = plainH * chained('home');
  const shA = plainA * chained('away');
  const shift = d < 0 ? L.possession.trailingShift : d > 0 ? -L.possession.trailingShift : 0;
  return {
    shots: [shH, shA],
    conversion: [Math.min(L.shots.maxConversion, rH / plainH), Math.min(L.shots.maxConversion, rA / plainA)],
    attackHome: plainH / (plainH + plainA),
    possessionHome: clamp(
      0.5 + (L.possession.perStrengthDiff * (effH - effA)) / 100 + shift + L.flow.possession * flow,
      L.possession.min,
      L.possession.max,
    ),
  };
}

function playMinute(cfg: EngineConfig, s: LiveMatchState, rng: Rng, phase: PlayingPeriod): void {
  const u: number[] = new Array<number>(MINUTE_DRAWS);
  for (let i = 0; i < MINUTE_DRAWS; i++) u[i] = rng.float();
  const r = minuteRates(cfg, s, phase);

  // Shots: u0/u1 happen, u2/u3 outcome, u4/u5 shooter, u6/u7 key pass.
  const opened = s.chain;
  delete s.chain;
  const from = (side: Side): ChainKind | undefined => (opened?.side === side ? opened.kind : undefined);
  let stopped: Side | null = null;
  if (
    (u[0] as number) < r.shots[0] &&
    shot(cfg, s, 'home', r.conversion[0], u[2] as number, u[4] as number, u[6] as number, from('home'))
  )
    stopped = 'home';
  if (
    (u[1] as number) < r.shots[1] &&
    shot(cfg, s, 'away', r.conversion[1], u[3] as number, u[5] as number, u[7] as number, from('away'))
  )
    stopped = 'away';
  // One secondary event: u8 type, u9 side, u10 detail, u11 footballer.
  // Instead of it, a shot sent out by the keeper or a defender may leave a corner: u12.
  if (stopped && (u[12] as number) < cfg.football.liveMatch.chain.cornerAfterShot) corner(cfg, s, stopped, u[11] as number);
  else secondary(cfg, s, r, u[8] as number, u[9] as number, u[10] as number, u[11] as number);
  // Injuries: u13 whether and whose, u14 who. Coaches: u15 home, u16 away, u17 who comes off.
  const bench = cfg.football.liveMatch.bench;
  const say = (e: NewEvent) => emit(s, e);
  injuryMinute(bench, s, u[13] as number, u[14] as number, say);
  const end = phase === 'ET1' || phase === 'ET2' ? 2 * HALF + 2 * ET_HALF : 2 * HALF;
  coachMinute(bench, s, 'home', end, u[15] as number, u[17] as number, say);
  coachMinute(bench, s, 'away', end, u[16] as number, 1 - (u[17] as number), say);
  const ahead = s.score[0] - s.score[1];
  tire(bench, s.home, ahead);
  tire(bench, s.away, -ahead);
  flowMinute(cfg.football.liveMatch.flow, s, say);

  s.home.stats.possession += r.possessionHome;
  s.away.stats.possession += 1 - r.possessionHome;
  s.minutesPlayed += 1;

  const live = cfg.support.live;
  const d = s.score[0] - s.score[1];
  curvaMinute(live, s.home.curva, d, s.minute);
  // An empty sector neither warms up nor goes quiet.
  if (!s.guestsOut) curvaMinute(live, s.away.curva, -d, s.minute);
  for (const side of s.guestsOut ? (['home'] as const) : (['home', 'away'] as const)) {
    const delta = crowdShift(live, s[side].curva);
    if (delta !== 0)
      emit(s, {
        kind: 'crowd',
        side,
        level: s[side].curva.level,
        delta: Math.round(delta * 10) / 10,
        weight: 1,
      });
  }
  panelMinute(cfg.matchday, s, (e) => emit(s, e));
  if (s.detailed && s.minutesPlayed % cfg.football.liveMatch.traceEvery === 0)
    s.trace.push([s.minute + s.added, s.home.curva.level, s.away.curva.level]);
}

/** Returns true when the ball stays there: the keeper or a defender sent it out. */
function shot(
  cfg: EngineConfig,
  s: LiveMatchState,
  side: Side,
  conversion: number,
  uOut: number,
  uShooter: number,
  uPass: number,
  from: ChainKind | undefined,
): boolean {
  const L = cfg.football.liveMatch;
  const squadCfg = cfg.football.squad;
  const team = s[side];
  const squad = active(team);
  let passer: string | null = null;
  if (uPass < L.keyPassBeforeShot) {
    const v = uPass / L.keyPassBeforeShot;
    if (v < L.keyPasserShare) passer = pickFootballer(squad, L.assistWeights, v / L.keyPasserShare);
    emit(s, { kind: 'keyPass', side, footballerId: passer, weight: 1 });
  }
  const shooter =
    uShooter < squadCfg.keyScorerShare
      ? pickFootballer(squad, squadCfg.goalWeights, uShooter / squadCfg.keyScorerShare, passer)
      : null;
  team.stats.shots += 1;
  const capped = s.score[idx(side)] >= cfg.football.match.maxGoals;
  if (uOut < conversion && !capped) {
    const ownGoal = uShooter >= 1 - L.ownGoalShare;
    goal(cfg, s, side, ownGoal ? null : shooter, ownGoal ? null : passer, false, ownGoal, from);
    return false;
  }
  let outcome: ShotOutcome = 'saved';
  if (uOut >= conversion) {
    const v = (uOut - conversion) / (1 - conversion);
    const o = L.shotOutcome;
    outcome = pickWith(['saved', 'woodwork', 'blocked', 'off'] as const, (k) => o[k], v) ?? 'off';
  }
  if (outcome === 'saved') team.stats.onTarget += 1;
  if (outcome === 'woodwork') team.stats.woodwork += 1;
  const weight: EventWeight = outcome === 'saved' || outcome === 'woodwork' ? 2 : 1;
  emit(s, { kind: 'shot', side, footballerId: shooter, outcome, penalty: false, ...(from && { from }), weight });
  push(L.flow, s, side, outcome === 'saved' || outcome === 'woodwork' ? 'onTarget' : 'shot');
  return outcome === 'saved' || outcome === 'blocked';
}

function goal(
  cfg: EngineConfig,
  s: LiveMatchState,
  side: Side,
  scorer: string | null,
  assist: string | null,
  penalty: boolean,
  ownGoal: boolean,
  from?: ChainKind,
): void {
  const team = s[side];
  if (!ownGoal) team.stats.onTarget += 1;
  team.scorers.push(scorer);
  s.score[idx(side)] += 1;
  if (!(s.guestsOut && side === 'away')) curvaGoal(cfg.support.live, team.curva, true);
  if (!(s.guestsOut && side === 'home')) curvaGoal(cfg.support.live, s[other(side)].curva, false);
  const flow = cfg.football.liveMatch.flow;
  const against = flowOf(s, side) <= -flow.againstAt;
  emit(s, {
    kind: 'goal',
    side,
    scorerId: scorer,
    assistId: assist,
    penalty,
    ownGoal,
    ...(from && { from }),
    ...(against && { against }),
    weight: 3,
  });
  push(flow, s, side, 'goal');
}

/** `side` takes a corner: the next minute may bring a shot from it. */
function corner(cfg: EngineConfig, s: LiveMatchState, side: Side, uWho: number): void {
  const L = cfg.football.liveMatch;
  s[side].stats.corners += 1;
  emit(s, { kind: 'corner', side, footballerId: pickFootballer(active(s[side]), L.assistWeights, uWho), weight: 1 });
  push(L.flow, s, side, 'corner');
  s.chain = { side, kind: 'corner' };
}

function secondary(
  cfg: EngineConfig,
  s: LiveMatchState,
  r: MinuteRates,
  uType: number,
  uSide: number,
  uDetail: number,
  uWho: number,
): void {
  const L = cfg.football.liveMatch;
  const per = L.perMatch;
  const minutes = 2 * HALF;
  const attacking: Side = uSide < r.attackHome ? 'home' : 'away';
  const keyShare = cfg.football.squad.keyScorerShare;
  const goalW = cfg.football.squad.goalWeights;
  let p = uType * minutes; // compare against per-match counts: P(event) = count / 90
  if ((p -= per.penalties) < 0) {
    penalty(cfg, s, attacking, uDetail, uWho);
    return;
  }
  if ((p -= per.fouls) < 0) {
    const pHome = 0.5 + L.foulTilt * (0.5 - r.attackHome);
    foul(cfg, s, uSide < pHome ? 'home' : 'away', uDetail, uWho);
    return;
  }
  if ((p -= per.corners) < 0) {
    corner(cfg, s, attacking, uWho);
    return;
  }
  if ((p -= per.recoveries) < 0) {
    const who = pickFootballer(active(s[attacking]), L.recoveryWeights, uWho);
    emit(s, { kind: 'recovery', side: attacking, footballerId: who, weight: 1 });
    push(L.flow, s, attacking, 'recovery');
    s.chain = { side: attacking, kind: 'recovery' };
    return;
  }
  const who = (side: Side) =>
    uWho < keyShare ? pickFootballer(active(s[side]), goalW, uWho / keyShare) : null;
  if ((p -= per.offsides) < 0) {
    s[attacking].stats.offsides += 1;
    emit(s, { kind: 'offside', side: attacking, footballerId: who(attacking), weight: 0 });
    return;
  }
  if ((p -= per.attacks) < 0) {
    emit(s, { kind: 'attack', side: attacking, footballerId: who(attacking), weight: 1 });
    push(L.flow, s, attacking, 'attack');
    s.chain = { side: attacking, kind: 'attack' };
    return;
  }
  if (p - per.possessionNotes < 0) {
    emit(s, { kind: 'possession', side: uSide < r.possessionHome ? 'home' : 'away', weight: 0 });
  }
}

function penalty(cfg: EngineConfig, s: LiveMatchState, side: Side, uDetail: number, uMiss: number): void {
  const L = cfg.football.liveMatch;
  const team = s[side];
  s[other(side)].stats.fouls += 1;
  const fouled = pickFootballer(active(team), cfg.football.squad.goalWeights, uMiss);
  emit(s, { kind: 'penaltyAwarded', side, footballerId: fouled, weight: 3 });
  const taker =
    active(team)
      .filter((f) => f.position !== 'GK')
      .reduce<SquadEntry | null>((best, f) => (best === null || f.rating > best.rating ? f : best), null)
      ?.id ?? null;
  team.stats.shots += 1;
  if (uDetail < L.penaltyScore && s.score[idx(side)] < cfg.football.match.maxGoals) {
    goal(cfg, s, side, taker, null, true, false);
    return;
  }
  const o = L.penaltyMiss;
  const outcome: ShotOutcome = pickWith(['saved', 'woodwork', 'off'] as const, (k) => o[k], uMiss) ?? 'saved';
  if (outcome === 'saved') team.stats.onTarget += 1;
  if (outcome === 'woodwork') team.stats.woodwork += 1;
  emit(s, { kind: 'shot', side, footballerId: taker, outcome, penalty: true, weight: 3 });
  push(L.flow, s, other(side), 'miss');
}

function foul(cfg: EngineConfig, s: LiveMatchState, side: Side, uCard: number, uWho: number): void {
  const C = cfg.football.liveMatch.cards;
  const team = s[side];
  team.stats.fouls += 1;
  const weight = (f: SquadEntry) => (C.weights[f.position] ?? 0) * (team.booked.includes(f.id) ? C.bookedFoulFactor : 1);
  const who =
    uWho < C.keyFootballerShare ? (pickWith(active(team), weight, uWho / C.keyFootballerShare)?.id ?? null) : null;
  emit(s, { kind: 'foul', side, footballerId: who, weight: 0 });
  let color: CardColor | null = null;
  if (uCard < C.redPerFoul) color = 'red';
  else if (uCard < C.redPerFoul + C.yellowPerFoul)
    color = who !== null && team.booked.includes(who) ? 'secondYellow' : 'yellow';
  if (color === null) return;
  if (color !== 'red') team.stats.yellow += 1;
  if (color === 'yellow' && who !== null) team.booked.push(who);
  if (color !== 'yellow') {
    team.stats.red += 1;
    if (who !== null) team.sentOff.push(who);
  }
  emit(s, { kind: 'card', side, footballerId: who, color, weight: color === 'yellow' ? 1 : 3 });
  if (color !== 'yellow') push(cfg.football.liveMatch.flow, s, other(side), 'red');
}

/* -------------------------------------------------------------- shoot-out */

function kick(cfg: EngineConfig, s: LiveMatchState, rng: Rng): void {
  const so = s.shootout;
  if (!so) return;
  const side = so.next;
  const takers = active(s[side])
    .filter((f) => f.position !== 'GK')
    .sort((a, b) => b.rating - a.rating || (a.id < b.id ? -1 : 1));
  const n = so.taken[idx(side)] % SIDE_SIZE;
  const taker = n < takers.length ? (takers[n] as SquadEntry).id : null;
  const res = shootoutKick(cfg.football.match.penalties, so, rng.float());
  emit(s, {
    kind: 'shootoutKick',
    side,
    footballerId: taker,
    scored: res.scored,
    pens: [so.score[0], so.score[1]],
    weight: 2,
  });
  if (res.decided) {
    emit(s, { kind: 'periodEnd', side: null, phase: 'PENS', weight: 2 });
    finish(s);
  }
}

/* ----------------------------------------------------------------- events */

export function emit(s: LiveMatchState, e: NewEvent): void {
  if (!s.detailed) return;
  s.seq += 1;
  s.events.push({
    ...e,
    seq: s.seq,
    period: s.period,
    minute: s.minute,
    added: s.added,
    score: [s.score[0], s.score[1]],
  } as LiveEvent);
}

/** Result of a finished match. Throws if it is still running. */
export function liveResult(s: LiveMatchState): MatchResult {
  if (!s.result) throw new Error(`Match ${s.matchId} not finished`);
  return s.result;
}
