import { getGameData, type GameData } from '@/data';
import type { SimSystem } from '@/core/system';

/** Real validated game data. */
export function realData(): GameData {
  return getGameData();
}

/** Deep copy of the real data with a mutation applied (for balance overrides). */
export function dataWith(mutate: (data: GameData) => void): GameData {
  const copy = structuredClone(getGameData());
  mutate(copy);
  return copy;
}

/**
 * Test-only system that consumes the RNG every day and writes the result into
 * the world, so determinism tests actually exercise the RNG state.
 */
export const rngNoiseSystem: SimSystem = {
  id: 'test.rngNoise',
  onDayEnd(ctx) {
    ctx.world.treasury += ctx.rng.int(-3, 5);
  },
};
