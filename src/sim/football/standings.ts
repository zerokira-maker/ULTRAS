/**
 * Standings computed from results (fixtures are the single source of truth).
 *
 * Order: points, then balance `tiebreakers` in order (head-to-head points and
 * goal difference among the tied clubs, overall goal difference, goals for),
 * then a seeded lot (math.lot) that consumes no RNG, so reading a table never
 * changes the World. Simplification: the head-to-head mini-table is computed
 * once per group of clubs level on points (no recursive re-application).
 */
import type { FootballBalance, Tiebreaker } from '@/data/schemas/footballBalance';
import { lot } from './math';
import type { FinalRow, LeagueTable, Match } from './types';

export type FormLetter = 'W' | 'D' | 'L';

export interface StandingRow extends FinalRow {
  pos: number;
  gd: number;
  /** Last results, oldest first (max 5). */
  form: FormLetter[];
}

const FORM_LENGTH = 5;

function emptyRow(clubId: string): StandingRow {
  return { clubId, pos: 0, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0, form: [] };
}

/** Played matches of a table in calendar order. */
export function playedMatches(table: LeagueTable): Match[] {
  return table.rounds.flatMap((r) => r.matches.filter((m) => m.result !== null));
}

function apply(row: StandingRow, gf: number, ga: number, points: FootballBalance['points']): void {
  row.played += 1;
  row.gf += gf;
  row.ga += ga;
  row.gd = row.gf - row.ga;
  if (gf > ga) {
    row.won += 1;
    row.points += points.win;
    row.form.push('W');
  } else if (gf === ga) {
    row.drawn += 1;
    row.points += points.draw;
    row.form.push('D');
  } else {
    row.lost += 1;
    row.points += points.loss;
    row.form.push('L');
  }
  if (row.form.length > FORM_LENGTH) row.form.shift();
}

function aggregate(clubIds: readonly string[], matches: readonly Match[], points: FootballBalance['points']) {
  const rows = new Map(clubIds.map((id) => [id, emptyRow(id)]));
  for (const m of matches) {
    const r = m.result;
    if (!r) continue;
    const h = rows.get(m.home);
    const a = rows.get(m.away);
    if (h) apply(h, r.home, r.away, points);
    if (a) apply(a, r.away, r.home, points);
  }
  return rows;
}

/**
 * Sorts rows (mutating pos). `matches` are used for head-to-head; `salt`
 * makes the final lot differ per season/table (e.g. `${seed}:${season}:${tableId}`).
 */
export function sortStandings(
  rows: StandingRow[],
  matches: readonly Match[],
  balance: Pick<FootballBalance, 'points' | 'tiebreakers'>,
  salt: string,
): StandingRow[] {
  const byPoints = new Map<number, StandingRow[]>();
  for (const row of rows) {
    const group = byPoints.get(row.points) ?? [];
    group.push(row);
    byPoints.set(row.points, group);
  }
  // Head-to-head mini tables for every tied group.
  const h2h = new Map<string, StandingRow>();
  for (const group of byPoints.values()) {
    if (group.length < 2) continue;
    const ids = new Set(group.map((r) => r.clubId));
    const mini = aggregate(
      [...ids],
      matches.filter((m) => ids.has(m.home) && ids.has(m.away)),
      balance.points,
    );
    for (const [id, row] of mini) h2h.set(id, row);
  }
  const key = (row: StandingRow, t: Tiebreaker): number => {
    switch (t) {
      case 'headToHeadPoints':
        return h2h.get(row.clubId)?.points ?? 0;
      case 'headToHeadGoalDifference':
        return h2h.get(row.clubId)?.gd ?? 0;
      case 'goalDifference':
        return row.gd;
      case 'goalsFor':
        return row.gf;
    }
  };
  const sorted = rows.slice().sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    for (const t of balance.tiebreakers) {
      const d = key(b, t) - key(a, t);
      if (d !== 0) return d;
    }
    return lot(salt, a.clubId) - lot(salt, b.clubId) || (a.clubId < b.clubId ? -1 : 1);
  });
  sorted.forEach((r, i) => (r.pos = i + 1));
  return sorted;
}

/** Current (or final) standings of a table. */
export function computeStandings(
  table: LeagueTable,
  balance: Pick<FootballBalance, 'points' | 'tiebreakers'>,
  salt: string,
): StandingRow[] {
  const matches = playedMatches(table);
  const rows = [...aggregate(table.clubIds, matches, balance.points).values()];
  return sortStandings(rows, matches, balance, salt);
}

/** Lot salt for a table: stable for a given save, season and table. */
export function standingsSalt(seed: number, season: number, tableId: string): string {
  return `${seed}:${season}:${tableId}`;
}

export function toFinalRow(r: StandingRow): FinalRow {
  return {
    clubId: r.clubId,
    played: r.played,
    won: r.won,
    drawn: r.drawn,
    lost: r.lost,
    gf: r.gf,
    ga: r.ga,
    points: r.points,
  };
}

export function isTableComplete(table: LeagueTable): boolean {
  return table.rounds.every((r) => r.matches.every((m) => m.result !== null));
}
