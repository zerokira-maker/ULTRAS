/**
 * Game store (zustand): holds the latest Snapshot and wraps worker calls.
 * Screens read with `useGameStore(selector)` and act through `actions`.
 *
 * Pattern for new actions: call the client, then `set({ snapshot })` from the
 * result. Errors are stored as i18n keys in `errorKey`.
 * Built on a vanilla store so tests can run it in Node with the direct service.
 */
import { createStore, useStore } from 'zustand';
import { uiStore } from '../uiStore';
import { finaleWaits } from '../screens/ventures/logic';
import type { StopReason, RaisedInterrupt } from '@/core/interrupts';
import type { CommandResult } from '@/core/commands';
import type { Snapshot } from '@/core/snapshot';
import type { NewGameSetup } from '@/core/world';
import type { SimWorkerApi } from '@/worker/simService';
import type { SaveSlotMeta } from '@/save/db';
import { getSimClient } from '../sim/simClient';

export interface LastContinue {
  daysAdvanced: number;
  stoppedBy: StopReason[];
  interrupts: RaisedInterrupt[];
}

export interface GameActions {
  /** setup.followedClubId comes from the club choice (worker listClubs()). */
  newGame(seed: number, setup?: NewGameSetup): Promise<void>;
  continueGame(): Promise<void>;
  /** Sends a Command (see src/core/commands.ts). */
  dispatch(command: unknown): Promise<CommandResult>;
  /** Marks an inbox message as read in the background: never busy, never an error banner. */
  markRead(messageId: string): Promise<void>;
  refresh(): Promise<void>;
  save(slotId?: string, name?: string): Promise<SaveSlotMeta | null>;
  /** Saves in the autosave slot; null on error. */
  autosave(): Promise<SaveSlotMeta | null>;
  load(slotId: string): Promise<void>;
  listSaves(): Promise<SaveSlotMeta[]>;
  deleteSave(slotId: string): Promise<boolean>;
  /** Gzip bytes of the current game, or null on error. */
  exportSave(): Promise<Uint8Array | null>;
  /** Replaces the current game with the file content. */
  importSave(bytes: Uint8Array): Promise<boolean>;
  clearError(): void;
  /** Sets an i18n error key (errors raised in the UI layer). */
  setError(errorKey: string): void;
  dismissAutosaveWarning(): void;
  /** Repeats the last new-game / load / import that failed; with none, just clears the error. */
  retryLast(): Promise<void>;
}

export interface GameState {
  snapshot: Snapshot | null;
  /** Counts the games opened: what was seen in one (changes.ts, queries) means nothing in the next. */
  game: number;
  busy: boolean;
  lastContinue: LastContinue | null;
  /** i18n key of the last error, if any. */
  errorKey: string | null;
  /** True after a continue whose autosave failed (non-blocking warning). */
  autosaveFailed: boolean;
  actions: GameActions;
}

function toErrorKey(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  // Static game data failed zod validation inside the worker.
  if (message.startsWith('Invalid game data')) return 'error.data';
  return /^error\.[\w.]+$/.test(message) ? message : 'error.generic';
}

export function createGameStore(getClient: () => SimWorkerApi) {
  return createStore<GameState>()((set, get) => {
    let lastAttempt: (() => Promise<void>) | null = null;
    /** Runs a worker call with busy/error handling. */
    async function run<T>(fn: (client: SimWorkerApi) => Promise<T>): Promise<T | null> {
      set({ busy: true, errorKey: null });
      try {
        return await fn(getClient());
      } catch (err) {
        set({ errorKey: toErrorKey(err) });
        return null;
      } finally {
        set({ busy: false });
      }
    }

    return {
      snapshot: null,
      game: 0,
      busy: false,
      lastContinue: null,
      errorKey: null,
      autosaveFailed: false,
      actions: {
        async newGame(seed, setup) {
          lastAttempt = () => get().actions.newGame(seed, setup);
          const snapshot = await run((c) => c.newGame(seed, setup));
          if (snapshot) set({ snapshot, game: get().game + 1, lastContinue: null, autosaveFailed: false });
        },
        async continueGame() {
          // A choice is waiting: show it instead of asking the engine to go on.
          const waiting = get().snapshot?.blockedBy;
          if (waiting) {
            uiStore.getState().openMessage(waiting);
            return;
          }
          // Today's match is played or simulated by choice, never by going on.
          if (get().snapshot?.flags.matchToPlay && !get().snapshot?.venture?.holdsMatch) return;
          // The finale of his story is today: no day goes by before it is played, or given up there.
          if (finaleWaits(get().snapshot?.venture)) {
            uiStore.getState().setScreen('ventures');
            return;
          }
          const res = await run((c) => c.continue());
          if (res) {
            const { snapshot, daysAdvanced, stoppedBy, interrupts, autosaveFailed } = res;
            set({ snapshot, lastContinue: { daysAdvanced, stoppedBy, interrupts } });
            if (autosaveFailed) set({ autosaveFailed: true });
          }
        },
        async dispatch(command) {
          const res = await run((c) => c.dispatch(command));
          if (!res) return { ok: false, errorKey: 'error.generic' };
          set({ snapshot: res.snapshot });
          if (!res.result.ok) set({ errorKey: res.result.errorKey });
          return res.result;
        },
        async markRead(messageId) {
          // Outside run(): the worker answers calls in order, so a Continue pressed
          // meanwhile is still handled after this one.
          try {
            const res = await getClient().dispatch({ type: 'markMessageRead', messageId });
            set({ snapshot: res.snapshot });
          } catch {
            // Nothing to tell: the message just stays unread.
          }
        },
        async refresh() {
          const snapshot = await run((c) => c.getSnapshot());
          if (snapshot) set({ snapshot });
        },
        async save(slotId, name) {
          return run((c) => c.save(slotId, name));
        },
        async autosave() {
          return run((c) => c.autosave());
        },
        async load(slotId) {
          lastAttempt = () => get().actions.load(slotId);
          const snapshot = await run((c) => c.load(slotId));
          if (snapshot) set({ snapshot, game: get().game + 1, lastContinue: null });
        },
        async listSaves() {
          return (await run((c) => c.listSaves())) ?? [];
        },
        async deleteSave(slotId) {
          const done = await run(async (c) => {
            await c.deleteSave(slotId);
            return true;
          });
          return done === true;
        },
        async exportSave() {
          return run((c) => c.exportSave());
        },
        async importSave(bytes) {
          lastAttempt = () => get().actions.importSave(bytes).then(() => undefined);
          const snapshot = await run((c) => c.importSave(bytes));
          if (snapshot) set({ snapshot, game: get().game + 1, lastContinue: null });
          return snapshot !== null;
        },
        clearError() {
          set({ errorKey: null });
        },
        setError(errorKey) {
          set({ errorKey });
        },
        dismissAutosaveWarning() {
          set({ autosaveFailed: false });
        },
        async retryLast() {
          const attempt = lastAttempt;
          set({ errorKey: null });
          if (attempt) await attempt();
        },
      },
    };
  });
}

export const gameStore = createGameStore(getSimClient);

export function useGameStore<T>(selector: (state: GameState) => T): T {
  return useStore(gameStore, selector);
}

export function useGameActions(): GameActions {
  return useStore(gameStore, (s) => s.actions);
}
