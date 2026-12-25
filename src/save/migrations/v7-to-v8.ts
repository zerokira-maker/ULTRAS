import type { World } from '@/core/world';
import { getGameData } from '@/data';
import { outletFor } from '@/sim/media/desk';
import { createMedia } from '@/sim/media/state';
import type { RawWorld, SaveMigration } from './types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v7 (M5) -> v8 (M7): every news item has an outlet (the desk of the game picks it, from the id of the
 * news) and a tone (null: nobody weighed the old ones, and the image has already moved); world.media
 * with the pages of the groups of the followed curva, as followed as groups like them.
 * Pure and deterministic, no RNG.
 */
export const v7ToV8: SaveMigration = {
  from: 7,
  description: 'Outlet and tone of the news, pages of the groups',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const w = structuredClone(raw) as Loose;
    for (const n of (w.news ?? []) as Loose[]) {
      const {
        id,
        bodyKey,
        scope = 'local',
      } = n as { id: string; bodyKey: string; scope?: 'local' | 'national' };
      n.outletId ??= outletFor(data, w.seed as number, { id, bodyKey, scope }).id;
      n.tone ??= null;
    }
    w.media ??= createMedia(w as unknown as World, data);
    return w;
  },
};
