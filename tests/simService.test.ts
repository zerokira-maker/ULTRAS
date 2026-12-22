import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { UltrasDb } from '@/save/db';
import { SaveStore } from '@/save/saveStore';
import { createSimService } from '@/worker/simService';
import { dataWithContent } from './helpers';

/** No events or tasks: nothing waits for a choice, Continue just moves on. */
const quietData = () => dataWithContent([]);

/** SaveStore whose autosave always rejects (disk full, quota, blocked DB...). */
class FailingAutosaveStore extends SaveStore {
  override async autosave(): Promise<never> {
    throw new Error('quota exceeded');
  }
}

describe('sim service continue()', () => {
  it('returns the advanced snapshot and flags autosaveFailed when the autosave throws', async () => {
    const service = createSimService({
      loadData: quietData,
      store: new FailingAutosaveStore(new UltrasDb('sim-service-failing-autosave')),
    });
    await service.newGame(1);
    // Events may stop earlier: continue until the first month is closed (autosave due).
    let res = await service.continue();
    while (res.snapshot.date < '2026-08-01') res = await service.continue();
    expect(res.autosaveDue).toBe(true);
    expect(res.autosaveFailed).toBe(true);
    expect(res.snapshot.date).toBe('2026-08-01');
    expect((await service.getSnapshot())?.date).toBe('2026-08-01');
  });

  it('autosaveFailed is false when the autosave succeeds or is not due', async () => {
    const service = createSimService({
      loadData: quietData,
      store: new SaveStore(new UltrasDb('sim-service-ok-autosave')),
    });
    await service.newGame(1);
    let first = await service.continue();
    while (first.snapshot.date < '2026-08-01') first = await service.continue();
    expect(first.autosaveDue).toBe(true);
    expect(first.autosaveFailed).toBe(false);
    await service.dispatch({ type: 'updateSettings', settings: { autosave: 'off' } });
    const second = await service.continue();
    expect(second.autosaveDue).toBe(false);
    expect(second.autosaveFailed).toBe(false);
  });
});
