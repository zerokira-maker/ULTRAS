import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { UltrasDb } from '@/save/db';
import { SaveStore } from '@/save/saveStore';
import { createSimService } from '@/worker/simService';
import { realData } from './helpers';

/** SaveStore whose autosave always rejects (disk full, quota, blocked DB...). */
class FailingAutosaveStore extends SaveStore {
  override async autosave(): Promise<never> {
    throw new Error('quota exceeded');
  }
}

describe('sim service continue()', () => {
  it('returns the advanced snapshot and flags autosaveFailed when the autosave throws', async () => {
    const service = createSimService({
      loadData: realData,
      store: new FailingAutosaveStore(new UltrasDb('sim-service-failing-autosave')),
    });
    await service.newGame(1);
    const res = await service.continue();
    expect(res.autosaveDue).toBe(true);
    expect(res.autosaveFailed).toBe(true);
    expect(res.snapshot.date).toBe('2026-08-01');
    expect((await service.getSnapshot())?.date).toBe('2026-08-01');
  });

  it('autosaveFailed is false when the autosave succeeds or is not due', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('sim-service-ok-autosave')),
    });
    await service.newGame(1);
    const first = await service.continue();
    expect(first.autosaveDue).toBe(true);
    expect(first.autosaveFailed).toBe(false);
    await service.dispatch({ type: 'updateSettings', settings: { autosave: 'off' } });
    const second = await service.continue();
    expect(second.autosaveDue).toBe(false);
    expect(second.autosaveFailed).toBe(false);
  });
});
