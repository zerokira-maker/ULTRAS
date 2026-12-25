/**
 * Save file format version. Bump it whenever World changes shape in a way old
 * saves do not satisfy, and add the matching migration in ./migrations.
 * (Unrelated to the Dexie/IndexedDB schema version in db.ts.)
 */
export const CURRENT_SAVE_VERSION = 11;

export const SAVE_FORMAT = 'ultras-save';
