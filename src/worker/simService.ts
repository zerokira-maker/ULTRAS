/**
 * Simulation service: everything the UI can ask the worker. Pure logic over
 * GameEngine + SaveStore, so it runs in Node tests (fake-indexeddb) as well as
 * in the worker (sim.worker.ts only exposes it through Comlink).
 *
 * Errors are thrown as SimServiceError whose message is an i18n key
 * (Comlink forwards it to the UI as a rejected promise).
 *
 * Extending: add query methods returning small view models for new screens
 * (e.g. getStandings(), getMember(id)); never return the full World.
 */
import { GameEngine, type ContinueResult } from '@/core/engine';
import type { CommandResult } from '@/core/commands';
import type { Snapshot } from '@/core/snapshot';
import type { GameData } from '@/data/loader';
import type { SaveSlotMeta } from '@/save/db';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import type { SaveStore } from '@/save/saveStore';

export class SimServiceError extends Error {
  constructor(errorKey: string) {
    super(errorKey);
    this.name = 'SimServiceError';
  }
}

/** Re-throws errors carrying an `errorKey` (save/data errors) as SimServiceError(errorKey). */
async function withErrorKey<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const key = (err as { errorKey?: unknown }).errorKey;
    if (typeof key === 'string') throw new SimServiceError(key);
    throw err;
  }
}

export interface DispatchResult {
  result: CommandResult;
  snapshot: Snapshot;
}

/**
 * Engine ContinueResult plus the outcome of the worker-side autosave.
 * The engine has already advanced when the autosave runs, so an autosave
 * failure never rejects continue(): the UI still gets the new snapshot.
 */
export interface WorkerContinueResult extends ContinueResult {
  /** True if autosaveDue was set and the autosave write failed. */
  autosaveFailed: boolean;
}

/** All methods are async so the Comlink remote and the direct service share this type. */
export interface SimWorkerApi {
  newGame(seed: number): Promise<Snapshot>;
  continue(): Promise<WorkerContinueResult>;
  /** `command` is validated with zod inside the engine (Command type in core/commands.ts). */
  dispatch(command: unknown): Promise<DispatchResult>;
  getSnapshot(): Promise<Snapshot | null>;
  listSaves(): Promise<SaveSlotMeta[]>;
  /** Saves the current game. Without slotId a new slot is created. */
  save(slotId?: string, name?: string): Promise<SaveSlotMeta>;
  load(slotId: string): Promise<Snapshot>;
  deleteSave(slotId: string): Promise<void>;
  /** Gzip-compressed JSON of the current game, ready to download. */
  exportSave(): Promise<Uint8Array>;
  /** Accepts gzip or plain JSON; replaces the current game. */
  importSave(bytes: Uint8Array): Promise<Snapshot>;
}

export interface SimServiceDeps {
  /** Validated game data provider (throws DataValidationError on bad data). */
  loadData: () => GameData;
  store: SaveStore;
  /** New slot id generator (outside the simulation, so randomness is fine). */
  newSlotId?: () => string;
}

export function createSimService(deps: SimServiceDeps): SimWorkerApi {
  let engine: GameEngine | null = null;
  const newSlotId = deps.newSlotId ?? (() => `slot-${crypto.randomUUID()}`);

  const requireEngine = (): GameEngine => {
    if (!engine) throw new SimServiceError('error.noGame');
    return engine;
  };

  return {
    async newGame(seed) {
      engine = GameEngine.newGame(seed, deps.loadData());
      return engine.getSnapshot();
    },

    async continue() {
      const current = requireEngine();
      const result = current.continue();
      let autosaveFailed = false;
      if (result.autosaveDue) {
        try {
          await deps.store.autosave(current.exportWorld());
        } catch {
          autosaveFailed = true;
        }
      }
      return { ...result, autosaveFailed };
    },

    async dispatch(command) {
      const current = requireEngine();
      const result = current.dispatch(command);
      return { result, snapshot: current.getSnapshot() };
    },

    async getSnapshot() {
      return engine ? engine.getSnapshot() : null;
    },

    async listSaves() {
      return deps.store.list();
    },

    async save(slotId, name) {
      const world = requireEngine().exportWorld();
      return deps.store.save(slotId ?? newSlotId(), world, name === undefined ? {} : { name });
    },

    async load(slotId) {
      const world = await withErrorKey(() => deps.store.load(slotId));
      engine = GameEngine.fromWorld(world, deps.loadData());
      return engine.getSnapshot();
    },

    async deleteSave(slotId) {
      await deps.store.delete(slotId);
    },

    async exportSave() {
      return exportSaveFile(createSaveFile(requireEngine().exportWorld()));
    },

    async importSave(bytes) {
      const file = await withErrorKey(() => importSaveFile(bytes));
      engine = GameEngine.fromWorld(file.world, deps.loadData());
      return engine.getSnapshot();
    },
  };
}
