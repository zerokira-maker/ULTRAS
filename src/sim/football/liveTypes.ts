/**
 * Event-based match engine state (M4a). Plain JSON (structuredClone / JSON safe),
 * stored in world.liveMatch while the followed club's match is being played
 * ("Gioca") and summarised into world.matchReports when it ends.
 *
 * Every match of every competition runs through the same engine (liveEngine.ts);
 * only the followed club's matches keep events (`detailed`), the others keep
 * counters and produce a MatchResult.
 *
 * Chronicle (Sonnet, sez. 26.1): one template family per event kind, sub-keyed
 * by the discriminating field, e.g.
 *   chronicle.goal.{normal|penalty|ownGoal}, chronicle.shot.{off|blocked|saved|woodwork}[.penalty],
 *   chronicle.card.{yellow|secondYellow|red}, chronicle.period.{start|end}.{H1|H2|ET1|ET2|PENS},
 *   chronicle.crowd.{up|down}, chronicle.shootoutKick.{scored|missed}, chronicle.fullTime.{win|draw|...}
 * `weight` drives the pacing (0 filler ... 3 key moment); null footballerId = an
 * unnamed footballer of the squad ("un difensore", "il loro numero 9").
 */
import type { RngState } from '@/core/rng';
import type { GameDate } from '@/core/date';
import type { Position } from '@/data/schemas/footballBalance';
import type { ClosureChoice } from '@/sim/club/types';
import type { CurvaLive } from '@/sim/support/barometer';
import type { Deed } from '@/data/schemas/powersBalance';
import type { PanelAction, PanelIncident, PanelState } from '@/sim/support/types';
import type { ShootoutTally } from './matchEngine';
import type { CompetitionKind } from './state';
import type { MatchResult } from './types';

type ID = string;

export type Side = 'home' | 'away';

/** H1/H2 = halves, ET1/ET2 = extra time halves, PENS = shoot-out; HT/ETB/ET-HT = breaks. */
export const LIVE_PERIODS = ['pre', 'H1', 'HT', 'H2', 'ETB', 'ET1', 'ETHT', 'ET2', 'PENS', 'FT'] as const;
export type LivePeriod = (typeof LIVE_PERIODS)[number];
export type PlayingPeriod = 'H1' | 'H2' | 'ET1' | 'ET2' | 'PENS';

/** 0 filler, 1 minor, 2 notable, 3 key moment. */
export type EventWeight = 0 | 1 | 2 | 3;

export type ShotOutcome = 'off' | 'blocked' | 'saved' | 'woodwork';
export type CardColor = 'yellow' | 'secondYellow' | 'red';
/** What a chance grew from: the minute before the same side won a corner or the ball. */
export type ChainKind = 'corner' | 'recovery' | 'attack';
/** Why the coach changes a man. */
export type SubReason = 'attack' | 'cover' | 'fresh' | 'booked' | 'injury';

interface EventBase {
  /** 1-based, unique within the match (UI: fetch events after a seq). */
  seq: number;
  period: LivePeriod;
  /** Regulation minute (1-120); added time in `added` (45+2 = minute 45, added 2). */
  minute: number;
  added: number;
  weight: EventWeight;
  /** Score after the event [home, away]. */
  score: [number, number];
}

export type LiveEvent = EventBase &
  (
    | { kind: 'periodStart'; side: null; phase: PlayingPeriod }
    | { kind: 'periodEnd'; side: null; phase: PlayingPeriod }
    | { kind: 'stoppage'; side: null; minutes: number }
    | { kind: 'possession'; side: Side }
    | { kind: 'attack'; side: Side; footballerId: ID | null }
    | { kind: 'keyPass'; side: Side; footballerId: ID | null }
    | { kind: 'shot'; side: Side; footballerId: ID | null; outcome: ShotOutcome; penalty: boolean; from?: ChainKind }
    | {
        kind: 'goal';
        side: Side;
        scorerId: ID | null;
        assistId: ID | null;
        penalty: boolean;
        ownGoal: boolean;
        from?: ChainKind;
        /** The other side had the match in hand. */
        against?: true;
      }
    /** The ball is won back: a chance may follow. */
    | { kind: 'recovery'; side: Side; footballerId: ID | null }
    /** Substitution: `footballerId` goes off, `inId` comes on (null = one of the unnamed, who plays as `role`). */
    | { kind: 'sub'; side: Side; footballerId: ID | null; inId: ID | null; role: Position; why: SubReason }
    /** `short` = no changes left: his side goes on with a man less. */
    | { kind: 'injury'; side: Side; footballerId: ID | null; short: boolean }
    /** Inertia (flow.ts): `side` takes the match in hand, or lets it go. */
    | { kind: 'spell'; side: Side; phase: 'start' | 'end'; siege: boolean }
    /** `footballerId` = who takes it (absent in reports saved before it was recorded). */
    | { kind: 'corner'; side: Side; footballerId?: ID | null }
    | { kind: 'offside'; side: Side; footballerId: ID | null }
    /** `side` = the side that committed the foul. */
    | { kind: 'foul'; side: Side; footballerId: ID | null }
    | { kind: 'card'; side: Side; footballerId: ID | null; color: CardColor }
    /** `side` = the side awarded the penalty, `footballerId` = who was fouled. */
    | { kind: 'penaltyAwarded'; side: Side; footballerId?: ID | null }
    /** Barometer moved by `delta` (signed) since the last crowd event; `level` = new barometer. */
    | { kind: 'crowd'; side: Side; level: number; delta: number }
    /**
     * M4b curva panel (followed side only): an action of the protagonist's curva. outcome 'failed' =
     * stopped or fizzled (choreography that failed, pyro stopped by the stewards, banner removed).
     * chantId only for 'chant' (the chronicle names it). 'refused' = he proposed it, and they said no. Also
     * what he does himself (Deed): always 'ok'.
     */
    | { kind: 'curvaAction'; side: Side; action: PanelAction | Deed; chantId: string | null; outcome: 'ok' | 'failed' | 'refused' }
    /** M4b: something happens in the stand (tension with the away sector, objects, stewards, malaise, rival chant). */
    | { kind: 'curvaIncident'; side: Side; incident: PanelIncident }
    | { kind: 'shootoutKick'; side: Side; footballerId: ID | null; scored: boolean; pens: [number, number] }
    | { kind: 'fullTime'; side: null; winnerId: ID | null }
  );

export type LiveEventKind = LiveEvent['kind'];

/** Tabellino counters (always kept, also for non-detailed matches). */
export interface TeamStats {
  shots: number;
  onTarget: number;
  woodwork: number;
  corners: number;
  fouls: number;
  offsides: number;
  yellow: number;
  red: number;
  /** Sum of the per-minute possession shares; % = possession / minutesPlayed. */
  possession: number;
}

export interface SquadEntry {
  id: ID;
  position: Position;
  rating: number;
}

export interface LiveSideState {
  clubId: ID;
  /** Effective strength of the day (strength + coach + form), drawn at kickoff. */
  eff: number;
  /** Key footballers (others are anonymous). */
  squad: SquadEntry[];
  booked: ID[];
  sentOff: ID[];
  /** bench.ts; absent in matches saved before: nobody on the bench, nobody changed, full legs, no stance. */
  bench?: ID[];
  off?: ID[];
  subs?: number;
  short?: number;
  legs?: number;
  stance?: number;
  stats: TeamStats;
  /** Credited goals in order (null = unnamed footballer or own goal). */
  scorers: (ID | null)[];
  curva: CurvaLive;
}

/** Kicks taken and scored per side [home, away], side of the next kick. */
export type ShootoutState = ShootoutTally;

export interface LiveMatchState {
  matchId: ID;
  date: GameDate;
  kickoff: string;
  kind: CompetitionKind;
  competitionId: ID;
  neutral: boolean;
  knockout: boolean;
  /** Draw after 90' goes to this side without extra time (playoff higherSeed rule). */
  drawWinner: Side | null;
  /** Keep events and the barometer trace (followed club only). */
  detailed: boolean;
  /** Dedicated match stream (seed + matchId), never the main RNG. */
  rng: RngState;
  period: LivePeriod;
  /** Last simulated regulation minute and added minute of the current period. */
  minute: number;
  added: number;
  /** Added minutes of each period, drawn at kickoff. */
  stoppage: { H1: number; H2: number; ET1: number; ET2: number };
  minutesPlayed: number;
  score: [number, number];
  /** Inertia, -1 away ... +1 home, and who has the match in hand (flow.ts). Absent: level. */
  flow?: number;
  spell?: Side;
  /** What the last minute left open for a side. */
  chain?: { side: Side; kind: ChainKind };
  home: LiveSideState;
  away: LiveSideState;
  shootout: ShootoutState | null;
  /** Detailed only. */
  events: LiveEvent[];
  seq: number;
  /** Detailed matches of the followed club: the curva panel (M4b). Absent in matches saved before it. */
  panel?: PanelState;
  /** M7: our sector is closed, and where the curva is. Absent: open. */
  curvaOut?: ClosureChoice;
  /** M8: the away fans are kept out (sim/politics/measures.ts). Absent: they are there. */
  guestsOut?: true;
  /** Detailed only: [minute, home barometer, away barometer] every traceEvery minutes. */
  trace: [number, number, number][];
  /** Set at FT. */
  result: MatchResult | null;
}

/** Followed-club match kept after the end (world.matchReports, newest last). */
export interface MatchReport {
  matchId: ID;
  date: GameDate;
  kickoff: string;
  kind: CompetitionKind;
  competitionId: ID;
  homeId: ID;
  awayId: ID;
  result: MatchResult;
  /** True if the protagonist followed it live ("Gioca"). */
  played: boolean;
  events: LiveEvent[];
  stats: { home: TeamStats; away: TeamStats };
  minutesPlayed: number;
  /** M7: played with our sector closed. Absent: open. */
  curvaOut?: ClosureChoice;
  /** M8: played without the away fans. Absent: with them. */
  guestsOut?: true;
  /** Pre-match IT and final barometer of each curva. */
  support: { home: number; away: number };
  barometer: { home: number; away: number };
  trace: [number, number, number][];
  /** Key footballers of both squads (names for the chronicle). */
  footballerIds: ID[];
  /** The result news of this match has been published (publishMatchNews; no duplicates, catches up late reports). */
  newsPublished: boolean;
}
