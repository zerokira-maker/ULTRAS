/** Read access to static football data (leagues.json, clubs.json) with cached lookups. */
import type { GameData } from '@/data/loader';
import type { ClubDef, League, LeaguePool } from '@/data/schemas/world';

interface Index {
  clubs: Map<string, ClubDef>;
  leagues: Map<string, League>;
  /** pool id -> [league, pool] */
  pools: Map<string, [League, LeaguePool]>;
  byTier: League[];
}

const cache = new WeakMap<GameData, Index>();

function index(data: GameData): Index {
  let idx = cache.get(data);
  if (!idx) {
    const leagues = data.world.leagues.leagues;
    idx = {
      clubs: new Map(data.world.clubs.clubs.map((c) => [c.id, c])),
      leagues: new Map(leagues.map((l) => [l.id, l])),
      pools: new Map(
        leagues.flatMap((l) => l.pools.map((p) => [p.id, [l, p]] as [string, [League, LeaguePool]])),
      ),
      byTier: [...leagues].sort((a, b) => a.tier - b.tier),
    };
    cache.set(data, idx);
  }
  return idx;
}

export function clubDef(data: GameData, id: string): ClubDef {
  const def = index(data).clubs.get(id);
  if (!def) throw new Error(`Unknown club ${id}`);
  return def;
}

export function hasClub(data: GameData, id: string): boolean {
  return index(data).clubs.has(id);
}

export function leagueDef(data: GameData, id: string): League {
  const def = index(data).leagues.get(id);
  if (!def) throw new Error(`Unknown league ${id}`);
  return def;
}

export function poolDef(data: GameData, poolId: string): LeaguePool {
  const entry = index(data).pools.get(poolId);
  if (!entry) throw new Error(`Unknown pool ${poolId}`);
  return entry[1];
}

/** League id for a league or pool id, or null. */
export function leagueIdOf(data: GameData, leagueOrPoolId: string): string | null {
  const idx = index(data);
  if (idx.leagues.has(leagueOrPoolId)) return leagueOrPoolId;
  return idx.pools.get(leagueOrPoolId)?.[0].id ?? null;
}

/** Leagues sorted by tier (index 0 = top tier). */
export function leaguesByTier(data: GameData): League[] {
  return index(data).byTier;
}

/** 3-letter short name: data value or derived from the main word of the name. */
export function clubShortName(def: ClubDef): string {
  if (def.shortName) return def.shortName;
  const words = def.name.split(/\s+/).filter((w) => w.length > 2 && w !== w.toUpperCase());
  const main = words[0] ?? def.name;
  return main.slice(0, 3).toUpperCase();
}
