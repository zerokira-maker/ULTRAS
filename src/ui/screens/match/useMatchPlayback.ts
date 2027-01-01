/**
 * Plays a live match on the screen: one clock for pitch, text and scoreboard. Each frame runs the ticks the
 * chosen speed asks for (logic.ts), and the text of a line appears when the pitch gets there. More minutes are
 * asked to the simulation only when the last line is about to end, so that it stays on the minute on screen,
 * where the curva actions land. The sounds are chosen on the same clock (render/audio/score.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PRESENTATION } from '@/data/presentation';
import { Score } from '@/render/audio/score';
import { speaker } from '@/render/audio/speaker';
import { TICK, type Cue } from '@/render/director';
import { CALIBRATION } from '@/render/quality';
import { Show } from '@/render/show';
import type { ShotMode } from '@/render/shotScene';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { MatchStageView } from '@/sim/football/stageView';
import type { MatchView } from '../../prefs';
import { getSimClient } from '../../sim/simClient';
import {
  breakOf,
  initialPlayback,
  isDone,
  needsFetch,
  play,
  playbackReducer,
  rateOf,
  StillPlayer,
  TextPlayer,
  type LinePlayer,
  type PlaybackAction,
  type PlaybackState,
  type Restart,
  type Speed,
} from './logic';

const NO_LIVE_MATCH = 'error.football.live.noLiveMatch';
/** Longest step of one frame (s): after a hiccup the match goes on, it does not jump. In a hidden tab timers are slow. */
const MAX_FRAME = 0.05;
const MAX_HIDDEN = 1.2;
const HIDDEN_EVERY = 250;
/** The next minutes are asked for this long before they are needed (s): about what the answer takes. */
const LEAD = 0.1;

export function errorKeyOf(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  return /^error\.[\w.]+$/.test(message) ? message : 'error.generic';
}

/** What the pitch listens to: a frame to draw, and what happens in the scene. */
export interface PitchListener {
  /** @param blend how far between the last two steps (0-1); @param gap ms since the frame before; @param idle nothing moves yet */
  frame(blend: number, gap: number, idle: boolean): void;
  cue(cue: Cue): void;
}

export interface MatchPlayback {
  state: PlaybackState;
  apply: (action: PlaybackAction) => void;
  centre: MatchChronicleView['centre'];
  errorKey: string | null;
  /** The pitch, or null when there is none to show (yet), or the match is over. */
  show: Show | null;
  still: boolean;
  running: boolean;
  /** The break on the screen and what comes after it: the match waits for the user, once its line is over. */
  restart: Restart | null;
  listener: MutableRefObject<PitchListener | null>;
  /** A shot is being shown from behind: clock, chronicle and commands of the curva wait. */
  shooting: boolean;
  skipShot: () => void;
  /** Fetches the lines of a curva action: no minute is simulated, also while paused. */
  fetchActionLines: () => void;
}

export function useMatchPlayback(
  initial: MatchChronicleView,
  /** Null while it is being asked for, `false` when it cannot be had. */
  stage: MatchStageView | null | false,
  held: boolean,
  options: { view: MatchView; still: boolean; effects: number; speed: Speed; shots: ShotMode },
): MatchPlayback {
  const { matchId, live } = initial.centre;
  const { pacing, followedSide } = initial;
  const { view, still, effects, shots } = options;
  const [state, setState] = useState<PlaybackState>(() => ({
    ...initialPlayback(false, options.speed),
    shown: initial.lines,
    lastSeq: initial.lastSeq,
    finished: !live,
  }));
  const [centre, setCentre] = useState(initial.centre);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [shooting, setShooting] = useState(false);
  const now = useRef(state);
  const latest = useRef(initial.centre);
  const fetching = useRef(false);
  const mounted = useRef(true);
  const listener = useRef<PitchListener | null>(null);
  const warm = useRef(CALIBRATION + 2);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The clock needs the queue as it is now, not as it was at the last render.
  const apply = useCallback((action: PlaybackAction) => {
    now.current = playbackReducer(now.current, action);
    setState(now.current);
  }, []);

  const [player, show, score] = useMemo<readonly [LinePlayer | null, Show | null, Score | null]>(() => {
    if (!live || stage === null) return [null, null, null];
    if (stage === false) return [new TextPlayer(pacing), null, null];
    const show = new Show(stage, followedSide, PRESENTATION, pacing, { still, effects });
    // From what has been told so far: the system can ask for less motion while the match is on.
    show.resume(now.current.shown);
    const score = new Score(PRESENTATION.audio, PRESENTATION.stands, stage, followedSide);
    score.follow(show.stands);
    return [still || view === 'text' ? new StillPlayer(show) : show, show, score];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, view, stage, still, effects]);

  // A new pitch starts without a shot on.
  useEffect(() => setShooting(false), [show]);
  const skipShot = useCallback(() => {
    if (!show?.frozen) return;
    show.skipShot();
    setShooting(false);
    listener.current?.frame(1, Infinity, false);
  }, [show]);

  const fetchMore = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const client = getSimClient();
      const res = await client.dispatch(
        now.current.speed === 'instant' ? { type: 'finishLiveMatch' } : { type: 'advanceLiveMatch', untilWeight: 1 },
      );
      // The match may have been finished elsewhere (Continue): read what is there.
      if (!res.result.ok && res.result.errorKey !== NO_LIVE_MATCH) throw new Error(res.result.errorKey);
      const more = await client.getMatchChronicle(matchId, now.current.lastSeq);
      if (!mounted.current || !more) return;
      latest.current = more.centre;
      apply({ type: 'enqueue', lines: more.lines, lastSeq: more.lastSeq, finished: !more.centre.live });
    } catch (err) {
      if (mounted.current) setErrorKey(errorKeyOf(err));
    } finally {
      fetching.current = false;
    }
  }, [matchId, apply]);

  const restart = breakOf(state);
  const resting = restart !== null && state.resting;
  const running = player !== null && !state.paused && !held && !errorKey && !isDone(state) && !resting;
  useEffect(() => {
    if (!player || !running) return;
    player.onCue = (cue, spot) => {
      score?.take(cue, spot, show?.frozen);
      if (cue.kind === 'reveal') apply({ type: 'next' });
      else listener.current?.cue(cue);
    };
    const rate = (line: Parameters<typeof rateOf>[1]) => rateOf(pacing, line, now.current.speed);
    const next = () => {
      if (breakOf(now.current)) return null;
      const [line, after] = now.current.queue;
      return line ? ([line, after ?? null] as const) : null;
    };
    const ticked = () => {
      if (show) score?.tick(show.stage.danger, show.stage.attacking);
    };
    let last = performance.now();
    let budget = 0;
    let frame = 0;
    let timer = 0;
    /** Steps were made without a screen: the next gap says nothing about it. */
    let away = false;
    const step = (at: number) => {
      const gap = Math.max(0, at - last);
      last = at;
      const fast = now.current.speed === 'instant' || now.current.speed === '4' || document.hidden;
      if (show && player === show) {
        show.shots = fast ? 'never' : shots;
        if (show.frozen && fast) skipShot();
        if (show.frozen) {
          show.playShot(Math.min(MAX_FRAME, gap / 1000), () => {
            const { danger, attacking } = show.stage;
            score?.tick(show.frozen && show.shot.time <= show.shot.outcomeTime ? 3 : danger, attacking);
          });
          if (score) {
            speaker.play(score);
            score.sounds.length = 0;
          }
          if (!show.frozen) setShooting(false);
          listener.current?.frame(1, gap, false);
          return schedule();
        }
      }
      const s = now.current;
      if (s.speed === 'instant') {
        // All together when the rest is here: if the speed changes before that, the pitch has missed nothing.
        if (!s.finished) void fetchMore();
        else if (s.queue.length > 0) apply({ type: 'drain' });
        return schedule();
      }
      // The first frames only tell how fast the screen is.
      if (warm.current > 0 && listener.current && !document.hidden) {
        warm.current--;
        listener.current.frame(0, gap, true);
        return schedule();
      }
      budget = play(player, budget + Math.min(document.hidden ? MAX_HIDDEN : MAX_FRAME, gap / 1000), rate, next, ticked);
      if (show?.frozen) setShooting(true);
      if (score) {
        speaker.play(score);
        score.sounds.length = 0;
      }
      const waits = breakOf(now.current) !== null;
      const ahead = player.over || !player.line ? 0 : ((player.duration - player.t) * TICK) / rate(player.line);
      if (!waits && needsFetch(now.current) && ahead <= LEAD) void fetchMore();
      // Nothing to play: the time spent waiting is not made up for.
      if (player.over) budget = 0;
      // Nobody is looking: nothing to draw, and slow timers are not lost frames.
      if (document.hidden) {
        away = true;
        return schedule();
      }
      const since = away ? Infinity : gap;
      away = false;
      if (player instanceof StillPlayer) {
        if (player.fresh) listener.current?.frame(1, since, false);
        player.fresh = false;
      } else listener.current?.frame(player.over || !player.line ? 1 : Math.min(1, (budget * rate(player.line)) / TICK), since, false);
      if (waits && player.over) return apply({ type: 'rest' });
      schedule();
    };
    const schedule = () => {
      if (document.hidden) timer = window.setTimeout(() => step(performance.now()), HIDDEN_EVERY);
      else frame = requestAnimationFrame(step);
    };
    const cancel = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
    // A hidden tab gets no frames: the match goes on with a timer.
    const onVisibility = () => {
      cancel();
      schedule();
    };
    document.addEventListener('visibilitychange', onVisibility);
    schedule();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancel();
    };
  }, [player, show, score, running, pacing, apply, fetchMore, shots, skipShot]);

  // Barometers and statistics move with the lines on screen, not before them.
  useEffect(() => {
    if (state.queue.length === 0) setCentre(latest.current);
  }, [state.queue.length, state.lastSeq]);
  useEffect(() => {
    show?.stands.setLevels(centre.home.barometer, centre.away.barometer);
    score?.stands.setLevels(centre.home.barometer, centre.away.barometer);
  }, [show, score, centre]);

  const fetchActionLines = useCallback(() => {
    void getSimClient()
      .getMatchChronicle(matchId, now.current.lastSeq)
      .then((more) => {
        if (!mounted.current || !more) return;
        const { home, away } = (latest.current = more.centre);
        apply({ type: 'enqueue', lines: more.lines, lastSeq: more.lastSeq, finished: !more.centre.live });
        // The energy spent is seen at once; statistics and barometers wait for the lines still to come.
        setCentre((c) =>
          now.current.queue.length === 0
            ? more.centre
            : { ...c, home: { ...c.home, energy: home.energy }, away: { ...c.away, energy: away.energy } },
        );
      })
      .catch(() => undefined);
  }, [matchId, apply]);

  return { state, apply, centre, errorKey, show, still, running, restart, listener, shooting, skipShot, fetchActionLines };
}
