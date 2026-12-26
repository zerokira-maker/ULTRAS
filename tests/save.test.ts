import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { UltrasDb } from '@/save/db';
import { AUTOSAVE_SLOT_ID, SaveStore } from '@/save/saveStore';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { exportSaveFile, gzipText, importSaveFile } from '@/save/exportImport';
import { CURRENT_SAVE_VERSION, isOldSave, SAVE_FORMAT } from '@/save/version';
import enJson from '@/i18n/en.json';
import itJson from '@/i18n/it.json';
import { createSimService } from '@/worker/simService';
import { dataWithContent, realData } from './helpers';

let dbCounter = 0;
function freshStore(): SaveStore {
  dbCounter += 1;
  let clock = 1_000;
  return new SaveStore(new UltrasDb(`ultras-test-${dbCounter}`), () => (clock += 1));
}

describe('SaveStore (IndexedDB)', () => {
  it('saves, lists, loads and deletes slots', async () => {
    const store = freshStore();
    const engine = GameEngine.newGame(5, realData());
    engine.continue();
    const hash = engine.stateHash();
    const firstDate = engine.world.date;

    await store.save('a', engine.exportWorld(), { name: 'First' });
    engine.continue();
    await store.save('b', engine.exportWorld());

    const list = await store.list();
    expect(list.map((s) => s.id)).toEqual(['b', 'a']);
    expect(list[1]).toMatchObject({ name: 'First', gameDate: firstDate, version: CURRENT_SAVE_VERSION });

    const loaded = GameEngine.fromWorld(await store.load('a'), realData());
    expect(loaded.stateHash()).toBe(hash);

    await store.delete('a');
    expect((await store.list()).map((s) => s.id)).toEqual(['b']);
    await expect(store.load('a')).rejects.toMatchObject({ errorKey: 'error.save.notFound' });
  });

  it('overwrites a slot on re-save', async () => {
    const store = freshStore();
    const engine = GameEngine.newGame(5, realData());
    await store.save('x', engine.exportWorld());
    engine.continue();
    await store.save('x', engine.exportWorld());
    expect(await store.list()).toHaveLength(1);
    expect((await store.load('x')).date).toBe(engine.world.date);
    expect(engine.world.date > '2026-07-01').toBe(true);
  });
});

describe('save version', () => {
  const file = () => createSaveFile(GameEngine.newGame(1, realData()).exportWorld());

  it('refuses every older version and says to start again', async () => {
    for (let version = 0; version < CURRENT_SAVE_VERSION; version++) {
      expect(isOldSave({ version })).toBe(true);
      expect(() => parseSaveFile({ ...file(), version }), `v${version}`).toThrow(
        expect.objectContaining({ errorKey: 'error.save.versionTooOld' }),
      );
    }
    for (const texts of [itJson, enJson]) expect(texts.error.save.versionTooOld).toMatch(/nuova|new/);
    // Also when nothing in it looks like a world of today.
    const old = await gzipText(JSON.stringify({ format: SAVE_FORMAT, version: 11, world: { date: '2027-01-01' } }));
    await expect(importSaveFile(old)).rejects.toMatchObject({ errorKey: 'error.save.versionTooOld' });
  });

  it('refuses a newer version', () => {
    expect(isOldSave(file())).toBe(false);
    expect(() => parseSaveFile({ ...file(), version: CURRENT_SAVE_VERSION + 1 })).toThrow(
      expect.objectContaining({ errorKey: 'error.save.versionTooNew' }),
    );
  });

  it('the service tells the reason and leaves the game in progress alone', async () => {
    const store = freshStore();
    const service = createSimService({ loadData: realData, store });
    await service.newGame(3);
    const before = await service.getSnapshot();
    const old = { ...file(), version: CURRENT_SAVE_VERSION - 1 };
    await expect(service.importSave(await gzipText(JSON.stringify(old)))).rejects.toThrow('error.save.versionTooOld');
    // As a slot written by the version before.
    const db = new UltrasDb(`ultras-test-${dbCounter}`);
    await db.saves.put({ id: 'old', file: old });
    await expect(service.load('old')).rejects.toThrow('error.save.versionTooOld');
    expect(await service.getSnapshot()).toEqual(before);
  });

  it('rejects invalid or corrupted saves', () => {
    expect(() => parseSaveFile({ hello: 1 })).toThrow();
    const world = GameEngine.newGame(1, realData()).exportWorld();
    const broken = JSON.parse(JSON.stringify(createSaveFile(world)));
    broken.world.date = '2026-13-45';
    expect(() => parseSaveFile(broken)).toThrow(/Corrupted/);
  });
});

describe('export / import', () => {
  it('round-trips a gzip export', async () => {
    const engine = GameEngine.newGame(77, realData());
    engine.continue();
    const bytes = await exportSaveFile(createSaveFile(engine.exportWorld()));
    expect(bytes[0]).toBe(0x1f);
    expect(bytes[1]).toBe(0x8b);
    const file = await importSaveFile(bytes);
    expect(GameEngine.fromWorld(file.world, realData()).stateHash()).toBe(engine.stateHash());
  });

  it('accepts plain JSON and rejects garbage', async () => {
    const engine = GameEngine.newGame(77, realData());
    const json = new TextEncoder().encode(JSON.stringify(createSaveFile(engine.exportWorld())));
    expect((await importSaveFile(json)).world.seed).toBe(77);
    await expect(importSaveFile(new TextEncoder().encode('not json'))).rejects.toMatchObject({
      errorKey: 'error.save.invalid',
    });
    await expect(importSaveFile(await gzipText('{"format":"other"}'))).rejects.toThrow();
  });
});

describe('sim service (worker logic)', () => {
  it('runs a full game session: new, continue, autosave, save, load, export, import', async () => {
    const store = freshStore();
    const service = createSimService({ loadData: () => dataWithContent([]), store, newSlotId: () => 'slot-1' });

    await expect(service.continue()).rejects.toThrow('error.noGame');
    expect(await service.getSnapshot()).toBeNull();

    await service.newGame(9);
    let res = await service.continue();
    while (res.snapshot.date < '2026-08-01') res = await service.continue(); // first month closed
    expect(res.autosaveDue).toBe(true);
    expect((await store.list()).map((s) => s.id)).toContain(AUTOSAVE_SLOT_ID);

    const meta = await service.save(undefined, 'My career');
    expect(meta).toMatchObject({ id: 'slot-1', name: 'My career' });
    const savedDate = res.snapshot.date;

    await service.continue();
    expect((await service.load('slot-1')).date).toBe(savedDate);

    const bytes = await service.exportSave();
    await service.newGame(10);
    const imported = await service.importSave(bytes);
    expect(imported.seed).toBe(9);
    expect(imported.date).toBe(savedDate);

    await expect(service.load('missing')).rejects.toThrow('error.save.notFound');
    const d = await service.dispatch({ type: 'markMessageRead', messageId: imported.inbox[0]?.id });
    expect(d.result.ok).toBe(true);
    expect(d.snapshot.unreadCount).toBe(imported.unreadCount - 1);

    await service.deleteSave('slot-1');
    expect((await service.listSaves()).map((s) => s.id)).toEqual([AUTOSAVE_SLOT_ID]);
  });
});
