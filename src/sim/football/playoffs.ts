/**
 * Promotion playoffs (leagues.json rules.promotion.playoff). Created the day the
 * whole regular season of the league is complete; one round every
 * calendar.playoffs.daysBetweenRounds days. Cross-pool seeding: position, then
 * points per game, goal difference, goals for, seeded lot.
 */
import { addDays, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { leagueDef } from './defs';
import { pickKickoff } from './fixtures';
import { firstPlayoffRound, isRoundComplete, pairBestVsWorst, survivors } from './knockout';
import { lot } from './math';
import type { Rng } from '@/core/rng';
import { addRoundToAgenda, makeMatch } from './state';
import { computeStandings, isTableComplete, standingsSalt, type StandingRow } from './standings';
import type { KnockoutRound, LeagueSeason, PlayoffSeason } from './types';
import type { Pairing } from './fixtures';

/** Seeds of a league's playoff from its final tables. */
export function playoffSeeds(world: World, data: GameData, league: LeagueSeason): string[] {
  const rule = leagueDef(data, league.leagueId).rules.promotion.playoff;
  if (!rule) return [];
  const rows: StandingRow[] = [];
  for (const table of league.tables) {
    const standings = computeStandings(
      table,
      data.balance.football,
      standingsSalt(world.seed, world.football.season, table.id),
    );
    rows.push(...standings.filter((r) => r.pos >= rule.fromPosition && r.pos <= rule.toPosition));
  }
  const salt = `${world.seed}:${world.football.season}:${league.leagueId}:playoff`;
  const ppg = (r: StandingRow) => (r.played > 0 ? r.points / r.played : 0);
  return rows
    .sort(
      (a, b) =>
        a.pos - b.pos ||
        ppg(b) - ppg(a) ||
        b.gd - a.gd ||
        b.gf - a.gf ||
        lot(salt, a.clubId) - lot(salt, b.clubId),
    )
    .map((r) => r.clubId);
}

function buildRound(
  world: World,
  data: GameData,
  rng: Rng,
  po: PlayoffSeason,
  pairs: Pairing[],
  byes: string[],
  date: GameDate,
): KnockoutRound {
  const key = `p${po.rounds.length + 1}`;
  return {
    key,
    date,
    byes,
    matches: pairs.map(([home, away], i) =>
      makeMatch(
        `${world.football.season}-${po.leagueId}-po-${key}-m${i + 1}`,
        date,
        pickKickoff(data, rng, date),
        home,
        away,
      ),
    ),
  };
}

/** Creates the playoff of `league` if its rules have one and the regular season is over. */
export function maybeStartPlayoff(
  world: World,
  data: GameData,
  league: LeagueSeason,
  rng: Rng,
): PlayoffSeason | null {
  const rule = leagueDef(data, league.leagueId).rules.promotion.playoff;
  if (!rule) return null;
  if (world.football.playoffs.some((p) => p.leagueId === league.leagueId)) return null;
  if (!league.tables.every(isTableComplete)) return null;
  const seeds = playoffSeeds(world, data, league);
  const po: PlayoffSeason = {
    leagueId: league.leagueId,
    seeds,
    winners: rule.winners,
    drawRule: rule.drawRule,
    rounds: [],
    winnerIds: [],
  };
  world.football.playoffs.push(po);
  const { pairs, byes } = firstPlayoffRound(seeds, rule.winners);
  if (pairs.length === 0) {
    po.winnerIds = byes.slice(0, rule.winners);
    return po;
  }
  const date = addDays(world.date, data.balance.football.calendar.playoffs.startOffsetDays);
  const round = buildRound(world, data, rng, po, pairs, byes, date);
  po.rounds.push(round);
  addRoundToAgenda(world, data, round, 'playoff', po.leagueId);
  return po;
}

/** Next round or final winners once the current round is complete. Idempotent. */
export function advancePlayoff(world: World, data: GameData, po: PlayoffSeason, rng: Rng): void {
  if (po.winnerIds.length > 0) return;
  const last = po.rounds.at(-1);
  if (!last || !isRoundComplete(last)) return;
  const alive = survivors(last, po.seeds);
  if (alive.length <= po.winners) {
    po.winnerIds = alive;
    return;
  }
  const date = addDays(world.date, data.balance.football.calendar.playoffs.daysBetweenRounds);
  const round = buildRound(world, data, rng, po, pairBestVsWorst(alive), [], date);
  po.rounds.push(round);
  addRoundToAgenda(world, data, round, 'playoff', po.leagueId);
}

/** For a playoff match: 'home' | 'away' goes through on a draw (higherSeed rule), else undefined. */
export function playoffDrawWinner(
  po: PlayoffSeason,
  home: string,
  away: string,
): 'home' | 'away' | undefined {
  if (po.drawRule !== 'higherSeed') return undefined;
  return po.seeds.indexOf(home) <= po.seeds.indexOf(away) ? 'home' : 'away';
}
