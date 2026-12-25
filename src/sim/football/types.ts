/**
 * Football domain state stored in the World (plain JSON only).
 *
 * World top-level fields added in M1 (see core/world.ts):
 *   clubs: Record<ID, ClubState>          dynamic club state (static data: data.world.clubs)
 *   footballers: Record<ID, Footballer>   key footballers of every club (generated people)
 *   football: FootballState               current season competitions + archive
 *   followedClubId: ID                    the protagonist's club (never changes, sez. 1)
 *
 * Static club data (name, city, colors...) is NOT copied here: renaming a club
 * only needs src/data/world/clubs.json (sez. 4). Use sim/football/defs.ts to read it.
 */
import type { GameDate } from '@/core/date';
import type { Position } from '@/data/schemas/footballBalance';

type ID = string;
/** 1-20 scale (sez. 10). */
type Attr = number;

/* ------------------------------------------------------------------ people */

export interface NpcCharacter {
  /** Wants results now, invests, raises expectations. */
  ambition: Attr;
  /** Tolerance to bad results (coach sacking, sez. 15). */
  patience: Attr;
  /** Reacts badly to pressure and protests (M7). */
  temper: Attr;
  /** Keeps promises, refuses shady deals (M7 club relations). */
  integrity: Attr;
}

export interface Npc {
  id: ID;
  firstName: string;
  lastName: string;
  /** Nationality code of the name pool (IT, FR...). */
  nationality: string;
  age: number;
  character: NpcCharacter;
}

export interface President extends Npc {
  /** Spending power 1-20 (M7/M8: transfer budget, ticket deals). */
  wealth: Attr;
  /** Absent: in office since before the game (and in older saves). */
  appointedOn?: GameDate;
}

export interface Coach extends Npc {
  /** 1-20; shifts effective strength by (quality - 10) * match.coachEffectPerPoint. */
  quality: Attr;
  appointedOn: GameDate;
}

export interface Footballer {
  id: ID;
  clubId: ID;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  position: Position;
  /** 1-99 on the same absolute scale as club strength. */
  rating: number;
  /** Current season only; reset at season start. */
  season: { apps: number; goals: number };
}

/* -------------------------------------------------------------------- clubs */

export type ClubObjective = 'title' | 'europe' | 'promotion' | 'playoff' | 'midTable' | 'survival';

/** Placeholder for M4/M5 (fines, closed sector, behind closed doors). */
export interface Sanction {
  id: ID;
  date: GameDate;
  kind: string;
  amount: number;
  matches: number;
}

export interface ClubState {
  id: ID;
  leagueId: ID;
  /** Pool (girone) for pooled leagues, otherwise null. */
  poolId: ID | null;
  /** 1-100 absolute scale, one decimal. */
  strength: number;
  president: President;
  coach: Coach;
  footballerIds: ID[];
  objective: ClubObjective;
  /** sez. 15: -100..+100 per group id. Filled from M3. */
  relationWithGroups: Record<ID, number>;
  sanctions: Sanction[];
}

/* ------------------------------------------------------------------ matches */

export interface MatchResult {
  home: number;
  away: number;
  /** Knockout only: decided after extra time. */
  aet: boolean;
  /** Knockout only: shoot-out score [home, away]. */
  pens: [number, number] | null;
  /** Knockout only: who goes through (null in league matches). */
  winnerId: ID | null;
}

export interface Match {
  /** Unique across seasons: `${season}-${competition}-${round}-m${index}`. */
  id: ID;
  date: GameDate;
  /** 'HH:MM'. Evening if >= balance calendar.kickoffs.eveningFrom. */
  kickoff: string;
  home: ID;
  away: ID;
  /** Knockout: no home advantage. */
  neutral: boolean;
  /** null until played. M4a's match engine writes it for the followed club (recordResult). */
  result: MatchResult | null;
}

export interface Round {
  /** 1-based matchday. */
  n: number;
  date: GameDate;
  matches: Match[];
}

/** One standings table: a single-table league or one pool of a pooled league. */
export interface LeagueTable {
  /** League id for single tables, pool id for pools. */
  id: ID;
  leagueId: ID;
  poolId: ID | null;
  clubIds: ID[];
  rounds: Round[];
}

export interface LeagueSeason {
  leagueId: ID;
  tables: LeagueTable[];
}

export interface KnockoutRound {
  /** Cup: balance round key (i18n football.cupRound.<key>). Playoff: 'p1', 'p2'... */
  key: string;
  date: GameDate;
  /** Empty until drawn. */
  matches: Match[];
  /** Clubs that skip this round (playoff byes). */
  byes: ID[];
}

export interface CupRound extends KnockoutRound {
  /** Clubs that join the cup in this round (best-ranked enter latest). */
  entrants: ID[];
  drawn: boolean;
  neutral: boolean;
  kickoff: string;
}

export interface CupSeason {
  cupId: ID;
  /** All rounds are created at season start with entrants and dates; matches arrive with the draw. */
  rounds: CupRound[];
  winnerId: ID | null;
  runnerUpId: ID | null;
}

export interface PlayoffSeason {
  leagueId: ID;
  /** Best seed first. */
  seeds: ID[];
  winners: number;
  drawRule: 'higherSeed' | 'extraTimePenalties';
  rounds: KnockoutRound[];
  /** Filled when the playoff ends. */
  winnerIds: ID[];
}

/* ------------------------------------------------------------------ archive */

export interface FinalRow {
  clubId: ID;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface ArchivedTable {
  leagueId: ID;
  poolId: ID | null;
  /** Final order, champion first. */
  rows: FinalRow[];
}

export interface ClubMove {
  clubId: ID;
  from: ID;
  to: ID;
  via: 'direct' | 'playoff';
}

/** Only final standings and honours of past seasons are kept (no fixtures). */
export interface SeasonArchive {
  season: number;
  tables: ArchivedTable[];
  cupWinnerId: ID | null;
  cupRunnerUpId: ID | null;
  promoted: ClubMove[];
  relegated: ClubMove[];
}

export interface FootballState {
  /** Season of the competitions below (start year). */
  season: number;
  /** Ordered by tier. */
  leagues: LeagueSeason[];
  cup: CupSeason;
  /** Created when the regular season of a league with a playoff ends. */
  playoffs: PlayoffSeason[];
  /** Oldest first. */
  history: SeasonArchive[];
}
