/** Helpers over the football part of the World, shared by the football modules. */
import { addAgendaEntry } from '@/core/agenda';
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDef, leagueDef } from './defs';
import type { ClubState, KnockoutRound, LeagueTable, Match } from './types';

export type CompetitionKind = 'league' | 'cup' | 'playoff';

/** Where a match belongs. `tableId` for league matches, `round` = matchday or knockout round key. */
export interface MatchLocation {
  kind: CompetitionKind;
  /** League id (league, playoff) or cup id. */
  competitionId: string;
  tableId: string | null;
  round: number | string;
  match: Match;
}

export function clubState(world: World, id: string): ClubState {
  const c = world.clubs[id];
  if (!c) throw new Error(`Unknown club state ${id}`);
  return c;
}

export function tierOfClub(world: World, data: GameData, id: string): number {
  return leagueDef(data, clubState(world, id).leagueId).tier;
}

export function allTables(world: World): LeagueTable[] {
  return world.football.leagues.flatMap((l) => l.tables);
}

/** Every match of the current season with its location (league, cup, playoffs). */
export function* allMatches(world: World): Generator<MatchLocation> {
  for (const league of world.football.leagues) {
    for (const table of league.tables) {
      for (const round of table.rounds) {
        for (const match of round.matches) {
          yield { kind: 'league', competitionId: league.leagueId, tableId: table.id, round: round.n, match };
        }
      }
    }
  }
  for (const round of world.football.cup.rounds) {
    for (const match of round.matches) {
      yield { kind: 'cup', competitionId: world.football.cup.cupId, tableId: null, round: round.key, match };
    }
  }
  for (const po of world.football.playoffs) {
    for (const round of po.rounds) {
      for (const match of round.matches) {
        yield { kind: 'playoff', competitionId: po.leagueId, tableId: null, round: round.key, match };
      }
    }
  }
}

export function findMatch(world: World, matchId: string): MatchLocation | null {
  for (const loc of allMatches(world)) if (loc.match.id === matchId) return loc;
  return null;
}

export function makeMatch(
  id: string,
  date: GameDate,
  kickoff: string,
  home: string,
  away: string,
  neutral = false,
): Match {
  return { id, date, kickoff, home, away, neutral, result: null };
}

/** Puts a match of the followed club in the agenda (drives the matchday interrupt). */
export function addFollowedMatchToAgenda(
  world: World,
  data: GameData,
  match: Match,
  kind: CompetitionKind,
  competitionId: string,
): void {
  if (match.home !== world.followedClubId && match.away !== world.followedClubId) return;
  if (match.date < world.date) return;
  const competition = kind === 'cup' ? data.world.leagues.cup.name : leagueDef(data, competitionId).name;
  addAgendaEntry(world, {
    date: match.date,
    kind: 'match',
    labelKey: kind === 'playoff' ? 'agenda.playoffFixture' : 'agenda.fixture',
    params: {
      home: clubDef(data, match.home).name,
      away: clubDef(data, match.away).name,
      competition,
      kickoff: match.kickoff,
    },
    refId: match.id,
  });
}

/** Adds agenda entries for every followed-club match of a knockout round. */
export function addRoundToAgenda(
  world: World,
  data: GameData,
  round: KnockoutRound,
  kind: CompetitionKind,
  competitionId: string,
): void {
  for (const m of round.matches) addFollowedMatchToAgenda(world, data, m, kind, competitionId);
}
