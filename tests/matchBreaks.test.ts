import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { buildChronicle } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import {
  advanceLiveMatch,
  createLiveMatch,
  isFinished,
  simulateLiveMatch,
  type LiveMatchSetup,
} from '@/sim/football/liveEngine';
import { allMatches } from '@/sim/football/state';
import {
  breakOf,
  initialPlayback,
  isDone,
  needsFetch,
  playbackReducer,
  type PlaybackAction,
  type PlaybackState,
  type Restart,
  type Speed,
} from '@/ui/screens/match/logic';
import { realData } from './helpers';

const data = realData();
const cfg = engineConfig(data);
const world = createWorld(7, data);
const league = [...allMatches(world)].filter((l) => l.kind === 'league');
const setupOf = (index: number, knockout: boolean): LiveMatchSetup => {
  const setup = liveSetupFor(world, data, league[index]!, true);
  return knockout ? { ...setup, knockout, drawWinner: null } : setup;
};

/** Follows a match line by line as the match screen does; `wait` is told every break before going on. */
function follow(
  setup: LiveMatchSetup,
  speed: Speed,
  wait: (at: Restart, s: PlaybackState, period: string) => void = () => undefined,
) {
  const live = createLiveMatch(cfg, setup);
  let s = initialPlayback(false, speed);
  const apply = (action: PlaybackAction) => (s = playbackReducer(s, action));
  const breaks: Restart[] = [];
  while (!isDone(s)) {
    const at = breakOf(s);
    if (at) {
      breaks.push(at);
      apply({ type: 'rest' });
      expect(s.resting).toBe(true);
      wait(at, s, live.period);
      apply({ type: 'goOn' });
      expect(breakOf(s)).toBeNull();
    }
    if (needsFetch(s)) {
      advanceLiveMatch(cfg, live, {
        minutes: Number.POSITIVE_INFINITY,
        ...(speed === 'instant' ? {} : { untilWeight: 1 as const }),
      });
      const lines = buildChronicle(live.events, {
        matchId: live.matchId,
        followedSide: 'home',
        followedClubId: live.home.clubId,
        club: 'A',
        opponent: 'B',
        weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
        footballers: {},
        text: data.text,
        cfg: data.balance.chronicle,
      });
      const after = s.lastSeq;
      apply({
        type: 'enqueue',
        lines: lines.filter((l) => l.seq > after),
        lastSeq: live.events.at(-1)?.seq ?? 0,
        finished: isFinished(live),
      });
    }
    apply({ type: 'next' });
  }
  return { live, breaks };
}

describe('breaks of a match being played', () => {
  it('a league match waits once, at half-time, at any speed, and ends as if it had been simulated', () => {
    for (let i = 0; i < 12; i++) {
      const setup = setupOf(i, false);
      const { live, breaks } = follow(setup, (['1', '4', 'chances'] as const)[i % 3]!, (_, s, period) => {
        // The simulation has not gone past the break: nothing of the second half is known yet.
        expect(period).toBe('HT');
        expect(s.queue).toEqual([]);
        expect(s.shown.at(-1)).toMatchObject({ eventKind: 'periodEnd', period: 'H1' });
      });
      expect(breaks).toEqual(['H2']);
      expect(live).toEqual(simulateLiveMatch(cfg, setup));
    }
  });

  it('a knock-out match waits also before extra time and before the shoot-out, not in the middle of extra time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const setup = setupOf(i, true);
      const { live, breaks } = follow(setup, '1');
      const { aet, pens } = live.result!;
      expect(breaks).toEqual(['H2', ...(aet ? ['ET1'] : []), ...(pens ? ['PENS'] : [])]);
      expect(live).toEqual(simulateLiveMatch(cfg, setup));
      seen.add(breaks.join());
    }
    expect(seen.size).toBe(3);
  });

  it('who leaves the match at a break finds it there', () => {
    for (let i = 0; i < 40; i++) {
      follow(setupOf(i, true), '1', (at, s) => {
        expect(breakOf({ ...initialPlayback(false, '1'), shown: s.shown })).toBe(at);
      });
    }
  });

  it('the rest of the match simulated all together never waits, not even from a break', () => {
    expect(follow(setupOf(0, true), 'instant').breaks).toEqual([]);
    follow(setupOf(0, false), '1', (_, s) => {
      expect(breakOf(playbackReducer(s, { type: 'setSpeed', speed: 'instant' }))).toBeNull();
    });
  });
});
