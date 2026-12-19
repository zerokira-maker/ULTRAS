import type { RawWorld, SaveMigration } from './types';

/**
 * TEMPLATE, not registered. Copy it as `vN-to-vN+1.ts`, register it in
 * ./index.ts (MIGRATIONS) and bump CURRENT_SAVE_VERSION in ../version.ts.
 *
 * Typical case: a new World field or a new interrupt reason gets its default.
 * Exercised by tests/save.test.ts with a custom target version.
 */
export const exampleMigration: SaveMigration = {
  from: 1,
  description: 'Example: add a default for a new setting',
  migrate(world: RawWorld): RawWorld {
    const settings = (world.settings ?? {}) as Record<string, unknown>;
    return {
      ...world,
      settings: { ...settings, exampleFlag: settings.exampleFlag ?? false },
    };
  },
};
