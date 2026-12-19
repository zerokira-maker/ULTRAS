import { getGameData } from '@/data';
import { formatDate } from '@/core/date';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import { catchUpUntil } from '@/sim/football/day';
import { generateFootballWorld } from '@/sim/football/worldgen';
import type { RawWorld, SaveMigration } from './types';

/** Salt of the catch-up stream (independent from the main RNG, which is left untouched). */
const CATCH_UP_SALT = 0xca7c_0001;

/**
 * v1 (M0) -> v2 (M1): generates the football world from the save's seed
 * (same generator as a new game, default followed club), then plays every
 * match dated before the save's current date so the season is consistent.
 * Reads the static game data directly: migrations have no engine context.
 */
export const v1ToV2: SaveMigration = {
  from: 1,
  description: 'Generate the football world (clubs, footballers, competitions)',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const world = structuredClone(raw) as unknown as World;
    const today = world.date;
    // Generate as on the season's first day, then replay the days up to the save's date.
    const { seasonStart } = data.balance.time;
    world.date = formatDate({ year: world.season, month: seasonStart.month, day: seasonStart.day });
    // An M0 (v1) save has no followed club: nobody could choose one before M1, so the
    // default club is used (defaultFollowedClubId: first top-tier club of clubs.json).
    generateFootballWorld(world, data);
    catchUpUntil(world, data, today, Rng.fromSeed((world.seed ^ CATCH_UP_SALT) >>> 0));
    world.date = today;
    world.agenda = world.agenda.filter((e) => e.date >= today);
    return world as unknown as RawWorld;
  },
};
