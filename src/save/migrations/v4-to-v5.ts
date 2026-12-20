import type { RawWorld, SaveMigration } from './types';

/**
 * v4 (M3) -> v5 (M4a): world.liveMatch (null: no match in progress) and
 * world.matchReports (keeps reports already written while older migrations
 * replayed matches with current code). Pure, no RNG.
 */
export const v4ToV5: SaveMigration = {
  from: 4,
  description: 'Live match state and followed-club match reports',
  migrate(raw: RawWorld): RawWorld {
    const w = structuredClone(raw);
    w.liveMatch ??= null;
    w.matchReports ??= [];
    // Reports predating the field: no retroactive news.
    for (const r of w.matchReports as { newsPublished?: boolean }[]) r.newsPublished ??= true;
    return w;
  },
};
