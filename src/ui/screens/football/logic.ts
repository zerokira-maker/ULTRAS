/** Pure helpers of the football screens (testable without a DOM). */
import type { ClubListItem, FootballerView, StandingRowView } from '@/sim/football/views';

/** Lower-case without accents, for text search. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface ClubFilter {
  query: string;
  /** null = all tiers. */
  tier: number | null;
}

export function filterClubs(clubs: readonly ClubListItem[], filter: ClubFilter): ClubListItem[] {
  const q = normalizeText(filter.query);
  return clubs.filter((c) => {
    if (filter.tier !== null && c.tier !== filter.tier) return false;
    if (q === '') return true;
    return [c.name, c.shortName, c.city, c.region, c.nickname ?? ''].some((s) =>
      normalizeText(s).includes(q),
    );
  });
}

/** Clubs grouped by league, in the order of `clubs` (already sorted by tier). */
export function groupByLeague(
  clubs: readonly ClubListItem[],
): { leagueId: string; leagueName: string; clubs: ClubListItem[] }[] {
  const groups = new Map<string, { leagueId: string; leagueName: string; clubs: ClubListItem[] }>();
  for (const c of clubs) {
    const g = groups.get(c.leagueId) ?? { leagueId: c.leagueId, leagueName: c.leagueName, clubs: [] };
    g.clubs.push(c);
    groups.set(c.leagueId, g);
  }
  return [...groups.values()];
}

/** Distinct tiers with their short name, ascending. */
export function tiersOf(clubs: readonly ClubListItem[]): { tier: number; shortName: string }[] {
  const map = new Map<number, string>();
  for (const c of clubs) if (!map.has(c.tier)) map.set(c.tier, c.leagueShortName);
  return [...map].map(([tier, shortName]) => ({ tier, shortName })).sort((a, b) => a.tier - b.tier);
}

export type StandingSortKey =
  'pos' | 'club' | 'played' | 'won' | 'drawn' | 'lost' | 'gf' | 'ga' | 'gd' | 'points';
export interface SortState<K extends string> {
  key: K;
  dir: 'asc' | 'desc';
}

/** Click on a header: same key flips direction, new key starts at its natural direction. */
export function nextSort<K extends string>(
  current: SortState<K>,
  key: K,
  naturalDir: 'asc' | 'desc',
): SortState<K> {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: naturalDir };
}

/** Sorted copy; ties fall back to the official position. */
export function sortStandings(
  rows: readonly StandingRowView[],
  sort: SortState<StandingSortKey>,
): StandingRowView[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  const value = (r: StandingRowView): number | string => (sort.key === 'club' ? r.club.name : r[sort.key]);
  return rows.slice().sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number);
    return cmp !== 0 ? sign * cmp : a.pos - b.pos;
  });
}

/** Round navigation: clamps to [1, total]. */
export function stepRound(round: number, step: 1 | -1, total: number): number {
  return Math.min(total, Math.max(1, round + step));
}

export type Outcome = 'W' | 'D' | 'L';

/** Outcome of a played match from the point of view of `clubId` (knockout: decided by winnerId). */
export function outcomeFor(
  clubId: string,
  home: string,
  result: { home: number; away: number; winnerId: string | null },
): Outcome {
  if (result.winnerId) return result.winnerId === clubId ? 'W' : 'L';
  const mine = home === clubId ? result.home : result.away;
  const theirs = home === clubId ? result.away : result.home;
  return mine > theirs ? 'W' : mine === theirs ? 'D' : 'L';
}

export type FootballerSortKey = 'position' | 'name' | 'age' | 'rating' | 'apps' | 'goals';

const POSITION_ORDER: Record<string, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };

/** Sorted copy; ties fall back to rating (best first), then name. */
export function sortFootballers(
  rows: readonly FootballerView[],
  sort: SortState<FootballerSortKey>,
): FootballerView[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  const value = (f: FootballerView): number | string => {
    if (sort.key === 'position') return POSITION_ORDER[f.position] ?? 99;
    if (sort.key === 'name') return `${f.lastName} ${f.firstName}`;
    return f[sort.key];
  };
  return rows.slice().sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number);
    return cmp !== 0 ? sign * cmp : b.rating - a.rating || `${a.lastName}`.localeCompare(b.lastName);
  });
}
