/** Loose JSON object: migrations work on raw data, not on the current World type. */
export type RawWorld = Record<string, unknown>;

/**
 * Upgrades a raw world from version `from` to `from + 1`.
 * Must be pure and deterministic; never throw for valid old saves.
 */
export interface SaveMigration {
  from: number;
  description: string;
  migrate(world: RawWorld): RawWorld;
}
