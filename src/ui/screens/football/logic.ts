/** Pure helpers of the football screens (testable without a DOM). */
import { nextSort, type SortState } from '../../components/sorting';
import type { ClubListItem, FootballerView, MatchView, StandingRowView, StandingZone } from '@/sim/football/views';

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
export { nextSort };
export type { SortState };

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

export type Zone = Exclude<StandingZone, null>;

/** First and last place of each zone of a table, from the top. */
export function zoneRanges(rows: readonly StandingRowView[]): { zone: Zone; from: number; to: number }[] {
  const ranges = new Map<Zone, { zone: Zone; from: number; to: number }>();
  for (const { zone, pos } of rows) {
    if (!zone) continue;
    const r = ranges.get(zone);
    ranges.set(zone, { zone, from: Math.min(r?.from ?? pos, pos), to: Math.max(r?.to ?? pos, pos) });
  }
  return [...ranges.values()].sort((a, b) => a.from - b.from);
}

/** How far our club is from each zone it is not in: points it lacks to go up, or has over who goes down. */
export function zoneGaps(rows: readonly StandingRowView[]): { zone: Zone | 'safety'; points: number }[] {
  const ours = rows.find((r) => r.followed);
  if (!ours) return [];
  const gaps: { zone: Zone | 'safety'; points: number }[] = [];
  for (const { zone, from, to } of zoneRanges(rows)) {
    const edge = (pos: number) => rows.find((r) => r.pos === pos)?.points ?? ours.points;
    if (zone === 'relegation') {
      if (ours.pos >= from) gaps.push({ zone: 'safety', points: edge(from - 1) - ours.points });
      else gaps.push({ zone, points: ours.points - edge(from) });
    } else if (ours.pos > to) gaps.push({ zone, points: edge(to) - ours.points });
  }
  return gaps;
}

/** Matches by day, in the order given. */
export function groupByDate(matches: readonly MatchView[]): { date: string; matches: MatchView[] }[] {
  const days = new Map<string, MatchView[]>();
  for (const m of matches) days.set(m.date, [...(days.get(m.date) ?? []), m]);
  return [...days].map(([date, list]) => ({ date, matches: list }));
}

/** The first match still to play. */
export function nextMatchId(matches: readonly MatchView[]): string | null {
  return matches.filter((m) => !m.result).reduce<MatchView | null>((first, m) => (!first || m.date < first.date ? m : first), null)?.id ?? null;
}
