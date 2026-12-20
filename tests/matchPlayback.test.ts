import { describe, expect, it } from 'vitest';
import { initialPlayback, needsFetch, playbackReducer } from '@/ui/screens/match/logic';

describe('match playback reducer', () => {
  it('speed change and pause keep the state that decides whether to fetch', () => {
    let s = initialPlayback(false);
    expect(needsFetch(s)).toBe(true);
    s = playbackReducer(s, { type: 'setSpeed', speed: 'instant' });
    s = playbackReducer(s, { type: 'setPaused', paused: true });
    s = playbackReducer(s, { type: 'setPaused', paused: false });
    // Still needs the events of the (possibly in-flight) fetch: it must be able to resume.
    expect(needsFetch(s)).toBe(true);
    expect(s.speed).toBe('instant');
    s = playbackReducer(s, { type: 'enqueue', lines: [], lastSeq: 3, finished: true });
    expect(needsFetch(s)).toBe(false);
    expect(s.lastSeq).toBe(3);
  });
});
