import type { RawWorld, SaveMigration } from './types';

/**
 * v5 (M4a) -> v6 (M4b): world.matchdayPlans (match plans, empty: nothing planned)
 * and world.chantKnowledge (empty: every chant starts at its initialKnowledge).
 * A live match saved before the curva panel has no `panel` (the panel is then
 * simply unavailable for that match). Pure, no RNG.
 */
export const v5ToV6: SaveMigration = {
  from: 5,
  description: 'Match plans and chant knowledge',
  migrate(raw: RawWorld): RawWorld {
    const w = structuredClone(raw);
    w.matchdayPlans ??= {};
    w.chantKnowledge ??= {};
    return w;
  },
};
