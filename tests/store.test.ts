import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createGameStore } from '@/ui/store/gameStore';
import { createSimService } from '@/worker/simService';
import { SaveStore } from '@/save/saveStore';
import { UltrasDb } from '@/save/db';
import { DataValidationError } from '@/data/loader';
import { realData } from './helpers';

describe('game store (zustand) over the sim service', () => {
  it('new game, continue, command, error key', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('store-test')),
    });
    const store = createGameStore(() => service);
    const { actions } = store.getState();

    await actions.continueGame();
    expect(store.getState().errorKey).toBe('error.noGame');

    await actions.newGame(4);
    expect(store.getState().snapshot?.date).toBe('2026-07-01');

    await actions.continueGame();
    // Stopped by something (monthly report, an event...), not by the safety cap.
    expect(store.getState().lastContinue?.stoppedBy.length).toBeGreaterThan(0);
    expect(store.getState().lastContinue?.stoppedBy).not.toContain('maxDays');
    expect(store.getState().snapshot?.date).not.toBe('2026-07-01');
    expect(store.getState().busy).toBe(false);

    const res = await actions.dispatch({ type: 'markMessageRead', messageId: 'missing' });
    expect(res.ok).toBe(false);
    expect(store.getState().errorKey).toBe('error.command.messageNotFound');
  });
});

describe('game store: match day', () => {
  // The C key, Space and Start of the controller all come through here.
  it('does not go on while the match of today is still to be played', async () => {
    const service = createSimService({ loadData: realData, store: new SaveStore(new UltrasDb('store-matchday')) });
    let calls = 0;
    let toPlay = true;
    const store = createGameStore(() => ({
      ...service,
      async newGame(seed, setup) {
        const snapshot = await service.newGame(seed, setup);
        return { ...snapshot, flags: { ...snapshot.flags, matchToPlay: toPlay } };
      },
      continue() {
        calls++;
        return service.continue();
      },
    }));
    const { actions } = store.getState();
    await actions.newGame(4);
    await actions.continueGame();
    expect(calls).toBe(0);
    expect(store.getState().snapshot?.date).toBe('2026-07-01');

    toPlay = false;
    await actions.newGame(4);
    await actions.continueGame();
    expect(calls).toBe(1);
  });
});

describe('game store: reading a message', () => {
  // A busy game drops Continue presses and greys the button out: reading must not do that.
  it('marks it read without making the game busy', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('store-test-read')),
    });
    const store = createGameStore(() => service);
    const { actions } = store.getState();
    await actions.newGame(4);
    const id = store.getState().snapshot!.inbox[0]!.id;

    let wentBusy = false;
    const unsubscribe = store.subscribe((s) => {
      if (s.busy) wentBusy = true;
    });
    await actions.markRead(id);
    unsubscribe();

    expect(store.getState().snapshot?.inbox.find((m) => m.id === id)?.read).toBe(true);
    expect(wentBusy).toBe(false);
  });
});

describe('game store: saves and data errors', () => {
  it('lists, deletes, exports and imports saves; maps data validation errors', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('store-test-saves')),
    });
    const store = createGameStore(() => service);
    const { actions } = store.getState();
    await actions.newGame(9);
    const slot = await actions.save(undefined, 'uno');
    expect(slot?.name).toBe('uno');
    expect((await actions.listSaves()).map((s) => s.name)).toContain('uno');

    const bytes = await actions.exportSave();
    expect(bytes).not.toBeNull();
    await actions.continueGame();
    const advanced = store.getState().snapshot?.date;
    expect(await actions.importSave(bytes as Uint8Array)).toBe(true);
    expect(store.getState().snapshot?.date).not.toBe(advanced);

    expect(await actions.importSave(new Uint8Array([1, 2, 3]))).toBe(false);
    expect(store.getState().errorKey).toBe('error.save.invalid');

    expect(await actions.deleteSave(slot?.id ?? '')).toBe(true);
    expect((await actions.listSaves()).map((s) => s.name)).not.toContain('uno');

    const broken = createGameStore(() =>
      createSimService({
        loadData: () => {
          throw new DataValidationError(['balance/time.json: bad']);
        },
        store: new SaveStore(new UltrasDb('store-test-broken')),
      }),
    );
    await broken.getState().actions.newGame(1);
    expect(broken.getState().errorKey).toBe('error.data');
  });
});
