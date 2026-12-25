import { describe, expect, it } from 'vitest';
import type { CommonOptionView, CurvaTableView, CurvaTrendView, MediationView } from '@/sim/curva/views';
import {
  approvedFor,
  commonLabel,
  confirmMode,
  episodeText,
  mediationAccess,
  mediationOf,
  nextFocus,
  optionActions,
  optionsBlock,
  trendDelta,
} from '@/ui/screens/curva/logic';

const option = (kind: CommonOptionView['kind'], blockedKey: string | null = null): CommonOptionView => ({
  kind,
  blockedKey,
  mood: 'medium',
  against: [],
  out: [],
});
const mediation = (a: string, b: string, blockedKey: string | null = null): MediationView => ({
  a,
  b,
  blockedKey,
  chance: 'medium',
});
const decision = (stage: 'vote' | 'approved' | 'rejected'): NonNullable<CurvaTableView['decision']> => ({
  kind: 'support',
  stage,
  group: 'G',
  joined: ['G', 'H'],
  dueOn: '2027-01-10',
});
const table = (over: Partial<CurvaTableView> = {}): CurvaTableView => ({
  voice: 'spokesperson',
  match: { id: 'm1', date: '2027-01-12', home: true, opponent: { id: 'c', name: 'C' } as never },
  options: [option('support'), option('choreography', 'error.curva.needChoreography')],
  decision: null,
  ...over,
});

describe('trend of the groups', () => {
  const trend = (respect: number, size: number, months: number): CurvaTrendView => ({
    groupId: 'g',
    phase: null,
    respect,
    size,
    months,
  });

  it('signs and rounds the changes', () => {
    expect(trendDelta(trend(5.6, -3, 3))).toEqual({ respect: '+6', size: '-3', months: 3 });
    expect(trendDelta(trend(-0.3, 0, 1))).toEqual({ respect: '0', size: '0', months: 1 });
  });

  it('has nothing to say before two month ends', () => {
    expect(trendDelta(trend(0, 0, 0))).toBeNull();
    expect(trendDelta(undefined)).toBeNull();
  });
});

describe('common decisions', () => {
  it('lets only the capo ultras decide alone', () => {
    expect(confirmMode('capo')).toBe('alone');
    expect(commonLabel('capo')).toBe('decide');
    for (const voice of ['spokesperson', 'hegemon'] as const) {
      expect(confirmMode(voice)).toBe('vote');
      expect(commonLabel(voice)).toBe('propose');
    }
  });

  it('offers the buttons only to who has a voice, while nothing is decided', () => {
    expect(optionActions(table())).toBe(true);
    expect(optionActions(table({ voice: null }))).toBe(false);
    expect(optionActions(table({ decision: decision('rejected') }))).toBe(false);
  });

  it('says once a reason common to every option', () => {
    const paused = [option('support', 'error.curva.pause'), option('trip', 'error.curva.pause')];
    expect(optionsBlock(table({ options: paused }))).toBe('error.curva.pause');
    expect(optionsBlock(table())).toBeNull();
    // Without a voice the reason is said already, by noVoice.
    expect(optionsBlock(table({ voice: null, options: paused }))).toBeNull();
  });

  it('tells the decision that holds for a match, only once approved and only for that match', () => {
    const approved = decision('approved');
    expect(approvedFor(table({ decision: approved }), 'm1')).toBe(approved);
    expect(approvedFor(table({ decision: approved }), 'm2')).toBeNull();
    expect(approvedFor(table({ decision: approved, match: null }), 'm1')).toBeNull();
    expect(approvedFor(table({ decision: decision('vote') }), 'm1')).toBeNull();
    expect(approvedFor(table({ decision: decision('rejected') }), 'm1')).toBeNull();
    expect(approvedFor(table(), 'm1')).toBeNull();
  });
});

describe('mediation', () => {
  const role = 'error.curva.role';

  it('finds the pair whatever the order', () => {
    const list = [mediation('x', 'y'), mediation('p', 'q')];
    expect(mediationOf(list, 'y', 'x')).toBe(list[0]);
    expect(mediationOf(list, 'p', 'q')).toBe(list[1]);
    expect(mediationOf(list, 'x', 'q')).toBeNull();
  });

  it('leaves the buttons out for who has no role, and says why once', () => {
    const list = [mediation('x', 'y', role), mediation('p', 'q', role)];
    expect(mediationAccess('hegemon', list)).toEqual({ buttons: false, reason: role });
    expect(mediationAccess('hegemon', list.slice(0, 1))).toEqual({ buttons: false, reason: role });
    // Already said by the common decisions.
    expect(mediationAccess(null, list)).toEqual({ buttons: false, reason: null });
    expect(mediationAccess('hegemon', [])).toEqual({ buttons: false, reason: null });
  });

  it('keeps the blocked buttons of who has the role, with a common reason said once', () => {
    const pause = 'error.curva.mediationPause';
    const paused = [mediation('x', 'y', pause), mediation('p', 'q', pause)];
    expect(mediationAccess('capo', paused)).toEqual({ buttons: true, reason: pause });
    const mixed = [mediation('x', 'y', 'error.curva.mediationRest'), mediation('p', 'q')];
    expect(mediationAccess('spokesperson', mixed)).toEqual({ buttons: true, reason: null });
    expect(mediationAccess('capo', paused.slice(0, 1))).toEqual({ buttons: true, reason: null });
  });
});

describe('story and focus', () => {
  it('names the groups and the decision of an episode', () => {
    expect(episodeText({ date: '2027-01-01', kind: 'merged', group: 'A', other: 'B' })).toEqual({
      key: 'curva.episode.merged',
      params: { group: 'A', other: 'B' },
      common: null,
    });
    expect(episodeText({ date: '2027-01-01', kind: 'common', group: 'A', common: 'trip' })).toEqual({
      key: 'curva.episode.common',
      params: { group: 'A', other: '' },
      common: 'curva.common.trip.name',
    });
  });

  it('moves the focus to the first control still there', () => {
    const there = new Set(['b', 'c']);
    expect(nextFocus(['a', 'b', 'c'], (k) => there.has(k))).toBe('b');
    expect(nextFocus(['a'], (k) => there.has(k))).toBeNull();
  });
});
