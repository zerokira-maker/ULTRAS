/** Save slots: list, save, load, delete, autosave. */
import type { World } from '@/core/world';
import { UltrasDb, type SaveSlotMeta } from './db';
import { createSaveFile, parseSaveFile, SaveFormatError } from './saveFile';

export const AUTOSAVE_SLOT_ID = 'autosave';

export interface SaveOptions {
  name?: string;
  autosave?: boolean;
}

export class SaveStore {
  constructor(
    private readonly db: UltrasDb = new UltrasDb(),
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Most recent first. */
  async list(): Promise<SaveSlotMeta[]> {
    return this.db.slots.orderBy('savedAt').reverse().toArray();
  }

  async save(slotId: string, world: World, options: SaveOptions = {}): Promise<SaveSlotMeta> {
    const file = createSaveFile(world);
    const meta: SaveSlotMeta = {
      id: slotId,
      name: options.name ?? slotId,
      savedAt: this.now(),
      gameDate: world.date,
      season: world.season,
      version: file.version,
      autosave: options.autosave ?? false,
    };
    await this.db.transaction('rw', this.db.slots, this.db.saves, async () => {
      await this.db.saves.put({ id: slotId, file });
      await this.db.slots.put(meta);
    });
    return meta;
  }

  async autosave(world: World): Promise<SaveSlotMeta> {
    return this.save(AUTOSAVE_SLOT_ID, world, { name: AUTOSAVE_SLOT_ID, autosave: true });
  }

  /** Returns a migrated, validated world. Throws SaveFormatError('error.save.notFound') if missing. */
  async load(slotId: string): Promise<World> {
    const record = await this.db.saves.get(slotId);
    if (!record) throw new SaveFormatError('error.save.notFound', `No save in slot ${slotId}`);
    return parseSaveFile(record.file).world;
  }

  async delete(slotId: string): Promise<void> {
    await this.db.transaction('rw', this.db.slots, this.db.saves, async () => {
      await this.db.saves.delete(slotId);
      await this.db.slots.delete(slotId);
    });
  }
}
