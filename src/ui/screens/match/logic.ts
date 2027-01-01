/**
 * Pure logic of the match screen: queue of the lines, how much of the match runs in a frame (the
 * simulation stays deterministic and never depends on it) and the tabellino derived from the lines
 * already shown (no spoilers).
 */
import type { ChronicleLine, TabEntry } from '@/sim/football/chronicle';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { LivePeriod, Side } from '@/sim/football/liveTypes';
import { lineTicks, TICK, type Cue } from '@/render/director';
import type { Show } from '@/render/show';
import { MATCH_SPEEDS } from '../../prefs';

/** "chances" = fast, but at 1x from the pass before a shot; "instant" is the "simulate the rest" button. */
export const SPEEDS = ['1', '2', '4', 'chances', 'instant'] as const;
export type Speed = (typeof SPEEDS)[number];
/** Speeds offered while playing. */
export const PLAY_SPEEDS = MATCH_SPEEDS satisfies readonly Speed[];

type Pacing = MatchChronicleView['pacing'];

const CHANCES: readonly (ChronicleLine['eventKind'] | null)[] = ['keyPass', 'shot', 'goal', 'penaltyAwarded', 'shootoutKick'];

/** How many times faster than 1x a line runs. A line never gets shorter than `minPauseMs`. */
export function rateOf(pacing: Pacing, line: Pick<ChronicleLine, 'eventKind' | 'weight'>, speed: Speed): number {
  const chance = CHANCES.includes(line.eventKind) || line.weight === 3;
  const wanted = speed === 'instant' || (speed === 'chances' && chance) ? 1 : (pacing.speedDivisor[speed] ?? 1);
  return Math.min(wanted, (pacing.pauseMs[line.weight] ?? pacing.minPauseMs) / pacing.minPauseMs);
}

/** Milliseconds a line takes on the screen; 0 for the instant speed. */
export const lineMs = (pacing: Pacing, line: Pick<ChronicleLine, 'eventKind' | 'weight'>, speed: Speed): number =>
  speed === 'instant' ? 0 : (lineTicks(pacing, line.weight) * TICK * 1000) / rateOf(pacing, line, speed);

/** What plays a line: the pitch (render/show.ts), or the text alone. */
export interface LinePlayer {
  readonly line: ChronicleLine | null;
  readonly t: number;
  readonly duration: number;
  /** The line has run its length: the next one can start. */
  readonly over: boolean;
  /** Something else is being shown: the match stands still. */
  readonly frozen?: boolean;
  /** @param spot the shot is a penalty */
  onCue: ((cue: Cue, spot: boolean) => void) | null;
  begin(line: ChronicleLine, next: ChronicleLine | null): void;
  tick(): void;
}

/** The chronicle when there is no pitch to be had: each line appears at once and lasts as long as it would there. */
export class TextPlayer implements LinePlayer {
  line: ChronicleLine | null = null;
  t = 0;
  duration = 0;
  onCue: LinePlayer['onCue'] = null;
  constructor(private readonly pacing: Pacing) {}
  get over(): boolean {
    return this.line === null || this.t >= this.duration;
  }
  begin(line: ChronicleLine): void {
    this.line = line;
    this.t = 0;
    this.duration = lineTicks(this.pacing, line.weight);
  }
  tick(): void {
    if (this.line && this.t === 0) this.onCue?.({ kind: 'reveal', line: this.line }, false);
    this.t++;
  }
}

/**
 * One still picture per line, of the moment its text tells; the text comes with it. For who wants less motion, and for
 * who follows the chronicle alone: nothing is drawn, but the scene is there and its sounds come with the line.
 */
export class StillPlayer implements LinePlayer {
  line: ChronicleLine | null = null;
  t = 0;
  duration = 0;
  /** A new picture to draw. */
  fresh = true;
  constructor(readonly show: Show) {}
  get onCue(): LinePlayer['onCue'] {
    return this.show.onCue;
  }
  set onCue(listener: LinePlayer['onCue']) {
    this.show.onCue = listener;
  }
  get over(): boolean {
    return this.line === null || this.t >= this.duration;
  }
  begin(line: ChronicleLine, next: ChronicleLine | null): void {
    this.line = line;
    this.t = 0;
    this.show.begin(line, next);
    this.duration = this.show.duration;
    this.show.toReveal();
    this.fresh = true;
  }
  tick(): void {
    this.t++;
    // The rest of the scene goes on unseen: the next line starts from where it ends.
    if (this.over) while (!this.show.over) this.show.tick();
  }
}

/**
 * Plays `seconds` of the match, one fixed step at a time, going on to the next line when one is over.
 * Returns the seconds left: less than a step, or all that could not be played because there are no more lines.
 * It stops, with nothing left, where a shot is about to be shown.
 * @param ticked told after every step
 */
export function play(
  player: LinePlayer,
  seconds: number,
  rate: (line: ChronicleLine) => number,
  next: () => readonly [ChronicleLine, ChronicleLine | null] | null,
  ticked?: () => void,
): number {
  let left = seconds;
  for (;;) {
    if (player.frozen) return 0;
    if (player.over) {
      const lines = next();
      if (!lines) return left;
      player.begin(...lines);
    }
    const step = TICK / rate(player.line as ChronicleLine);
    if (left < step) return left;
    left -= step;
    player.tick();
    ticked?.();
  }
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
  /** The line of the break on the screen has run its length: the match stands still until the user goes on. */
  resting: boolean;
  /** Line of the last break the user has gone past. */
  passed: string | null;
}

export type PlaybackAction =
  | { type: 'enqueue'; lines: ChronicleLine[]; lastSeq: number; finished: boolean }
  | { type: 'next' }
  | { type: 'drain' }
  | { type: 'setSpeed'; speed: Speed }
  | { type: 'setPaused'; paused: boolean }
  | { type: 'rest' }
  | { type: 'goOn' };

export function initialPlayback(paused = false, speed: Speed = '1'): PlaybackState {
  return { shown: [], queue: [], lastSeq: 0, finished: false, paused, speed, resting: false, passed: null };
}

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case 'enqueue': {
      // Lines of events already fetched (e.g. by a refresh after a curva action) are not queued twice.
      const fresh = action.lines.filter((l) => l.seq > state.lastSeq);
      return {
        ...state,
        queue: [...state.queue, ...fresh],
        lastSeq: Math.max(state.lastSeq, action.lastSeq),
        finished: action.finished,
      };
    }
    case 'next': {
      const [line, ...rest] = state.queue;
      return line ? { ...state, shown: [...state.shown, line], queue: rest } : state;
    }
    case 'drain':
      return { ...state, shown: [...state.shown, ...state.queue], queue: [] };
    case 'setSpeed':
      return { ...state, speed: action.speed };
    case 'setPaused':
      return { ...state, paused: action.paused };
    case 'rest':
      return breakOf(state) && !state.resting ? { ...state, resting: true } : state;
    case 'goOn':
      return { ...state, paused: false, resting: false, passed: state.shown.at(-1)?.id ?? null };
  }
}

/** What starts when the user says so: the second half, extra time, the shoot-out. */
export type Restart = 'H2' | 'ET1' | 'PENS';

/**
 * The break the match is at, by what it waits for, or null. It is read from the lines on the screen, so whoever
 * leaves the match and comes back finds it where it was. The rest of the match, simulated all together, never waits.
 */
export function breakOf(s: Pick<PlaybackState, 'shown' | 'queue' | 'finished' | 'speed' | 'passed'>): Restart | null {
  const last = s.shown.at(-1);
  if (!last || s.speed === 'instant' || last.id === s.passed) return null;
  if (last.eventKind === 'periodStart') return last.period === 'PENS' ? 'PENS' : null;
  if (last.eventKind !== 'periodEnd') return null;
  if (last.period === 'H1') return 'H2';
  // The ninety minutes are over: extra time, unless the match is.
  return last.period === 'H2' && !s.finished && s.queue.length === 0 ? 'ET1' : null;
}

/** Playback needs more events from the worker. */
export const needsFetch = (s: PlaybackState): boolean => !s.finished && s.queue.length === 0;
export const isDone = (s: PlaybackState): boolean => s.finished && s.queue.length === 0;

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

export type ChangeEntry = Extract<TabEntry, { type: 'sub' | 'injury' }> & { minute: number; added: number };

/** Goals, cards and changes of the lines shown, in match order. A man hurt and replaced is one line: the change. */
export function tabellinoOf(shown: readonly ChronicleLine[]): { goals: GoalEntry[]; cards: CardEntry[]; changes: ChangeEntry[] } {
  const goals: GoalEntry[] = [];
  const cards: CardEntry[] = [];
  const changes: ChangeEntry[] = [];
  for (const l of shown) {
    if (!l.tab) continue;
    if (l.tab.type === 'goal') goals.push({ ...l.tab, minute: l.minute, added: l.added });
    else if (l.tab.type === 'card') cards.push({ ...l.tab, minute: l.minute, added: l.added });
    else if (l.tab.type === 'sub' || l.family.startsWith('injury.short')) changes.push({ ...l.tab, minute: l.minute, added: l.added });
  }
  return { goals, cards, changes };
}

export const minuteText = (minute: number, added: number): string => (added > 0 ? `${minute}+${added}` : `${minute}`);

/** Plays today: the planned match is dated today (Home and match screen buttons). */
export function playsToday(plan: { date: string } | undefined, today: string): boolean {
  return plan !== undefined && plan.date === today;
}

/** Every word that can appear over the pitch (i18n: liveMatch.sign). */
export const SIGNS = [
  ...['goal', 'save', 'block', 'miss', 'foul', 'offside', 'penalty', 'corner'],
  ...['post', 'bar', 'angle', 'yellow', 'secondYellow', 'red', 'sub', 'injury'],
];

/** The word for what has just happened on the pitch, and whose it is. */
export function signOf(cue: Cue): { name: string; side: Side } | null {
  switch (cue.kind) {
    case 'goal':
    case 'save':
    case 'block':
    case 'miss':
    case 'foul':
    case 'offside':
    case 'penalty':
    case 'corner':
      return { name: cue.kind, side: cue.side };
    case 'woodwork':
      return { name: cue.part, side: cue.side };
    case 'card':
      return { name: cue.color, side: cue.side };
    case 'reveal': {
      const tab = cue.line.tab?.type;
      return tab === 'sub' || tab === 'injury' ? { name: tab, side: cue.line.side as Side } : null;
    }
    default:
      return null;
  }
}
