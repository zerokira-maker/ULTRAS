import { CURRENT_SAVE_VERSION } from '../version';
import type { RawWorld, SaveMigration } from './types';
import { v1ToV2 } from './v1-to-v2';
import { v2ToV3 } from './v2-to-v3';
import { v3ToV4 } from './v3-to-v4';
import { v4ToV5 } from './v4-to-v5';
import { v5ToV6 } from './v5-to-v6';
import { v6ToV7 } from './v6-to-v7';
import { v7ToV8 } from './v7-to-v8';
import { v8ToV9 } from './v8-to-v9';
import { v9ToV10 } from './v9-to-v10';
import { v10ToV11 } from './v10-to-v11';

export type { RawWorld, SaveMigration } from './types';

/** Registered migrations, one per version step (from -> from + 1). Keep sorted. */
export const MIGRATIONS: readonly SaveMigration[] = [
  v1ToV2,
  v2ToV3,
  v3ToV4,
  v4ToV5,
  v5ToV6,
  v6ToV7,
  v7ToV8,
  v8ToV9,
  v9ToV10,
  v10ToV11,
];

export class SaveVersionError extends Error {
  constructor(
    public readonly errorKey: 'error.save.versionTooNew' | 'error.save.migrationMissing',
    message: string,
  ) {
    super(message);
    this.name = 'SaveVersionError';
  }
}

/** Applies migrations in sequence from `version` up to `target`. */
export function migrateWorld(
  world: RawWorld,
  version: number,
  migrations: readonly SaveMigration[] = MIGRATIONS,
  target: number = CURRENT_SAVE_VERSION,
): RawWorld {
  if (version > target) {
    throw new SaveVersionError('error.save.versionTooNew', `Save version ${version} > supported ${target}`);
  }
  let current = world;
  for (let v = version; v < target; v++) {
    const step = migrations.find((m) => m.from === v);
    if (!step) throw new SaveVersionError('error.save.migrationMissing', `No migration from v${v}`);
    current = step.migrate(current);
  }
  return current;
}
