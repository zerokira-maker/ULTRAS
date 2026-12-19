/**
 * Daily football processing: plays every unplayed match dated today (all
 * leagues, cup, playoffs), then advances the cup and the playoffs.
 * Used by the football system (onDayEnd) and by the save migration catch-up.
 */
import type { GameDate } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { advanceCup } from './cup';
import { simulateMatch, type SupportInput } from './matchEngine';
import { advancePlayoff, maybeStartPlayoff, playoffDrawWinner } from './playoffs';
import { allMatches, clubState, findMatch, type MatchLocation } from './state';
import type { Match, MatchResult } from './types';

/**
 * Support index (IT) of the two curve for a match: hook for M4a (sez. 16.4).
 * M1: null = no support data, home advantage uses the base value.
 */
export function supportIndexFor(_world: World, _match: Match): SupportInput | null {
  return null;
}

/** Credits apps to every key footballer and goals to weighted key scorers. */
function creditFootballers(world: World, data: GameData, rng: Rng, clubId: string, goals: number): void {
  const squad = data.balance.football.squad;
  const footballers = clubState(world, clubId)
    .footballerIds.map((id) => world.footballers[id])
    .filter((f) => f !== undefined);
  for (const f of footballers) f.season.apps += 1;
  for (let g = 0; g < goals; g++) {
    if (!rng.chance(squad.keyScorerShare)) continue;
    const scorers = footballers.filter((f) => (squad.goalWeights[f.position] ?? 0) > 0);
    if (scorers.length === 0) continue;
    rng.weighted(scorers, (f) => squad.goalWeights[f.position] ?? 0).season.goals += 1;
  }
}

/** Plays one match with the M1 result engine and records it. */
export function playMatch(world: World, data: GameData, rng: Rng, loc: MatchLocation): MatchResult {
  const { match } = loc;
  const home = clubState(world, match.home);
  const away = clubState(world, match.away);
  let drawWinner: 'home' | 'away' | undefined;
  if (loc.kind === 'playoff') {
    const po = world.football.playoffs.find((p) => p.leagueId === loc.competitionId);
    if (po) drawWinner = playoffDrawWinner(po, match.home, match.away);
  }
  const result = simulateMatch(
    data.balance.football.match,
    rng,
    { strength: home.strength, coachQuality: home.coach.quality },
    { strength: away.strength, coachQuality: away.coach.quality },
    {
      neutral: match.neutral,
      support: supportIndexFor(world, match),
      knockout: loc.kind !== 'league',
      drawWinner,
    },
    { home: match.home, away: match.away },
  );
  recordResultAt(world, data, rng, loc, result);
  return result;
}

function recordResultAt(
  world: World,
  data: GameData,
  rng: Rng,
  loc: MatchLocation,
  result: MatchResult,
): void {
  loc.match.result = result;
  creditFootballers(world, data, rng, loc.match.home, result.home);
  creditFootballers(world, data, rng, loc.match.away, result.away);
}

/**
 * M4a entry point: stores a result produced elsewhere (event-based engine for
 * the followed club's match). Knockout results must carry winnerId.
 * Returns false if the match does not exist or was already played.
 */
export function recordResult(
  world: World,
  data: GameData,
  rng: Rng,
  matchId: string,
  result: MatchResult,
): boolean {
  const loc = findMatch(world, matchId);
  if (!loc || loc.match.result !== null) return false;
  if (loc.kind !== 'league' && result.winnerId === null)
    throw new Error(`Knockout result without winner: ${matchId}`);
  recordResultAt(world, data, rng, loc, result);
  return true;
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
  const today: MatchLocation[] = [];
  for (const loc of allMatches(world))
    if (loc.match.date === date && loc.match.result === null) today.push(loc);
  for (const loc of today) playMatch(world, data, rng, loc);

  advanceCup(world, data, rng);
  for (const league of world.football.leagues) maybeStartPlayoff(world, data, league, rng);
  for (const po of world.football.playoffs) advancePlayoff(world, data, po, rng);
  return { played: today };
}

/** Plays every unplayed match dated before `date` (save migration, safety at season end). */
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
