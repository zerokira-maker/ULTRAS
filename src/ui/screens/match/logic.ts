/**
 * Pure logic of the match screen: playback pacing and queue (the UI drives the
 * timer, the simulation stays deterministic and never depends on it) and the
 * tabellino derived from the lines already shown (no spoilers).
 */
import type { ChronicleLine, TabEntry } from '@/sim/football/chronicle';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { LivePeriod } from '@/sim/football/liveTypes';

export const SPEEDS = ['1', '2', '4', 'instant'] as const;
export type Speed = (typeof SPEEDS)[number];
/** Speeds offered while playing; "instant" is the "simulate the rest" button. */
export const PLAY_SPEEDS = ['1', '2', '4'] as const satisfies readonly Speed[];

type Pacing = MatchChronicleView['pacing'];

/** Pause (ms) after showing a line of `weight`; 0 for the instant speed. */
export function pauseFor(pacing: Pacing, weight: number, speed: Speed): number {
  if (speed === 'instant') return 0;
  const base = pacing.pauseMs[Math.min(3, Math.max(0, weight))] ?? 0;
  const divisor = pacing.speedDivisor[speed] ?? 1;
  return Math.max(pacing.minPauseMs, Math.round(base / divisor));
}

export interface PlaybackState {
  /** Lines already on screen, oldest first. */
  shown: ChronicleLine[];
  /** Fetched, not shown yet. */
  queue: ChronicleLine[];
  /** Highest seq fetched (the next query asks for seq > lastSeq). */
  lastSeq: number;
  /** The server side match is over (nothing left to fetch). */
  finished: boolean;
  paused: boolean;
  speed: Speed;
  /** The pause owed to the last line was already spent before fetching: the next line shows at once. */
  due: boolean;
}

export type PlaybackAction =
  | { type: 'load'; lines: ChronicleLine[]; lastSeq: number; finished: boolean }
  | { type: 'enqueue'; lines: ChronicleLine[]; lastSeq: number; finished: boolean; due?: boolean }
  | { type: 'next' }
  | { type: 'drain' }
  | { type: 'setSpeed'; speed: Speed }
  | { type: 'setPaused'; paused: boolean };

export function initialPlayback(paused = false): PlaybackState {
  return { shown: [], queue: [], lastSeq: 0, finished: false, paused, speed: '1', due: false };
}

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case 'load':
      // History of a match already in progress / a report: shown at once.
      return { ...state, shown: action.lines, queue: [], lastSeq: action.lastSeq, finished: action.finished };
    case 'enqueue': {
      // Lines of events already fetched (e.g. by a refresh after a curva action) are not queued twice.
      const fresh = action.lines.filter((l) => l.seq > state.lastSeq);
      return {
        ...state,
        queue: [...state.queue, ...fresh],
        lastSeq: Math.max(state.lastSeq, action.lastSeq),
        finished: action.finished,
        due: state.due || action.due === true,
      };
    }
    case 'next': {
      const [line, ...rest] = state.queue;
      return line ? { ...state, shown: [...state.shown, line], queue: rest, due: false } : state;
    }
    case 'drain':
      return { ...state, shown: [...state.shown, ...state.queue], queue: [], due: false };
    case 'setSpeed':
      return { ...state, speed: action.speed };
    case 'setPaused':
      return { ...state, paused: action.paused };
  }
}

/** Playback needs more events from the worker. */
export const needsFetch = (s: PlaybackState): boolean => !s.finished && s.queue.length === 0;
export const isDone = (s: PlaybackState): boolean => s.finished && s.queue.length === 0;

/** Delay before the match moves on: the pause owed to the last line shown. */
export function nextDelay(s: PlaybackState, pacing: Pacing): number {
  if (s.due) return 0;
  const last = s.shown[s.shown.length - 1];
  return pauseFor(pacing, last?.weight ?? 0, s.speed);
}

export interface Clock {
  period: LivePeriod;
  minute: number;
  added: number;
  score: [number, number];
}

/** Scoreboard and clock after the last line shown. */
export function clockOf(shown: readonly ChronicleLine[]): Clock {
  const last = shown[shown.length - 1];
  return last
    ? { period: last.period, minute: last.minute, added: last.added, score: last.score }
    : { period: 'pre', minute: 0, added: 0, score: [0, 0] };
}

export type GoalEntry = Extract<TabEntry, { type: 'goal' }> & { minute: number; added: number };
export type CardEntry = Extract<TabEntry, { type: 'card' }> & { minute: number; added: number };

/** Goals and cards of the lines shown, in match order. */
export function tabellinoOf(shown: readonly ChronicleLine[]): { goals: GoalEntry[]; cards: CardEntry[] } {
  const goals: GoalEntry[] = [];
  const cards: CardEntry[] = [];
  for (const l of shown) {
    if (!l.tab) continue;
    if (l.tab.type === 'goal') goals.push({ ...l.tab, minute: l.minute, added: l.added });
    else cards.push({ ...l.tab, minute: l.minute, added: l.added });
  }
  return { goals, cards };
}

export const minuteText = (minute: number, added: number): string => (added > 0 ? `${minute}+${added}` : `${minute}`);

/** Plays today: the planned match is dated today (Home and match screen buttons). */
export function playsToday(plan: { date: string } | undefined, today: string): boolean {
  return plan !== undefined && plan.date === today;
}
