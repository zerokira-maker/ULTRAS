/**
 * IndexedDB via Dexie. Runs inside the simulation worker.
 * `slots` holds light metadata (fast listing), `saves` the full save file.
 * The Dexie schema version below is the database layout, not the save format
 * version (see version.ts).
 */
import Dexie, { type Table } from 'dexie';
import type { SaveFile } from './saveFile';

export interface SaveSlotMeta {
  id: string;
  name: string;
  /** Real-world timestamp (ms). Allowed here: persistence is outside the simulation. */
  savedAt: number;
  gameDate: string;
  season: number;
  version: number;
  autosave: boolean;
}

export interface SaveRecord {
  id: string;
  file: SaveFile;
}

export class UltrasDb extends Dexie {
  slots!: Table<SaveSlotMeta, string>;
  saves!: Table<SaveRecord, string>;

  constructor(name = 'ultras') {
    super(name);
    this.version(1).stores({
      slots: 'id, savedAt',
      saves: 'id',
    });
  }
}
