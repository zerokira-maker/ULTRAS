/**
 * Match centre view model (live match and followed-club reports), for the
 * "Gioca" screen, the chronicle and the post-match tabellino. Read-only.
 *
 *   getMatchCentre(world, data, matchId?, sinceSeq?)
 *     matchId   default: the live match, else today's followed-club match
 *     sinceSeq  only events with seq > sinceSeq (incremental polling while playing)
 *   Source: world.liveMatch if it is that match, else world.matchReports; null if neither
 *   (match not started yet, or report pruned).
 *
 * Chronicle (Sonnet): turn `events` into lines (template per kind, see liveTypes.ts),
 * names from `footballers`, pacing from `weight`.
 */
import { agendaOn } from '@/core/agenda';
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Position } from '@/data/schemas/footballBalance';
import { matchWeatherView, type WeatherView } from '@/sim/weather/views';
import type { LiveEvent, LivePeriod, LiveMatchState, MatchReport, Side, TeamStats } from './liveTypes';
import { round1 } from './math';
import { competitionRef } from './queries';
import { findReport } from './report';
import type { MatchResult } from './types';
import { clubRef, type ClubRef, type CompetitionRef } from './views';

export interface TeamStatsView extends Omit<TeamStats, 'possession'> {
  /** Possession %, one decimal. */
  possession: number;
}

export interface MatchCentreSide {
  club: ClubRef;
  stats: TeamStatsView;
  /** Pre-match IT (0-100). */
  support: number;
  /** Current (live) or final barometer. */
  barometer: number;
  /** Curva energy 0-100 (live only, null in reports). */
  energy: number | null;
  /** What is left in the legs of the eleven, 0-100 (live only). */
  legs: number | null;
}

/** Tabellino lines. */
export interface GoalLine {
  side: Side;
  minute: number;
  added: number;
  scorerId: string | null;
  penalty: boolean;
  ownGoal: boolean;
}
export interface CardLine {
  side: Side;
  minute: number;
  added: number;
  footballerId: string | null;
  color: 'yellow' | 'secondYellow' | 'red';
}

export interface FootballerRef {
  name: string;
  position: Position;
  side: Side;
}

export interface MatchCentreView {
  matchId: string;
  date: GameDate;
  kickoff: string;
  weather: WeatherView | null;
  competition: CompetitionRef;
  /** In progress in world.liveMatch. */
  live: boolean;
  finished: boolean;
  /** Followed live by the protagonist (reports). */
  played: boolean;
  period: LivePeriod;
  minute: number;
  added: number;
  score: [number, number];
  /** Inertia, -1 away ... +1 home (live only). */
  flow: number | null;
  pens: [number, number] | null;
  result: MatchResult | null;
  home: MatchCentreSide;
  away: MatchCentreSide;
  /** M8: the away fans were forbidden to travel. */
  guestsOut: boolean;
  goals: GoalLine[];
  cards: CardLine[];
  /** Events with seq > sinceSeq. */
  events: LiveEvent[];
  lastSeq: number;
  /** Key footballers of both sides by id (null ids in events = unnamed footballer). */
  footballers: Record<string, FootballerRef>;
  /** [minute, home barometer, away barometer]. */
  trace: [number, number, number][];
}

function statsView(s: TeamStats, minutes: number): TeamStatsView {
  return { ...s, possession: minutes > 0 ? round1((s.possession / minutes) * 100) : 50 };
}

function tabellino(events: readonly LiveEvent[]): { goals: GoalLine[]; cards: CardLine[] } {
  const goals: GoalLine[] = [];
  const cards: CardLine[] = [];
  for (const e of events) {
    if (e.kind === 'goal')
      goals.push({
        side: e.side,
        minute: e.minute,
        added: e.added,
        scorerId: e.scorerId,
        penalty: e.penalty,
        ownGoal: e.ownGoal,
      });
    else if (e.kind === 'card')
      cards.push({
        side: e.side,
        minute: e.minute,
        added: e.added,
        footballerId: e.footballerId,
        color: e.color,
      });
  }
  return { goals, cards };
}

function footballerRefs(world: World, homeId: string, ids: readonly string[]): Record<string, FootballerRef> {
  const out: Record<string, FootballerRef> = {};
  for (const id of ids) {
    const f = world.footballers[id];
    if (!f) continue;
    out[id] = {
      name: `${f.firstName} ${f.lastName}`,
      position: f.position,
      side: f.clubId === homeId ? 'home' : 'away',
    };
  }
  return out;
}

function fromLive(world: World, data: GameData, s: LiveMatchState, sinceSeq: number): MatchCentreView {
  const ids = [...s.home.squad, ...s.away.squad].map((f) => f.id);
  const side = (k: Side): MatchCentreSide => ({
    club: clubRef(data, s[k].clubId),
    stats: statsView(s[k].stats, s.minutesPlayed),
    support: s[k].curva.base,
    barometer: s[k].curva.level,
    energy: round1(s[k].curva.energy),
    legs: Math.round(s[k].legs ?? 100),
  });
  return {
    matchId: s.matchId,
    date: s.date,
    kickoff: s.kickoff,
    weather: matchWeatherView(world, data, { home: s.home.clubId, date: s.date, kickoff: s.kickoff }),
    competition: competitionRef(data, s),
    live: true,
    finished: s.period === 'FT',
    played: true,
    period: s.period,
    minute: s.minute,
    added: s.added,
    score: [s.score[0], s.score[1]],
    flow: s.flow ?? 0,
    pens: s.shootout ? [s.shootout.score[0], s.shootout.score[1]] : null,
    result: s.result,
    home: side('home'),
    away: side('away'),
    guestsOut: s.guestsOut === true,
    ...tabellino(s.events),
    events: s.events.filter((e) => e.seq > sinceSeq),
    lastSeq: s.seq,
    footballers: footballerRefs(world, s.home.clubId, ids),
    trace: s.trace.map((t) => [t[0], t[1], t[2]]),
  };
}

function fromReport(world: World, data: GameData, r: MatchReport, sinceSeq: number): MatchCentreView {
  const last = r.events[r.events.length - 1];
  const side = (k: Side): MatchCentreSide => ({
    club: clubRef(data, k === 'home' ? r.homeId : r.awayId),
    stats: statsView(r.stats[k], r.minutesPlayed),
    support: r.support[k],
    barometer: r.barometer[k],
    energy: null,
    legs: null,
  });
  return {
    matchId: r.matchId,
    date: r.date,
    kickoff: r.kickoff,
    weather: matchWeatherView(world, data, { home: r.homeId, date: r.date, kickoff: r.kickoff }),
    competition: competitionRef(data, r),
    live: false,
    finished: true,
    played: r.played,
    period: 'FT',
    minute: last?.minute ?? 90,
    added: last?.added ?? 0,
    score: [r.result.home, r.result.away],
    flow: null,
    pens: r.result.pens,
    result: r.result,
    home: side('home'),
    away: side('away'),
    guestsOut: r.guestsOut === true,
    ...tabellino(r.events),
    events: r.events.filter((e) => e.seq > sinceSeq),
    lastSeq: last?.seq ?? 0,
    footballers: footballerRefs(world, r.homeId, r.footballerIds),
    trace: r.trace.map((t) => [t[0], t[1], t[2]]),
  };
}

/** Today's followed-club match id (agenda), if any. */
export function todaysFollowedMatchId(world: World): string | null {
  for (const e of agendaOn(world, world.date)) if (e.kind === 'match' && e.refId) return e.refId;
  return null;
}

export function getMatchCentre(
  world: World,
  data: GameData,
  matchId?: string,
  sinceSeq = 0,
): MatchCentreView | null {
  const id = matchId ?? world.liveMatch?.matchId ?? todaysFollowedMatchId(world);
  if (!id) return null;
  if (world.liveMatch?.matchId === id) return fromLive(world, data, world.liveMatch, sinceSeq);
  const report = findReport(world, id);
  return report ? fromReport(world, data, report, sinceSeq) : null;
}

/** Followed-club reports still stored, newest first (match list for the report screen). */
export function listMatchReports(
  world: World,
): {
  matchId: string;
  date: GameDate;
  homeId: string;
  awayId: string;
  result: MatchResult;
  played: boolean;
}[] {
  return world.matchReports
    .slice()
    .reverse()
    .map((r) => ({
      matchId: r.matchId,
      date: r.date,
      homeId: r.homeId,
      awayId: r.awayId,
      result: r.result,
      played: r.played,
    }));
}
