/**
 * Save file format version. Bump it whenever World changes shape in a way the saves written so far
 * do not satisfy. While the game is in development there are no migrations: a save of another
 * version is refused (parseSaveFile). To put back before the public release: the chain of
 * migrations v1 -> v11 is in the history of the repository (src/save/migrations, commit 1b67bd8).
 * (Unrelated to the Dexie/IndexedDB schema version in db.ts.)
 */
export const CURRENT_SAVE_VERSION = 19;

/** Written by an older version of the game: it cannot be opened any more. */
export const isOldSave = ({ version }: { version: number }): boolean => version < CURRENT_SAVE_VERSION;

export const SAVE_FORMAT = 'ultras-save';
