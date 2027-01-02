import { beforeEach, describe, expect, it } from 'vitest';
import type { FanbasePairView, RivalryChangeView, TieActionView, TieView } from '@/sim/rivals/views';
import type { RivalryType } from '@/sim/rivals/types';
import {
  FANBASES_DEFAULT,
  lastEpisode,
  openChange,
  sharedBlock,
  showsTie,
  signedDelta,
  tieCommand,
  tieConfirmKey,
  tieFactorKey,
  tieLabel,
  tiePendingKey,
  typesIn,
  visiblePairs,
  withSelected,
  withScope,
  withType,
  selectedPair,
} from '@/ui/screens/fanbases/logic';
import { formatList } from '@/ui/format';
import { SCREENS, uiStore } from '@/ui/uiStore';

const club = (id: string) => ({ id, name: id }) as FanbasePairView['a']['club'];
const pair = (a: string, b: string, type: RivalryType, own = false): FanbasePairView => ({
  key: `${a}|${b}`,
  a: { club: club(a), numbers: 100, ideology: null, honour: 'plain' },
  b: { club: club(b), numbers: 100, ideology: null, honour: 'plain' },
  own,
  value: 0,
  type,
  history: [],
  tie: null,
});

const pairs = [
  pair('me', 'x', 'twinned', true),
  pair('p', 'q', 'friendly'),
  pair('me', 'y', 'hatred', true),
  pair('q', 'r', 'hatred'),
];
const keys = (list: FanbasePairView[]) => list.map((p) => p.key);

describe('fanbases screen logic', () => {
  it('starts on our own relations, unfiltered, with the first pair selected', () => {
    const rows = visiblePairs(pairs, FANBASES_DEFAULT);
    expect(keys(rows)).toEqual(['me|x', 'me|y']);
    expect(selectedPair(rows, FANBASES_DEFAULT.key)?.key).toBe('me|x');
    expect(selectedPair([], 'me|x')).toBeNull();
  });

  it('shows every pair of Italy, ours included, and filters by type', () => {
    const all = withScope(pairs, FANBASES_DEFAULT, 'all');
    expect(keys(visiblePairs(pairs, all))).toEqual(keys(pairs));
    expect(keys(visiblePairs(pairs, withType(pairs, all, 'hatred')))).toEqual(['me|y', 'q|r']);
  });

  it('offers only the types of the current scope, from the best to the worst', () => {
    expect(typesIn(pairs, 'own')).toEqual(['twinned', 'hatred']);
    expect(typesIn(pairs, 'all')).toEqual(['twinned', 'friendly', 'hatred']);
    expect(typesIn([], 'all')).toEqual([]);
  });

  it('never leaves the selection on a hidden row', () => {
    const all = withSelected(withScope(pairs, FANBASES_DEFAULT, 'all'), 'q|r');
    expect(withType(pairs, all, 'hatred').key).toBe('q|r');
    expect(withType(pairs, all, 'friendly').key).toBeNull();
    expect(withScope(pairs, all, 'own').key).toBeNull();
    expect(withScope(pairs, withSelected(all, 'me|y'), 'own').key).toBe('me|y');
  });

  it('drops a filter the new scope does not have', () => {
    const friendly = withType(pairs, withScope(pairs, FANBASES_DEFAULT, 'all'), 'friendly');
    expect(withScope(pairs, friendly, 'own')).toMatchObject({ scope: 'own', type: 'all' });
    const hatred = withType(pairs, friendly, 'hatred');
    expect(withScope(pairs, hatred, 'own')).toMatchObject({ scope: 'own', type: 'hatred' });
  });

  it('opens the pair of a change, widening scope and filter only when needed', () => {
    const change = (key: string, own: boolean) => ({ key, own }) as RivalryChangeView;
    expect(openChange(pairs, FANBASES_DEFAULT, change('me|y', true))).toEqual({
      scope: 'own',
      type: 'all',
      key: 'me|y',
    });
    expect(openChange(pairs, FANBASES_DEFAULT, change('q|r', false))).toEqual({
      scope: 'all',
      type: 'all',
      key: 'q|r',
    });
    const twinned = withType(pairs, FANBASES_DEFAULT, 'twinned');
    expect(openChange(pairs, twinned, change('me|y', true))).toMatchObject({ type: 'all', key: 'me|y' });
    const hatred = withType(pairs, FANBASES_DEFAULT, 'hatred');
    expect(openChange(pairs, hatred, change('q|r', false))).toMatchObject({ scope: 'all', type: 'hatred' });
  });

  it('reads the latest episode and signs its effect', () => {
    const newest = { date: '2027-03-01', kind: 'insult' as const, delta: -8, change: null };
    const older = { date: '2026-10-01', kind: 'favour' as const, delta: 5, change: null };
    const p = pairs[0] as FanbasePairView;
    expect(lastEpisode({ ...p, history: [newest, older] })).toBe(newest);
    expect(lastEpisode(p)).toBeNull();
    expect([5, -8, 0, 4.6, -0.2].map(signedDelta)).toEqual(['+5', '-8', '0', '+5', '0']);
  });
});

describe('diplomacy of a pair', () => {
  const action = { action: 'break' } as TieActionView;
  const pending: TieView['pending'] = { action: 'twin', stage: 'answer', dueOn: '2027-01-10' };

  it('shows only when there is something to do or to wait for', () => {
    expect(showsTie(null)).toBe(false);
    expect(showsTie({ actions: [], pending: null })).toBe(false);
    expect(showsTie({ actions: [action], pending: null })).toBe(true);
    expect(showsTie({ actions: [], pending })).toBe(true);
  });

  it('names a break after what is being broken', () => {
    expect(tieLabel('twin', 'neutral')).toBe('twin');
    expect(tieLabel('twin', 'friendly')).toBe('twin');
    expect(tieLabel('break', 'twinned')).toBe('breakTwinned');
    expect(tieLabel('break', 'friendly')).toBe('breakFriendly');
  });

  it('builds the text keys', () => {
    expect(tieConfirmKey('twin', false)).toBe('fanbasesUi.tie.confirm.twin.vote');
    expect(tieConfirmKey('breakTwinned', true)).toBe('fanbasesUi.tie.confirm.breakTwinned.alone');
    expect(tiePendingKey('vote')).toBe('fanbasesUi.tie.pendingVote');
    expect(tiePendingKey('answer')).toBe('fanbasesUi.tie.pendingAnswer');
    expect(tieFactorKey({ key: 'bond', good: true })).toBe('fanbasesUi.tie.factor.bond.good');
    expect(tieFactorKey({ key: 'conflict', good: false })).toBe('fanbasesUi.tie.factor.conflict.bad');
  });

  it('says once a reason that blocks every action', () => {
    const on = (blockedKey: string | null) => ({ action: 'twin', blockedKey }) as TieActionView;
    expect(sharedBlock([on('error.rivals.role'), on('error.rivals.role')])).toBe('error.rivals.role');
    expect(sharedBlock([on('error.rivals.tooMany'), on('error.rivals.role')])).toBeNull();
    expect(sharedBlock([on('error.rivals.tooMany'), on(null)])).toBeNull();
    expect(sharedBlock([on(null), on(null)])).toBeNull();
    // With one action only the reason stays next to its button.
    expect(sharedBlock([on('error.rivals.role')])).toBeNull();
    expect(sharedBlock([])).toBeNull();
  });

  it('sends the command for the other club', () => {
    expect(tieCommand('twin', 'x')).toEqual({ type: 'proposeTwinning', clubId: 'x' });
    expect(tieCommand('break', 'x')).toEqual({ type: 'breakTie', clubId: 'x' });
  });

  it('joins the names of the clubs in the language of the game', () => {
    expect(formatList([], 'it')).toBe('');
    expect(formatList(['A'], 'it')).toBe('A');
    expect(formatList(['A', 'B', 'C'], 'it')).toBe('A, B e C');
    expect(formatList(['A', 'B'], 'en')).toBe('A and B');
  });
});

describe('fanbases screen navigation', () => {
  beforeEach(() => uiStore.getState().setScreen('home'));

  it('comes right after the curva in the menu', () => {
    expect(SCREENS.indexOf('fanbases')).toBe(SCREENS.indexOf('curva') + 1);
  });

  it('keeps what was open while a club page is visited, and forgets it otherwise', () => {
    const view = { scope: 'all' as const, type: 'hatred' as const, key: 'q|r' };
    uiStore.getState().setScreen('fanbases');
    uiStore.setState({ fanbases: view });
    uiStore.getState().openClub('q');
    uiStore.getState().openClub('r');
    uiStore.getState().setScreen(uiStore.getState().returnScreen);
    expect(uiStore.getState()).toMatchObject({ screen: 'fanbases', clubId: null, fanbases: view });
    uiStore.getState().setScreen('home');
    uiStore.getState().setScreen('fanbases');
    expect(uiStore.getState().fanbases).toEqual(FANBASES_DEFAULT);
  });
});
