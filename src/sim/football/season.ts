/**
 * Season lifecycle.
 *
 * setupSeason(): pools (geographic regroup), fixtures and dates, cup plan and
 *   first draw, club objectives, agenda of the followed club.
 * closeSeason(): finishes leftovers, archives final tables, promotions and
 *   relegations, coach sackings, strength evolution, footballers' aging and
 *   turnover, then sets up the next season.
 */
import { addDays } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { League } from '@/data/schemas/world';
import { evaluateCoaches, expectedRanks, type CoachChange } from './coach';
import { drawCupRound, planCup } from './cup';
import { catchUpUntil } from './day';
import { clubDef, leagueDef, leaguesByTier } from './defs';
import { doubleRoundRobin, pickKickoff, planLeagueDates } from './fixtures';
import { clamp, normal, round1 } from './math';
import { generateFootballer } from './people';
import { addFollowedMatchToAgenda, makeMatch } from './state';
import { computeStandings, standingsSalt, toFinalRow, type StandingRow } from './standings';
import type { ClubMove, ClubObjective, LeagueSeason, LeagueTable, SeasonArchive } from './types';

/* ------------------------------------------------------------------- pools */

/** Geographic sort key: area order first, then north-west to south-east. */
export function geoKey(data: GameData, clubId: string): number {
  const def = clubDef(data, clubId);
  const geo = data.balance.football.poolGeography;
  return (geo.areaOrder[def.area] ?? 0) * 1000 + (geo.latOrigin - def.lat) + geo.lonWeight * def.lon;
}

/** Splits clubs into the league's pools by geography (contiguous chunks of the sorted list). */
export function regroupPools(
  data: GameData,
  league: League,
  clubIds: readonly string[],
): Map<string, string[]> {
  const sorted = clubIds.slice().sort((a, b) => geoKey(data, a) - geoKey(data, b) || (a < b ? -1 : 1));
  const out = new Map<string, string[]>();
  let cursor = 0;
  for (const pool of league.pools) {
    out.set(pool.id, sorted.slice(cursor, cursor + pool.teamCount));
    cursor += pool.teamCount;
  }
  return out;
}

/**
 * Pool of every club of a league. First season: keep the pools given by the data
 * if complete. Later seasons: regroup by geography if the league says so,
 * otherwise keep pools and put newcomers (poolId null) in the free places.
 */
function assignPools(
  world: World,
  data: GameData,
  league: League,
  initial: boolean,
): Map<string | null, string[]> {
  const clubIds = Object.values(world.clubs)
    .filter((c) => c.leagueId === league.id)
    .map((c) => c.id)
    .sort();
  if (league.pools.length === 0) return new Map([[null, clubIds]]);
  const poolOf = (id: string) => world.clubs[id]?.poolId ?? null;
  let pools: Map<string, string[]>;
  if (initial ? clubIds.some((id) => poolOf(id) === null) : league.rules.regroupPoolsByArea) {
    pools = regroupPools(data, league, clubIds);
  } else {
    pools = new Map(league.pools.map((p) => [p.id, clubIds.filter((id) => poolOf(id) === p.id)]));
    const newcomers = clubIds
      .filter((id) => poolOf(id) === null)
      .sort((a, b) => geoKey(data, a) - geoKey(data, b) || (a < b ? -1 : 1));
    for (const pool of league.pools) {
      const ids = pools.get(pool.id) as string[];
      while (ids.length < pool.teamCount && newcomers.length > 0) ids.push(newcomers.shift() as string);
    }
  }
  for (const [poolId, ids] of pools) {
    for (const id of ids) {
      const club = world.clubs[id];
      if (club) club.poolId = poolId;
    }
  }
  return pools;
}

/* ------------------------------------------------------------------ setup */

function buildTable(
  data: GameData,
  rng: Rng,
  season: number,
  league: League,
  poolId: string | null,
  clubIds: string[],
  reserved: ReadonlySet<string>,
): LeagueTable {
  const id = poolId ?? league.id;
  const pairings = doubleRoundRobin(rng.shuffle(clubIds));
  const dates = planLeagueDates(data, season, league.tier, pairings.length, reserved);
  return {
    id,
    leagueId: league.id,
    poolId,
    clubIds: clubIds.slice(),
    rounds: pairings.map((pairs, r) => {
      const date = dates[r] as string;
      return {
        n: r + 1,
        date,
        matches: pairs.map(([home, away], i) =>
          makeMatch(`${season}-${id}-r${r + 1}-m${i + 1}`, date, pickKickoff(data, rng, date), home, away),
        ),
      };
    }),
  };
}

/** Objective from the expected rank in the club's table (balance objectives). */
export function objectiveFor(
  league: League,
  tableSize: number,
  expectedRank: number,
  data: GameData,
): ClubObjective {
  const o = data.balance.football.objectives;
  const promo = league.rules.promotion;
  const relegates = league.rules.relegation.direct > 0;
  if (promo.directPerPool === 0 && !promo.playoff) {
    if (expectedRank <= o.titleMaxRank) return 'title';
    if (expectedRank <= o.europeMaxRank) return 'europe';
  } else {
    if (expectedRank <= promo.directPerPool) return 'promotion';
    if (promo.playoff && expectedRank <= promo.playoff.toPosition) return 'playoff';
  }
  if (relegates && expectedRank > tableSize - o.survivalFromBottom) return 'survival';
  return 'midTable';
}

/** Creates all competitions of `season` from the clubs' current leagues. */
export function setupSeason(world: World, data: GameData, season: number, rng: Rng, initial = false): void {
  const football = world.football;
  football.season = season;
  football.playoffs = [];
  football.cup = planCup(world, data, season);
  const reserved = new Set(football.cup.rounds.map((r) => r.date));

  football.leagues = leaguesByTier(data).map((league): LeagueSeason => {
    const pools = assignPools(world, data, league, initial);
    const tables = [...pools].map(([poolId, ids]) =>
      buildTable(data, rng, season, league, poolId, ids, reserved),
    );
    for (const table of tables) {
      const expected = expectedRanks(world, table.clubIds);
      for (const id of table.clubIds) {
        const club = world.clubs[id];
        if (club) club.objective = objectiveFor(league, table.clubIds.length, expected.get(id) ?? 1, data);
      }
    }
    return { leagueId: league.id, tables };
  });

  for (const f of Object.values(world.footballers)) f.season = { apps: 0, goals: 0 };

  for (const league of football.leagues) {
    for (const table of league.tables) {
      for (const round of table.rounds) {
        for (const m of round.matches) addFollowedMatchToAgenda(world, data, m, 'league', league.leagueId);
      }
    }
  }
  drawCupRound(world, data, 0, rng);
}

/* ------------------------------------------------------------------ close */

export interface SeasonCloseSummary {
  archive: SeasonArchive;
  coachChanges: CoachChange[];
  retired: number;
  departed: number;
}

function finalStandings(world: World, data: GameData): Map<string, StandingRow[]> {
  const out = new Map<string, StandingRow[]>();
  for (const table of world.football.leagues.flatMap((l) => l.tables)) {
    out.set(
      table.id,
      computeStandings(
        table,
        data.balance.football,
        standingsSalt(world.seed, world.football.season, table.id),
      ),
    );
  }
  return out;
}

/** Promotions and relegations from final tables and playoff winners. Does not move clubs. */
export function computeMoves(
  world: World,
  data: GameData,
  standings: Map<string, StandingRow[]>,
): {
  promoted: ClubMove[];
  relegated: ClubMove[];
} {
  const byTier = leaguesByTier(data);
  const promoted: ClubMove[] = [];
  const relegated: ClubMove[] = [];
  byTier.forEach((league, i) => {
    const season = world.football.leagues.find((l) => l.leagueId === league.id);
    if (!season) return;
    const upper = byTier[i - 1];
    const lower = byTier[i + 1];
    for (const table of season.tables) {
      const rows = standings.get(table.id) ?? [];
      if (upper) {
        for (const r of rows.slice(0, league.rules.promotion.directPerPool)) {
          promoted.push({ clubId: r.clubId, from: league.id, to: upper.id, via: 'direct' });
        }
      }
      if (lower && league.rules.relegation.direct > 0) {
        for (const r of rows.slice(rows.length - league.rules.relegation.direct)) {
          relegated.push({ clubId: r.clubId, from: league.id, to: lower.id, via: 'direct' });
        }
      }
    }
    const po = world.football.playoffs.find((p) => p.leagueId === league.id);
    if (upper && po) {
      for (const id of po.winnerIds)
        promoted.push({ clubId: id, from: league.id, to: upper.id, via: 'playoff' });
    }
  });
  return { promoted, relegated };
}

/** Strength drift: regression to the new tier target, footballers' pull, noise, move bonus. */
function evolveStrengths(
  world: World,
  data: GameData,
  rng: Rng,
  moves: { promoted: ClubMove[]; relegated: ClubMove[] },
) {
  const evo = data.balance.football.seasonEvolution;
  const bonus = data.balance.football.squad.keyRatingBonus;
  const up = new Set(moves.promoted.map((m) => m.clubId));
  const down = new Set(moves.relegated.map((m) => m.clubId));
  for (const club of Object.values(world.clubs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const tier = leagueDef(data, club.leagueId).tier;
    const target = evo.tierTargetStrength[tier - 1] ?? evo.tierTargetStrength.at(-1) ?? club.strength;
    const ratings = club.footballerIds.map((id) => world.footballers[id]?.rating ?? club.strength + bonus);
    const avg =
      ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length - bonus : club.strength;
    let s = club.strength;
    s += evo.regression * (target - s);
    s += evo.footballerInfluence * (avg - s);
    s += normal(rng, 0, evo.noise);
    if (up.has(club.id)) s += evo.promotedBoost;
    if (down.has(club.id)) s += evo.relegatedPenalty;
    club.strength = round1(clamp(s, evo.min, evo.max));
  }
}

/** Aging, development, retirements and departures; leavers are replaced (same position). */
function turnOverFootballers(world: World, data: GameData, rng: Rng): { retired: number; departed: number } {
  const squad = data.balance.football.squad;
  const dev = squad.development;
  let retired = 0;
  let departed = 0;
  for (const club of Object.values(world.clubs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    club.president.age += 1;
    club.coach.age += 1;
    const tier = leagueDef(data, club.leagueId).tier;
    club.footballerIds = club.footballerIds.map((id) => {
      const f = world.footballers[id];
      if (!f) return id;
      f.age += 1;
      let delta = normal(rng, 0, dev.noise);
      if (f.age <= dev.peakAge) delta += dev.growthPerYear;
      else if (f.age >= dev.declineAge) delta -= dev.declinePerYear;
      f.rating = Math.round(clamp(f.rating + delta, squad.ratingRange.min, squad.ratingRange.max));
      const retires =
        f.age >= squad.retirement.maxAge ||
        (f.age >= squad.retirement.fromAge && rng.chance(squad.retirement.chancePerYear));
      const leaves = !retires && rng.chance(squad.departureChance);
      if (!retires && !leaves) return id;
      if (retires) retired += 1;
      else departed += 1;
      delete world.footballers[id];
      const repl = generateFootballer(world, data, rng, {
        clubId: club.id,
        clubStrength: club.strength,
        tier,
        position: f.position,
        young: retires,
      });
      world.footballers[repl.id] = repl;
      return repl.id;
    });
  }
  return { retired, departed };
}

/** Closes the current season and sets up the next. Call on the season's last day. */
export function closeSeason(world: World, data: GameData, rng: Rng): SeasonCloseSummary {
  // Safety: nothing should be left, but a broken calendar must never block the season change.
  catchUpUntil(world, data, addDays(world.date, data.balance.football.calendar.closeCatchUpDays), rng);

  const football = world.football;
  const standings = finalStandings(world, data);
  const moves = computeMoves(world, data, standings);
  const archive: SeasonArchive = {
    season: football.season,
    tables: football.leagues.flatMap((l) =>
      l.tables.map((t) => ({
        leagueId: l.leagueId,
        poolId: t.poolId,
        rows: (standings.get(t.id) ?? []).map(toFinalRow),
      })),
    ),
    cupWinnerId: football.cup.winnerId,
    cupRunnerUpId: football.cup.runnerUpId,
    promoted: moves.promoted,
    relegated: moves.relegated,
  };

  const rule = { ...data.balance.football.coachSacking.seasonEnd };
  const coachChanges: CoachChange[] = [];
  for (const table of football.leagues.flatMap((l) => l.tables)) {
    coachChanges.push(...evaluateCoaches(world, data, rng, table, standings.get(table.id) ?? [], rule));
  }

  for (const m of [...moves.promoted, ...moves.relegated]) {
    const club = world.clubs[m.clubId];
    if (club) {
      club.leagueId = m.to;
      club.poolId = null;
    }
  }
  evolveStrengths(world, data, rng, moves);
  const turnover = turnOverFootballers(world, data, rng);
  football.history.push(archive);
  setupSeason(world, data, football.season + 1, rng);
  return { archive, coachChanges, ...turnover };
}
