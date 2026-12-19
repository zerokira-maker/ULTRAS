/**
 * Football world generation: club states (from clubs.json), presidents,
 * coaches, key footballers, then the competitions of the first season.
 *
 * Uses its own RNG stream derived from the seed (not the main stream), so the
 * football world is a pure function of (seed, data, followed club, season):
 * a new game and a migrated old save with the same seed get the same world.
 */
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { hasClub, leagueDef, leagueIdOf, leaguesByTier } from './defs';
import { generateCoach, generateFootballer, generatePresident } from './people';
import { setupSeason } from './season';
import type { ClubState, FootballState } from './types';

/** Salt of the world-generation stream (a constant of the code, not a balance value). */
const WORLDGEN_SALT = 0x5eed_f007;

export function worldgenRng(seed: number): Rng {
  return Rng.fromSeed((seed ^ WORLDGEN_SALT) >>> 0);
}

/** Default followed club when none is chosen (old saves, tests): first top-tier club of clubs.json. */
export function defaultFollowedClubId(data: GameData): string {
  const top = leaguesByTier(data)[0]?.id;
  const club =
    data.world.clubs.clubs.find((c) => leagueIdOf(data, c.startLeagueId) === top) ??
    data.world.clubs.clubs[0];
  if (!club) throw new Error('No clubs in data');
  return club.id;
}

export function emptyFootballState(season: number): FootballState {
  return {
    season,
    leagues: [],
    cup: { cupId: '', rounds: [], winnerId: null, runnerUpId: null },
    playoffs: [],
    history: [],
  };
}

/**
 * Fills world.clubs, world.footballers, world.football and world.followedClubId
 * and sets up world.season's competitions. Throws on an unknown followed club.
 */
export function generateFootballWorld(world: World, data: GameData, followedClubId?: string): void {
  const followed = followedClubId ?? defaultFollowedClubId(data);
  if (!hasClub(data, followed)) throw new Error(`Unknown followed club ${followed}`);
  const rng = worldgenRng(world.seed);
  const squad = data.balance.football.squad;

  world.followedClubId = followed;
  world.clubs = {};
  world.footballers = {};
  world.football = emptyFootballState(world.season);

  for (const def of data.world.clubs.clubs) {
    const leagueId = leagueIdOf(data, def.startLeagueId) as string;
    const tier = leagueDef(data, leagueId).tier;
    const club: ClubState = {
      id: def.id,
      leagueId,
      poolId: leagueId === def.startLeagueId ? null : def.startLeagueId,
      strength: def.strength,
      president: generatePresident(world, data, rng),
      coach: generateCoach(world, data, rng, def.strength, world.date),
      footballerIds: [],
      objective: 'midTable',
      relationWithGroups: {},
      sanctions: [],
    };
    const count = rng.int(squad.keyFootballers.min, squad.keyFootballers.max);
    for (let i = 0; i < count; i++) {
      const position = squad.positions[i % squad.positions.length] ?? 'MF';
      const f = generateFootballer(world, data, rng, {
        clubId: def.id,
        clubStrength: def.strength,
        tier,
        position,
      });
      world.footballers[f.id] = f;
      club.footballerIds.push(f.id);
    }
    world.clubs[def.id] = club;
  }
  setupSeason(world, data, world.season, rng, true);
}
