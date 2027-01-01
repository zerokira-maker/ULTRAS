/**
 * View models returned by the football queries (sim/football/queries.ts) through
 * the worker API. Plain structured-clonable data; the UI imports these types only.
 * Display text comes from i18n keys (`*.key` + params) or proper nouns from data.
 */
import type { GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Area } from '@/data/schemas/world';
import type { Position } from '@/data/schemas/footballBalance';
import type { ClubGroupView } from '@/sim/curva/queries';
import type { RivalryType } from '@/sim/rivals/types';
import { clubDef, clubShortName } from './defs';
import type { StandingRow } from './standings';
import type { ClubObjective, FinalRow, MatchResult, NpcCharacter } from './types';

export interface ClubRef {
  id: string;
  name: string;
  shortName: string;
  /** [primary, secondary] #RRGGBB. */
  colors: [string, string];
}

export function clubRef(data: GameData, id: string): ClubRef {
  const def = clubDef(data, id);
  return { id, name: def.name, shortName: clubShortName(def), colors: [def.colors[0], def.colors[1]] };
}

/** Club list (new game club choice, club search). */
export interface ClubListItem extends ClubRef {
  city: string;
  region: string;
  area: Area;
  nickname: string | null;
  leagueId: string;
  leagueName: string;
  leagueShortName: string;
  tier: number;
  poolId: string | null;
  /** Pool label ("A", "B"...) for i18n "league.pool" ({label}), null for single tables. */
  poolLabel: string | null;
  strength: number;
}

/** i18n label of a round: football.round.matchday {n}, football.cupRound.<key>, football.knockout.*. */
export interface RoundLabel {
  key: string;
  params: TextParams;
}

export type CompetitionKind = 'league' | 'cup' | 'playoff';

export interface CompetitionRef {
  kind: CompetitionKind;
  /** League id (league, playoff) or cup id. */
  id: string;
  name: string;
  shortName: string;
}

export interface MatchView {
  id: string;
  date: GameDate;
  kickoff: string;
  evening: boolean;
  competition: CompetitionRef;
  /** Standings table for league matches (league or pool id). */
  tableId: string | null;
  round: RoundLabel;
  home: ClubRef;
  away: ClubRef;
  neutral: boolean;
  /** null = not played yet. */
  result: MatchResult | null;
  involvesFollowed: boolean;
}

export type StandingZone = 'promotion' | 'playoff' | 'relegation' | null;

export interface StandingRowView extends StandingRow {
  club: ClubRef;
  zone: StandingZone;
  followed: boolean;
}

export interface TableRef {
  /** League id for single tables, pool id for pools. */
  id: string;
  poolLabel: string | null;
}

/** Navigation index of the current season. */
export interface CompetitionIndexView {
  season: number;
  leagues: {
    id: string;
    name: string;
    shortName: string;
    tier: number;
    tables: TableRef[];
    hasPlayoff: boolean;
    playoffStarted: boolean;
  }[];
  cup: { id: string; name: string; shortName: string };
  followedClubId: string;
  /** Table of the followed club (default selection of the standings screen). */
  followedTableId: string;
}

export interface StandingsView {
  season: number;
  tableId: string;
  leagueId: string;
  leagueName: string;
  poolLabel: string | null;
  rows: StandingRowView[];
  /** All matches played. */
  complete: boolean;
}

export interface RoundView {
  season: number;
  tableId: string;
  leagueId: string;
  leagueName: string;
  poolLabel: string | null;
  /** 1-based matchday shown. */
  round: number;
  totalRounds: number;
  date: GameDate;
  matches: MatchView[];
}

export interface KnockoutRoundView {
  key: string;
  label: RoundLabel;
  date: GameDate;
  drawn: boolean;
  matches: MatchView[];
  byes: ClubRef[];
}

export interface CupView {
  season: number;
  cupId: string;
  name: string;
  rounds: KnockoutRoundView[];
  winner: ClubRef | null;
  runnerUp: ClubRef | null;
}

export interface PlayoffView {
  season: number;
  leagueId: string;
  leagueName: string;
  /** Best seed first. */
  seeds: ClubRef[];
  rounds: KnockoutRoundView[];
  winners: ClubRef[];
}

export interface HonoursView {
  leagues: {
    leagueId: string;
    name: string;
    /** Newest first. */
    seasons: {
      season: number;
      champions: { poolLabel: string | null; club: ClubRef }[];
      promoted: ClubRef[];
      relegated: ClubRef[];
    }[];
  }[];
  /** Newest first. */
  cup: { season: number; winner: ClubRef | null; runnerUp: ClubRef | null }[];
}

export interface ArchivedRowView extends FinalRow {
  pos: number;
  club: ClubRef;
}

export interface PastSeasonView {
  season: number;
  tables: { leagueId: string; leagueName: string; poolLabel: string | null; rows: ArchivedRowView[] }[];
}

export interface NpcView {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  character: NpcCharacter;
}

export interface PresidentView extends NpcView {
  wealth: number;
}

export interface CoachView extends NpcView {
  quality: number;
  appointedOn: GameDate;
}

export interface FootballerView {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  position: Position;
  rating: number;
  apps: number;
  goals: number;
}

export interface ClubDetailView {
  club: ClubListItem;
  followed: boolean;
  objective: ClubObjective;
  /** i18n key: football.objective.<objective>. */
  objectiveKey: string;
  president: PresidentView;
  coach: CoachView;
  footballers: FootballerView[];
  tableId: string;
  standing: StandingRowView | null;
  /** Soonest first. */
  nextMatches: MatchView[];
  /** Most recent first. */
  lastMatches: MatchView[];
  /** Past seasons, newest first. */
  history: {
    season: number;
    leagueId: string;
    leagueName: string;
    poolLabel: string | null;
    pos: number;
    points: number;
  }[];
  honours: { leagueTitles: { season: number; leagueId: string; leagueName: string }[]; cups: number[] };
  /** Fanbases that are not neutral towards this one, closest friends first, worst enemies last. */
  relations: { club: ClubRef; type: RivalryType }[];
  /** Groups of its curva, the one that leads first. */
  groups: ClubGroupView[];
}
