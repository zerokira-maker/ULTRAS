import type { RawWorld, SaveMigration } from './types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v9 (M7) -> v10 (M7): who the protagonist's partner is and since when. Nothing could start a couple before,
 * so every older career goes on single: somebody can come along during the game (event partner-meet).
 * Pure and deterministic, no RNG.
 */
export const v9ToV10: SaveMigration = {
  from: 9,
  description: 'The partner of the protagonist',
  migrate(raw: RawWorld): RawWorld {
    const w = structuredClone(raw) as Loose;
    const life = w.members[w.protagonistId].personalLife;
    if (life.person === undefined) Object.assign(life, { partner: 'none', person: null, since: null });
    return w;
  },
};
