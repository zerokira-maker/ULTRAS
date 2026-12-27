/**
 * Daily football processing: plays every unplayed match dated today (all
 * leagues, cup, playoffs) with the event engine (liveEngine.ts), then advances
 * the cup and the playoffs. Used by the football system (onDayEnd).
 *
 * Followed club: its match runs `detailed` (events + report in world.matchReports).
 * If the protagonist is following it live (world.liveMatch, commands in live.ts),
 * the remaining minutes are simulated from the live state: no match is played twice
 * and Simula = Gioca when the curva does not intervene.
 */
import type { GameDate } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { curvaOutOf } from '@/sim/club/sector';
import { guestsOut } from '@/sim/politics/measures';
import { supportIndexForMatch } from '@/sim/support';
import { weatherEnergy } from '@/sim/weather/effects';
import { panelSetupFor, sealPrematch, storeLiveSummary } from '@/sim/support/matchday';
import { advanceCup } from './cup';
import {
  liveResult,
  matchSeed,
  runToEnd,
  simulateLiveMatch,
  type EngineConfig,
  type LiveMatchSetup,
} from './liveEngine';
import type { LiveMatchState } from './liveTypes';
import type { SupportInput } from './matchEngine';
import { advancePlayoff, maybeStartPlayoff, playoffDrawWinner } from './playoffs';
import { buildReport, storeReport } from './report';
import { allMatches, clubState, findMatch, type MatchLocation } from './state';
import type { Match, MatchResult } from './types';

export function engineConfig(data: GameData): EngineConfig {
  return { football: data.balance.football, support: data.balance.support, matchday: data.balance.matchday };
}

/** Pre-match support index (IT) of the two curve (sez. 16.4, sim/support). */
export function supportIndexFor(world: World, data: GameData, match: Match): SupportInput {
  return supportIndexForMatch(world, data, match);
}

export function isFollowedMatch(world: World, match: Match): boolean {
  return match.home === world.followedClubId || match.away === world.followedClubId;
}

/** Engine setup of a match from the current World (strengths, squads, IT, draw rule). */
export function liveSetupFor(
  world: World,
  data: GameData,
  loc: MatchLocation,
  detailed: boolean,
): LiveMatchSetup {
  const { match } = loc;
  let drawWinner: 'home' | 'away' | null = null;
  if (loc.kind === 'playoff') {
    const po = world.football.playoffs.find((p) => p.leagueId === loc.competitionId);
    if (po) drawWinner = playoffDrawWinner(po, match.home, match.away) ?? null;
  }
  // Kick-off of the followed club: the match plan is sealed (gate checks, choreography) before the IT is read.
  if (isFollowedMatch(world, match)) sealPrematch(world, data, match);
  const support = supportIndexFor(world, data, match);
  const out = detailed ? curvaOutOf(world, match) : null;
  const energy = data.balance.support.live.energy.start + weatherEnergy(world, data, match);
  const side = (clubId: string, it: number) => {
    const club = clubState(world, clubId);
    return {
      clubId,
      strength: club.strength,
      coachQuality: club.coach.quality,
      squad: club.footballerIds
        .map((id) => world.footballers[id])
        .filter((f) => f !== undefined)
        .map((f) => ({ id: f.id, position: f.position, rating: f.rating })),
      support: it,
      energy,
    };
  };
  return {
    matchId: match.id,
    date: match.date,
    kickoff: match.kickoff,
    kind: loc.kind,
    competitionId: loc.competitionId,
    neutral: match.neutral,
    knockout: loc.kind !== 'league',
    drawWinner,
    detailed,
    panel: detailed ? panelSetupFor(world, data, match) : null,
    ...(out && { curvaOut: out }),
    ...(guestsOut(world, data, match) && { guestsOut: true }),
    seed: matchSeed(world.seed, match.id),
    home: side(match.home, support.home),
    away: side(match.away, support.away),
  };
}

/**
 * Credits apps to every key footballer and goals: to `scorers` (engine output,
 * null = unnamed footballer / own goal) or, without them, to weighted random key scorers.
 */
function creditFootballers(
  world: World,
  data: GameData,
  rng: Rng,
  clubId: string,
  goals: number,
  scorers?: readonly (string | null)[],
): void {
  const squad = data.balance.football.squad;
  const footballers = clubState(world, clubId)
    .footballerIds.map((id) => world.footballers[id])
    .filter((f) => f !== undefined);
  for (const f of footballers) f.season.apps += 1;
  if (scorers) {
    for (const id of scorers) {
      const f = id === null ? undefined : world.footballers[id];
      if (f && f.clubId === clubId) f.season.goals += 1;
    }
    return;
  }
  for (let g = 0; g < goals; g++) {
    if (!rng.chance(squad.keyScorerShare)) continue;
    const pool = footballers.filter((f) => (squad.goalWeights[f.position] ?? 0) > 0);
    if (pool.length === 0) continue;
    rng.weighted(pool, (f) => squad.goalWeights[f.position] ?? 0).season.goals += 1;
  }
}

/** Plays one match with the event engine and records it (detailed + report for the followed club). */
export function playMatch(world: World, data: GameData, rng: Rng, loc: MatchLocation): MatchResult {
  const detailed = isFollowedMatch(world, loc.match);
  const s = simulateLiveMatch(engineConfig(data), liveSetupFor(world, data, loc, detailed));
  recordLiveMatch(world, data, rng, loc, s, false);
  return liveResult(s);
}

/** Stores a finished engine match: result, scorers, report (detailed only). */
export function recordLiveMatch(
  world: World,
  data: GameData,
  rng: Rng,
  loc: MatchLocation,
  s: LiveMatchState,
  played: boolean,
): void {
  const result = liveResult(s);
  recordResultAt(world, data, rng, loc, result, { home: s.home.scorers, away: s.away.scorers });
  if (s.detailed) {
    storeReport(world, data, buildReport(s, played));
    storeLiveSummary(world, s);
  }
}

function recordResultAt(
  world: World,
  data: GameData,
  rng: Rng,
  loc: MatchLocation,
  result: MatchResult,
  scorers?: { home: (string | null)[]; away: (string | null)[] },
): void {
  loc.match.result = result;
  creditFootballers(world, data, rng, loc.match.home, result.home, scorers?.home);
  creditFootballers(world, data, rng, loc.match.away, result.away, scorers?.away);
}

/**
 * Stores a result produced elsewhere. Knockout results must carry winnerId.
 * Without `scorers`, goals go to random key footballers (main rng).
 * Returns false if the match does not exist or was already played.
 */
export function recordResult(
  world: World,
  data: GameData,
  rng: Rng,
  matchId: string,
  result: MatchResult,
  scorers?: { home: (string | null)[]; away: (string | null)[] },
): boolean {
  const loc = findMatch(world, matchId);
  if (!loc || loc.match.result !== null) return false;
  if (loc.kind !== 'league' && result.winnerId === null)
    throw new Error(`Knockout result without winner: ${matchId}`);
  recordResultAt(world, data, rng, loc, result, scorers);
  return true;
}

/**
 * Finishes the live match (world.liveMatch) if its match is dated on/before `date`
 * and still unplayed; clears stale live states. Returns the played location, if any.
 */
export function finishPendingLiveMatch(
  world: World,
  data: GameData,
  date: GameDate,
  rng: Rng,
): MatchLocation | null {
  const live = world.liveMatch;
  if (!live) return null;
  const loc = findMatch(world, live.matchId);
  if (loc && loc.match.result === null && loc.match.date > date) return null;
  world.liveMatch = null;
  if (!loc || loc.match.result !== null) return null;
  runToEnd(engineConfig(data), live);
  recordLiveMatch(world, data, rng, loc, live, true);
  return loc;
}

export interface FootballDayOutcome {
  played: MatchLocation[];
}

/** Plays all of `date`'s matches and advances knockouts. Deterministic given rng. */
export function processFootballDay(
  world: World,
  data: GameData,
  date: GameDate,
  rng: Rng,
): FootballDayOutcome {
  const played: MatchLocation[] = [];
  const live = finishPendingLiveMatch(world, data, date, rng);
  if (live) played.push(live);
  const today: MatchLocation[] = [];
  for (const loc of allMatches(world))
    if (loc.match.date === date && loc.match.result === null) today.push(loc);
  for (const loc of today) playMatch(world, data, rng, loc);
  played.push(...today);

  advanceCup(world, data, rng);
  for (const league of world.football.leagues) maybeStartPlayoff(world, data, league, rng);
  for (const po of world.football.playoffs) advancePlayoff(world, data, po, rng);
  return { played };
}

/** Plays every unplayed match dated before `date` (safety at season end). */
export function catchUpUntil(world: World, data: GameData, date: GameDate, rng: Rng): void {
  for (let guard = 0; guard < 1000; guard++) {
    let next: GameDate | null = null;
    for (const loc of allMatches(world)) {
      if (loc.match.result === null && loc.match.date < date && (next === null || loc.match.date < next)) {
        next = loc.match.date;
      }
    }
    if (next === null) return;
    const saved = world.date;
    world.date = next;
    processFootballDay(world, data, next, rng);
    world.date = saved;
  }
}
