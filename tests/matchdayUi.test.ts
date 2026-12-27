import { describe, expect, it } from 'vitest';
import { initialPlayback, playbackReducer } from '@/ui/screens/match/logic';
import { moveId, sortCandidates, toggleId } from '@/ui/screens/matchplan/logic';
import { SCREENS, uiStore } from '@/ui/uiStore';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { CandidateRef } from '@/sim/support/views';

const line = (seq: number): ChronicleLine => ({
  id: `${seq}.0`,
  seq,
  sub: 0,
  key: 'k',
  family: 'k',
  variant: 0,
  params: {},
  weight: 1,
  kind: 'event',
  eventKind: 'attack',
  period: 'H1',
  minute: seq,
  added: 0,
  score: [0, 0],
});

describe('match plan screen logic', () => {
  it('toggleId adds, removes and respects the cap', () => {
    expect(toggleId(['a'], 'b', 3)).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a', 3)).toEqual(['b']);
    expect(toggleId(['a', 'b'], 'c', 2)).toBeNull();
  });

  it('moveId swaps neighbours and ignores out of range moves', () => {
    expect(moveId(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('sortCandidates ranks by the attribute of the slot, then by name', () => {
    const mk = (id: string, name: string, flagWaving: number, rhythm: number): CandidateRef => ({
      id,
      name,
      flagWaving,
      rhythm,
      physique: 10,
      discipline: 10,
      level: 0,
    });
    const list = [mk('1', 'Bruno', 8, 15), mk('2', 'Anna', 8, 9), mk('3', 'Carlo', 14, 3)];
    expect(sortCandidates(list, 'flagWavers').map((c) => c.id)).toEqual(['3', '2', '1']);
    expect(sortCandidates(list, 'drummers').map((c) => c.id)).toEqual(['1', '2', '3']);
  });

  it('the plan screen is registered and opens on a match', () => {
    expect(SCREENS).toContain('matchplan');
    expect(SCREENS.at(-1)).toBe('saves');
    uiStore.getState().openMatchPlan('m-1');
    expect(uiStore.getState().screen).toBe('matchplan');
    expect(uiStore.getState().planMatchId).toBe('m-1');
    uiStore.getState().setScreen('home');
    expect(uiStore.getState().planMatchId).toBeNull();
  });
});

describe('playback after a curva action', () => {
  it('lines fetched twice (refresh + regular fetch) are queued once', () => {
    let s = initialPlayback();
    s = playbackReducer(s, { type: 'enqueue', lines: [line(1), line(2)], lastSeq: 2, finished: false });
    s = playbackReducer(s, { type: 'enqueue', lines: [line(2), line(3)], lastSeq: 3, finished: false });
    expect(s.queue.map((l) => l.seq)).toEqual([1, 2, 3]);
    expect(s.lastSeq).toBe(3);
  });
});
