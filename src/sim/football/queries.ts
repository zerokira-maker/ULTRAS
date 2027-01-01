/**
 * Read-only football queries for the UI (exposed by the worker, see
 * worker/simService.ts). They never mutate the World and never use the RNG.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubGroups } from '@/sim/curva/queries';
import { getRivalry } from '@/sim/rivals/relations';
import { clubDef, leagueDef, leagueIdOf, leaguesByTier, poolDef } from './defs';
import { isEveningKickoff } from './fixtures';
import { allMatches, allTables, type MatchLocation } from './state';
import { computeStandings, isTableComplete, standingsSalt, type StandingRow } from './standings';
import type { KnockoutRound, LeagueTable } from './types';
import {
  clubRef,
  type ClubDetailView,
  type ClubListItem,
  type CompetitionIndexView,
  type CompetitionRef,
  type CupView,
  type HonoursView,
  type KnockoutRoundView,
  type MatchView,
  type PastSeasonView,
  type PlayoffView,
  type RoundLabel,
  type RoundView,
  type StandingRowView,
  type StandingZone,
  type StandingsView,
} from './views';

export class FootballQueryError extends Error {
  constructor(public readonly errorKey: string) {
    super(errorKey);
    this.name = 'FootballQueryError';
  }
}

const poolLabelOf = (data: GameData, poolId: string | null) => (poolId ? poolDef(data, poolId).label : null);

function findTable(world: World, tableId: string): LeagueTable {
  const t = allTables(world).find((x) => x.id === tableId);
  if (!t) throw new FootballQueryError('error.football.unknownTable');
  return t;
}

export function competitionRef(
  data: GameData,
  loc: Pick<MatchLocation, 'kind' | 'competitionId'>,
): CompetitionRef {
  if (loc.kind === 'cup') {
    const cup = data.world.leagues.cup;
    return { kind: 'cup', id: cup.id, name: cup.name, shortName: cup.shortName };
  }
  const l = leagueDef(data, loc.competitionId);
  return { kind: loc.kind, id: l.id, name: l.name, shortName: l.shortName };
}

/** Knockout label from the number of matches (playoffs) or the cup round key. */
function knockoutLabel(kind: 'cup' | 'playoff', round: KnockoutRound, index: number): RoundLabel {
  if (kind === 'cup') return { key: `football.cupRound.${round.key}`, params: {} };
  const n = round.matches.length;
  if (n === 1) return { key: 'football.knockout.final', params: {} };
  if (n === 2) return { key: 'football.knockout.semiFinal', params: {} };
  if (n === 4) return { key: 'football.knockout.quarterFinal', params: {} };
  return { key: 'football.knockout.round', params: { n: index + 1 } };
}

function roundLabelOf(world: World, loc: MatchLocation): RoundLabel {
  if (loc.kind === 'league') return { key: 'football.round.matchday', params: { n: loc.round } };
  const rounds =
    loc.kind === 'cup'
      ? world.football.cup.rounds
      : (world.football.playoffs.find((p) => p.leagueId === loc.competitionId)?.rounds ?? []);
  const i = rounds.findIndex((r) => r.key === loc.round);
  const round = rounds[i];
  return round ? knockoutLabel(loc.kind, round, i) : { key: 'football.knockout.round', params: { n: 1 } };
}

export function matchView(world: World, data: GameData, loc: MatchLocation): MatchView {
  const m = loc.match;
  return {
    id: m.id,
    date: m.date,
    kickoff: m.kickoff,
    evening: isEveningKickoff(data, m.kickoff),
    competition: competitionRef(data, loc),
    tableId: loc.tableId,
    round: roundLabelOf(world, loc),
    home: clubRef(data, m.home),
    away: clubRef(data, m.away),
    neutral: m.neutral,
    result: m.result
      ? { ...m.result, pens: m.result.pens ? [m.result.pens[0], m.result.pens[1]] : null }
      : null,
    involvesFollowed: m.home === world.followedClubId || m.away === world.followedClubId,
  };
}

function zoneOf(data: GameData, table: LeagueTable, pos: number): StandingZone {
  const league = leagueDef(data, table.leagueId);
  const { promotion, relegation } = league.rules;
  const tier = league.tier;
  if (tier > 1 && pos <= promotion.directPerPool) return 'promotion';
  if (promotion.playoff && pos >= promotion.playoff.fromPosition && pos <= promotion.playoff.toPosition)
    return 'playoff';
  if (relegation.direct > 0 && pos > table.clubIds.length - relegation.direct) return 'relegation';
  return null;
}

function standingsOf(world: World, data: GameData, table: LeagueTable): StandingRow[] {
  return computeStandings(
    table,
    data.balance.football,
    standingsSalt(world.seed, world.football.season, table.id),
  );
}

function rowView(world: World, data: GameData, table: LeagueTable, r: StandingRow): StandingRowView {
  return {
    ...r,
    form: r.form.slice(),
    club: clubRef(data, r.clubId),
    zone: zoneOf(data, table, r.pos),
    followed: r.clubId === world.followedClubId,
  };
}

function knockoutRoundView(
  world: World,
  data: GameData,
  kind: 'cup' | 'playoff',
  competitionId: string,
  round: KnockoutRound,
  index: number,
  drawn: boolean,
): KnockoutRoundView {
  return {
    key: round.key,
    label: knockoutLabel(kind, round, index),
    date: round.date,
    drawn,
    matches: round.matches.map((match) =>
      matchView(world, data, { kind, competitionId, tableId: null, round: round.key, match }),
    ),
    byes: round.byes.map((id) => clubRef(data, id)),
  };
}

/* ------------------------------------------------------------------ queries */

/**
 * Clubs for the new game choice (world = null: start-of-game data) or the
 * current state. Sorted by tier, then name.
 */
export function listClubs(world: World | null, data: GameData): ClubListItem[] {
  const items = data.world.clubs.clubs.map((def): ClubListItem => {
    const state = world?.clubs[def.id];
    const leagueId = state?.leagueId ?? (leagueIdOf(data, def.startLeagueId) as string);
    const poolId = state ? state.poolId : leagueId === def.startLeagueId ? null : def.startLeagueId;
    const league = leagueDef(data, leagueId);
    return {
      ...clubRef(data, def.id),
      city: def.city,
      region: def.region,
      area: def.area,
      nickname: def.nickname ?? null,
      leagueId,
      leagueName: league.name,
      leagueShortName: league.shortName,
      tier: league.tier,
      poolId,
      poolLabel: poolLabelOf(data, poolId),
      strength: Math.round(state?.strength ?? def.strength),
    };
  });
  return items.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
}

export function getCompetitionIndex(world: World, data: GameData): CompetitionIndexView {
  const cup = data.world.leagues.cup;
  const followed = world.clubs[world.followedClubId];
  return {
    season: world.football.season,
    leagues: world.football.leagues.map((ls) => {
      const def = leagueDef(data, ls.leagueId);
      return {
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        tier: def.tier,
        tables: ls.tables.map((t) => ({ id: t.id, poolLabel: poolLabelOf(data, t.poolId) })),
        hasPlayoff: def.rules.promotion.playoff !== null,
        playoffStarted: world.football.playoffs.some((p) => p.leagueId === def.id),
      };
    }),
    cup: { id: cup.id, name: cup.name, shortName: cup.shortName },
    followedClubId: world.followedClubId,
    followedTableId: followed?.poolId ?? followed?.leagueId ?? '',
  };
}

export function getStandings(world: World, data: GameData, tableId: string): StandingsView {
  const table = findTable(world, tableId);
  return {
    season: world.football.season,
    tableId: table.id,
    leagueId: table.leagueId,
    leagueName: leagueDef(data, table.leagueId).name,
    poolLabel: poolLabelOf(data, table.poolId),
    rows: standingsOf(world, data, table).map((r) => rowView(world, data, table, r)),
    complete: isTableComplete(table),
  };
}

/** A matchday of a table. Default: the latest round dated today or earlier (round 1 before the start). */
export function getRound(world: World, data: GameData, tableId: string, round?: number): RoundView {
  const table = findTable(world, tableId);
  const n = round ?? Math.max(1, ...table.rounds.filter((r) => r.date <= world.date).map((r) => r.n));
  const r = table.rounds.find((x) => x.n === n);
  if (!r) throw new FootballQueryError('error.football.unknownRound');
  return {
    season: world.football.season,
    tableId: table.id,
    leagueId: table.leagueId,
    leagueName: leagueDef(data, table.leagueId).name,
    poolLabel: poolLabelOf(data, table.poolId),
    round: r.n,
    totalRounds: table.rounds.length,
    date: r.date,
    matches: r.matches.map((match) =>
      matchView(world, data, {
        kind: 'league',
        competitionId: table.leagueId,
        tableId: table.id,
        round: r.n,
        match,
      }),
    ),
  };
}

/** All matches of a club this season (league, cup, playoffs), by date. Default: followed club. */
export function getClubFixtures(
  world: World,
  data: GameData,
  clubId: string = world.followedClubId,
): MatchView[] {
  if (!world.clubs[clubId]) throw new FootballQueryError('error.football.unknownClub');
  const out: MatchView[] = [];
  for (const loc of allMatches(world)) {
    if (loc.match.home === clubId || loc.match.away === clubId) out.push(matchView(world, data, loc));
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function getCup(world: World, data: GameData): CupView {
  const cup = world.football.cup;
  return {
    season: world.football.season,
    cupId: cup.cupId,
    name: data.world.leagues.cup.name,
    rounds: cup.rounds.map((r, i) => knockoutRoundView(world, data, 'cup', cup.cupId, r, i, r.drawn)),
    winner: cup.winnerId ? clubRef(data, cup.winnerId) : null,
    runnerUp: cup.runnerUpId ? clubRef(data, cup.runnerUpId) : null,
  };
}

/** Playoff of a league this season, or null if not started (or the league has none). */
export function getPlayoff(world: World, data: GameData, leagueId: string): PlayoffView | null {
  const po = world.football.playoffs.find((p) => p.leagueId === leagueId);
  if (!po) return null;
  return {
    season: world.football.season,
    leagueId,
    leagueName: leagueDef(data, leagueId).name,
    seeds: po.seeds.map((id) => clubRef(data, id)),
    rounds: po.rounds.map((r, i) => knockoutRoundView(world, data, 'playoff', leagueId, r, i, true)),
    winners: po.winnerIds.map((id) => clubRef(data, id)),
  };
}

/** Albo d'oro: champions of every table and cup winners of past seasons. */
export function getHonours(world: World, data: GameData): HonoursView {
  const history = world.football.history.slice().reverse();
  return {
    leagues: leaguesByTier(data).map((l) => ({
      leagueId: l.id,
      name: l.name,
      seasons: history.map((h) => ({
        season: h.season,
        champions: h.tables
          .filter((t) => t.leagueId === l.id && t.rows[0])
          .map((t) => ({
            poolLabel: poolLabelOf(data, t.poolId),
            club: clubRef(data, t.rows[0]?.clubId as string),
          })),
        promoted: h.promoted.filter((m) => m.from === l.id).map((m) => clubRef(data, m.clubId)),
        relegated: h.relegated.filter((m) => m.from === l.id).map((m) => clubRef(data, m.clubId)),
      })),
    })),
    cup: history.map((h) => ({
      season: h.season,
      winner: h.cupWinnerId ? clubRef(data, h.cupWinnerId) : null,
      runnerUp: h.cupRunnerUpId ? clubRef(data, h.cupRunnerUpId) : null,
    })),
  };
}

/** Final tables of a past season. */
export function getPastSeason(world: World, data: GameData, season: number): PastSeasonView {
  const h = world.football.history.find((x) => x.season === season);
  if (!h) throw new FootballQueryError('error.football.unknownSeason');
  return {
    season,
    tables: h.tables.map((t) => ({
      leagueId: t.leagueId,
      leagueName: leagueDef(data, t.leagueId).name,
      poolLabel: poolLabelOf(data, t.poolId),
      rows: t.rows.map((r, i) => ({ ...r, pos: i + 1, club: clubRef(data, r.clubId) })),
    })),
  };
}

const NEXT_MATCHES = 3;
const LAST_MATCHES = 5;

export function getClub(world: World, data: GameData, clubId: string): ClubDetailView {
  const state = world.clubs[clubId];
  if (!state) throw new FootballQueryError('error.football.unknownClub');
  const item = listClubs(world, data).find((c) => c.id === clubId) as ClubListItem;
  const tableId = state.poolId ?? state.leagueId;
  const table = allTables(world).find((t) => t.id === tableId);
  const row = table ? standingsOf(world, data, table).find((r) => r.clubId === clubId) : undefined;
  const fixtures = getClubFixtures(world, data, clubId);
  const npc = (n: typeof state.president | typeof state.coach) => ({
    id: n.id,
    firstName: n.firstName,
    lastName: n.lastName,
    nationality: n.nationality,
    age: n.age,
    character: { ...n.character },
  });
  const history = world.football.history
    .slice()
    .reverse()
    .flatMap((h) =>
      h.tables.flatMap((t) => {
        const i = t.rows.findIndex((r) => r.clubId === clubId);
        if (i < 0) return [];
        return [
          {
            season: h.season,
            leagueId: t.leagueId,
            leagueName: leagueDef(data, t.leagueId).name,
            poolLabel: poolLabelOf(data, t.poolId),
            pos: i + 1,
            points: t.rows[i]?.points ?? 0,
          },
        ];
      }),
    );
  return {
    club: item,
    followed: clubId === world.followedClubId,
    objective: state.objective,
    objectiveKey: `football.objective.${state.objective}`,
    president: { ...npc(state.president), wealth: state.president.wealth },
    coach: { ...npc(state.coach), quality: state.coach.quality, appointedOn: state.coach.appointedOn },
    footballers: state.footballerIds
      .map((id) => world.footballers[id])
      .filter((f) => f !== undefined)
      .map((f) => ({
        id: f.id,
        firstName: f.firstName,
        lastName: f.lastName,
        nationality: f.nationality,
        age: f.age,
        position: f.position,
        rating: f.rating,
        apps: f.season.apps,
        goals: f.season.goals,
      })),
    tableId,
    standing: table && row ? rowView(world, data, table, row) : null,
    nextMatches: fixtures.filter((m) => m.result === null).slice(0, NEXT_MATCHES),
    lastMatches: fixtures
      .filter((m) => m.result !== null)
      .slice(-LAST_MATCHES)
      .reverse(),
    history,
    honours: {
      leagueTitles: history
        .filter((h) => h.pos === 1)
        .map((h) => ({ season: h.season, leagueId: h.leagueId, leagueName: h.leagueName })),
      cups: world.football.history.filter((h) => h.cupWinnerId === clubId).map((h) => h.season),
    },
    relations: relationsOf(world, data, clubId),
    groups: clubGroups(world, clubId),
  };
}

function relationsOf(world: World, data: GameData, clubId: string): ClubDetailView['relations'] {
  return Object.keys(world.clubs)
    .filter((id) => id !== clubId)
    .flatMap((id) => {
      const { value, type } = getRivalry(world, data, clubId, id);
      return type === 'neutral' ? [] : [{ club: clubRef(data, id), type, value }];
    })
    .sort((a, b) => b.value - a.value || (a.club.id < b.club.id ? -1 : 1))
    .map(({ club, type }) => ({ club, type }));
}

/** Club name helper for other systems' texts (proper noun from data). */
export function clubName(data: GameData, clubId: string): string {
  return clubDef(data, clubId).name;
}
