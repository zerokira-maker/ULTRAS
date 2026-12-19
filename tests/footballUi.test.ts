import { describe, expect, it } from 'vitest';
import { accentFor, contrastRatio } from '@/ui/accent';
import {
  filterClubs,
  groupByLeague,
  nextSort,
  normalizeText,
  outcomeFor,
  sortFootballers,
  sortStandings,
  stepRound,
  tiersOf,
} from '@/ui/screens/football/logic';
import { SCREENS, uiStore } from '@/ui/uiStore';
import { listClubs } from '@/sim/football/queries';
import type { FootballerView, StandingRowView } from '@/sim/football/views';
import { realData } from './helpers';

const clubs = listClubs(null, realData());

describe('accent colour', () => {
  it('keeps readable colours and lightens dark ones', () => {
    for (const hex of ['#000000', '#0a1f5c', '#8b0000', '#ffcc00', '#ffffff', '#00a651']) {
      const a = accentFor(hex);
      expect(a, hex).not.toBeNull();
      expect(contrastRatio(a?.accent ?? '', '#1a1d24'), hex).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(a?.accent ?? '', a?.accentText ?? ''), hex).toBeGreaterThanOrEqual(4.5);
    }
    expect(accentFor('#ffcc00')?.accent).toBe('#ffcc00');
  });
  it('falls back (null) on invalid input', () => {
    expect(accentFor('red')).toBeNull();
    expect(accentFor(null)).toBeNull();
    expect(accentFor('#12')).toBeNull();
  });
  it('every club primary colour yields a readable accent', () => {
    for (const c of clubs) {
      const a = accentFor(c.colors[0]);
      expect(a, c.id).not.toBeNull();
      expect(contrastRatio(a?.accent ?? '', '#1a1d24'), c.id).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('club choice', () => {
  it('lists 100 clubs in three tiers, grouped by league', () => {
    expect(clubs).toHaveLength(100);
    expect(tiersOf(clubs).map((t) => t.tier)).toEqual([1, 2, 3]);
    const groups = groupByLeague(clubs);
    expect(groups.map((g) => g.clubs.length)).toEqual([20, 20, 60]);
  });
  it('filters by tier and by accent-insensitive text', () => {
    expect(filterClubs(clubs, { query: '', tier: 2 })).toHaveLength(20);
    expect(normalizeText('  Perugìa ')).toBe('perugia');
    const sample = clubs[0];
    expect(sample).toBeDefined();
    const byName = filterClubs(clubs, { query: sample?.name.toUpperCase() ?? '', tier: null });
    expect(byName.map((c) => c.id)).toContain(sample?.id);
    const byCity = filterClubs(clubs, { query: sample?.city ?? '', tier: null });
    expect(byCity.map((c) => c.id)).toContain(sample?.id);
    expect(filterClubs(clubs, { query: 'zzzzqq', tier: null })).toEqual([]);
  });
});

function row(pos: number, name: string, points: number, gd: number): StandingRowView {
  return {
    clubId: name,
    pos,
    played: 10,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd,
    points,
    form: [],
    club: { id: name, name, shortName: name, colors: ['#000000', '#ffffff'] },
    zone: null,
    followed: false,
  };
}

describe('table sorting and navigation', () => {
  const rows = [row(1, 'B', 30, 5), row(2, 'A', 30, 3), row(3, 'C', 20, 9)];
  it('sorts standings with the position as tie-break', () => {
    expect(sortStandings(rows, { key: 'pos', dir: 'asc' }).map((r) => r.clubId)).toEqual(['B', 'A', 'C']);
    expect(sortStandings(rows, { key: 'club', dir: 'asc' }).map((r) => r.clubId)).toEqual(['A', 'B', 'C']);
    expect(sortStandings(rows, { key: 'points', dir: 'desc' }).map((r) => r.clubId)).toEqual(['B', 'A', 'C']);
    expect(sortStandings(rows, { key: 'gd', dir: 'desc' }).map((r) => r.clubId)).toEqual(['C', 'B', 'A']);
    expect(rows.map((r) => r.clubId)).toEqual(['B', 'A', 'C']);
  });
  it('header click flips direction on the same column', () => {
    const s = nextSort({ key: 'pos', dir: 'asc' }, 'points', 'desc');
    expect(s).toEqual({ key: 'points', dir: 'desc' });
    expect(nextSort(s, 'points', 'desc')).toEqual({ key: 'points', dir: 'asc' });
  });
  it('sorts footballers by position order, then rating', () => {
    const f = (id: string, position: FootballerView['position'], rating: number): FootballerView => ({
      id,
      firstName: id,
      lastName: id,
      nationality: 'IT',
      age: 25,
      position,
      rating,
      apps: 0,
      goals: 0,
    });
    const list = [f('a', 'FW', 60), f('b', 'GK', 50), f('c', 'FW', 70), f('d', 'DF', 55)];
    expect(sortFootballers(list, { key: 'position', dir: 'asc' }).map((x) => x.id)).toEqual([
      'b',
      'd',
      'c',
      'a',
    ]);
    expect(sortFootballers(list, { key: 'rating', dir: 'desc' }).map((x) => x.id)).toEqual([
      'c',
      'a',
      'd',
      'b',
    ]);
  });
  it('round stepping clamps to the table', () => {
    expect(stepRound(1, -1, 38)).toBe(1);
    expect(stepRound(38, 1, 38)).toBe(38);
    expect(stepRound(5, 1, 38)).toBe(6);
  });
  it('outcome from the point of view of a club', () => {
    expect(outcomeFor('a', 'a', { home: 2, away: 1, winnerId: null })).toBe('W');
    expect(outcomeFor('a', 'b', { home: 2, away: 1, winnerId: null })).toBe('L');
    expect(outcomeFor('a', 'b', { home: 1, away: 1, winnerId: null })).toBe('D');
    expect(outcomeFor('a', 'a', { home: 1, away: 1, winnerId: 'b' })).toBe('L');
  });
});

describe('ui store navigation', () => {
  it('opens a club and remembers where to return', () => {
    uiStore.getState().setScreen('standings');
    uiStore.getState().openClub('club-x');
    expect(uiStore.getState()).toMatchObject({ screen: 'club', clubId: 'club-x', returnScreen: 'standings' });
    uiStore.getState().openClub('club-y');
    expect(uiStore.getState().returnScreen).toBe('standings');
    uiStore.getState().setScreen('club');
    expect(uiStore.getState().clubId).toBeNull();
    uiStore.getState().setScreen('home');
  });
  it('keeps saves last so wrap-around from home reaches it', () => {
    expect(SCREENS.at(-1)).toBe('saves');
    expect(new Set(SCREENS).size).toBe(SCREENS.length);
  });
});
