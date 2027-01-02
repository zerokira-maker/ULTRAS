/**
 * GameEngine: pure TypeScript simulation facade (no DOM, no IndexedDB).
 * The worker wraps it; tests instantiate it directly in Node.
 *
 * Lifecycle: GameEngine.newGame(seed, data) or GameEngine.fromWorld(world, data),
 * then continue() / advanceOneDay() / dispatch(cmd), and getSnapshot() for the UI.
 */
import { EventBus } from './eventBus';
import { executeCommand, type CommandResult } from './commands';
import { hashState } from './hash';
import { blockingMessageId } from './pending';
import type { RaisedInterrupt, StopReason } from './interrupts';
import { Rng } from './rng';
import { advanceDay, initSystems, startDay, type DayEndReport } from './scheduler';
import { buildSnapshot, type Snapshot } from './snapshot';
import type { SimContext, SimEvents, SimSystem } from './system';
import { SYSTEM_ORDER } from './systemOrder';
import { createWorld, type NewGameSetup, type World } from './world';
import type { GameData } from '@/data/loader';

export interface EngineOptions {
  /** Defaults to SYSTEM_ORDER. Tests may inject a custom list. */
  systems?: readonly SimSystem[];
}

export interface DayResult extends DayEndReport {
  /** All interrupts raised while closing the day and starting the next (enabled or not). */
  interrupts: RaisedInterrupt[];
}

export interface ContinueResult {
  daysAdvanced: number;
  /** Enabled reasons that stopped Continue, or ['maxDays']. */
  stoppedBy: StopReason[];
  /** Enabled interrupts raised on the stopping day (UI can focus refId). */
  interrupts: RaisedInterrupt[];
  /** True if an autosave boundary (per world.settings.autosave) was crossed. The worker saves. */
  autosaveDue: boolean;
  snapshot: Snapshot;
}

export class GameEngine {
  private readonly ctx: SimContext;
  private readonly rng: Rng;
  private pending: RaisedInterrupt[] = [];

  private constructor(
    private readonly worldRef: World,
    readonly data: GameData,
    private readonly systems: readonly SimSystem[],
  ) {
    this.rng = Rng.fromState(worldRef.rngState);
    const bus = new EventBus<SimEvents>();
    const pending = (): RaisedInterrupt[] => this.pending;
    this.ctx = {
      world: worldRef,
      data,
      rng: this.rng,
      bus,
      get date() {
        return worldRef.date;
      },
      interrupt(reason, refId) {
        pending().push(refId === undefined ? { reason } : { reason, refId });
      },
    };
    initSystems(systems, this.ctx);
  }

  /** New world at balance time.startDate; runs onDayStart for the first day. */
  static newGame(seed: number, data: GameData, options: EngineOptions = {}, setup: NewGameSetup = {}): GameEngine {
    const engine = new GameEngine(createWorld(seed, data, setup), data, options.systems ?? SYSTEM_ORDER);
    startDay(engine.systems, engine.ctx);
    engine.syncRng();
    return engine;
  }

  /**
   * Resumes from a saved world. The world is cloned, so the
   * caller's object is never mutated. The current day was already started
   * when saved, so no hook runs here.
   */
  static fromWorld(world: World, data: GameData, options: EngineOptions = {}): GameEngine {
    return new GameEngine(structuredClone(world), data, options.systems ?? SYSTEM_ORDER);
  }

  /** Read-only access for queries. Never mutate it from outside the engine. */
  get world(): Readonly<World> {
    return this.worldRef;
  }

  /**
   * Closes today and starts tomorrow. Returns every interrupt raised, including
   * those queued since the last advance (newGame's first startDay, dispatched
   * commands), so they can stop the next Continue. Pending is drained here only.
   */
  advanceOneDay(): DayResult {
    const report = advanceDay(this.systems, this.ctx);
    this.syncRng();
    const interrupts = this.pending;
    this.pending = [];
    return { ...report, interrupts };
  }

  /**
   * Advances day by day until an enabled interrupt is raised or the
   * balance time.continue.maxDays cap is reached. It never advances past a choice
   * the protagonist has not made (core/pending.ts), whatever the interrupt
   * settings: with one already waiting, daysAdvanced is 0. It always stops on the day of a finale.
   */
  continue(): ContinueResult {
    const { maxDays } = this.data.balance.time.continue;
    let daysAdvanced = 0;
    let autosaveDue = false;
    while (daysAdvanced < maxDays) {
      const waiting = blockingMessageId(this.worldRef);
      if (waiting) {
        const interrupts: RaisedInterrupt[] = [{ reason: 'decision', refId: waiting }];
        return { daysAdvanced, stoppedBy: ['decision'], interrupts, autosaveDue, snapshot: this.getSnapshot() };
      }
      const day = this.advanceOneDay();
      daysAdvanced += 1;
      const freq = this.worldRef.settings.autosave;
      if ((freq === 'weekly' && day.weekEnded) || (freq === 'monthly' && day.monthEnded)) autosaveDue = true;
      // The finale of a story (sim/ventures) is lost if its day goes by: it stops here even with the deadlines turned off.
      const finale = this.worldRef.ventures?.active?.stage === 'sacrifice';
      const enabled = day.interrupts.filter((i) => this.worldRef.settings.interrupts[i.reason] || (finale && i.reason === 'deadline'));
      if (enabled.length > 0) {
        const stoppedBy = [...new Set(enabled.map((i) => i.reason))];
        return { daysAdvanced, stoppedBy, interrupts: enabled, autosaveDue, snapshot: this.getSnapshot() };
      }
    }
    return {
      daysAdvanced,
      stoppedBy: ['maxDays'],
      interrupts: [],
      autosaveDue,
      snapshot: this.getSnapshot(),
    };
  }

  /** Validates (zod) and executes a UI command. */
  dispatch(input: unknown): CommandResult {
    const result = executeCommand(this.ctx, input);
    this.syncRng();
    return result;
  }

  getSnapshot(): Snapshot {
    return buildSnapshot(this.worldRef, this.data);
  }

  /** Deep copy of the full state, ready to be saved. */
  exportWorld(): World {
    this.syncRng();
    return structuredClone(this.worldRef);
  }

  /** Stable hash of the full state (determinism tests, save integrity). */
  stateHash(): string {
    this.syncRng();
    return hashState(this.worldRef);
  }

  private syncRng(): void {
    this.worldRef.rngState = this.rng.getState();
  }
}
