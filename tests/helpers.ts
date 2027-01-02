import { getProtagonist } from '@/sim/members/people';
import type { ContinueResult, GameEngine } from '@/core/engine';
import { EventBus } from '@/core/eventBus';
import type { RaisedInterrupt } from '@/core/interrupts';
import { Rng } from '@/core/rng';
import type { SimContext, SimEvents } from '@/core/system';
import { createWorld, type NewGameSetup, type World } from '@/core/world';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { taskDefSchema, type TaskDef } from '@/data/schemas/tasks';
import { getGameData, type GameData } from '@/data';
import type { SimSystem } from '@/core/system';
import { getDecision } from '@/sim/events/views';
import type { Protagonist } from '@/sim/members/types';

/** Real validated game data. */
export function realData(): GameData {
  return getGameData();
}

/** Deep copy of the real data with a mutation applied (for balance overrides). */
export function dataWith(mutate: (data: GameData) => void): GameData {
  const copy = structuredClone(getGameData());
  mutate(copy);
  return copy;
}

/**
 * Test-only system that consumes the RNG every day and writes the result into
 * the world, so determinism tests actually exercise the RNG state.
 */
export const rngNoiseSystem: SimSystem = {
  id: 'test.rngNoise',
  onDayEnd(ctx) {
    ctx.world.flags['test.noise'] = (ctx.world.flags['test.noise'] ?? 0) + ctx.rng.int(-3, 5);
  },
};

export interface TestContext extends SimContext {
  world: World;
  interrupts: RaisedInterrupt[];
  /** Moves the date forward without running systems. */
  setDate(date: string): void;
}

/** The people the texts of this event name: a made-up event with a real id must have them too, or it is never shown. */
export function castOf(id: string): Partial<Pick<EventDef, 'actors' | 'subject'>> {
  const def = realData().events.find((e) => e.id === id);
  return { ...(def?.actors && { actors: def.actors }), ...(def?.subject && { subject: def.subject }) };
}

/** A SimContext over a fresh world (no systems run), for unit tests of sim functions. */
export function testContext(data: GameData = realData(), seed = 1, setup: NewGameSetup = {}): TestContext {
  const world = createWorld(seed, data, setup);
  const interrupts: RaisedInterrupt[] = [];
  const ctx: TestContext = {
    world,
    data,
    rng: Rng.fromSeed(seed),
    bus: new EventBus<SimEvents>(),
    get date() {
      return world.date;
    },
    interrupt(reason, refId) {
      interrupts.push(refId === undefined ? { reason } : { reason, refId });
    },
    interrupts,
    setDate(date) {
      world.date = date;
    },
  };
  return ctx;
}

/**
 * Real data with these events/tasks instead of the content ones (raw JSON, defaults applied).
 * The quiet start (balance events.noEventsDays) is off, so test events fire from day 1.
 */
export function dataWithContent(events: unknown[], tasks: unknown[] = []): GameData {
  return dataWith((d) => {
    d.events = events.map((e) => eventDefSchema.parse(e)) as EventDef[];
    d.tasks = tasks.map((t) => taskDefSchema.parse(t)) as TaskDef[];
    d.balance.events.noEventsDays = 0;
  });
}

/**
 * Answers the choice Continue is waiting for (if any) the cautious way: the
 * event's or clash's first available choice, offers and due tasks declined.
 * Returns false when nothing was waiting.
 */
export function answerPending(engine: GameEngine): boolean {
  const messageId = engine.getSnapshot().blockedBy;
  if (!messageId) return false;
  const { world, data } = engine;
  const protagonist = world.members[world.protagonistId] as Protagonist;
  const task = protagonist.career.tasks.find((t) => t.messageId === messageId);
  const proposal = protagonist.career.proposals.find((p) => p.messageId === messageId);
  let command: unknown;
  if (task) command = { type: 'declineTask', taskId: task.id };
  else if (proposal) command = { type: 'answerRoleProposal', proposalId: proposal.id, accept: false };
  else if (protagonist.career.splitOffer?.messageId === messageId) command = { type: 'answerSplitOffer', accept: false };
  else {
    const choice = getDecision(world as World, data, messageId)?.choices.find((c) => c.available);
    command = { type: 'resolveDecision', messageId, choiceId: choice?.id };
  }
  const result = engine.dispatch(command);
  if (!result.ok) throw new Error(`answerPending: ${result.errorKey} for ${messageId}`);
  return true;
}

/**
 * Continues until the game date reaches `date` (stops raised by events, tasks or
 * decisions on the way are passed through). Returns the last result. Content
 * changes cannot break tests that need e.g. "the first monthly report".
 */
export function continueUntil(engine: GameEngine, date: string, maxStops = 100): ContinueResult {
  answerPending(engine);
  let res = engine.continue();
  for (let i = 1; res.snapshot.date < date && i < maxStops; i++) {
    answerPending(engine);
    res = engine.continue();
  }
  if (res.snapshot.date < date) throw new Error(`continueUntil: ${date} not reached`);
  return res;
}

/** He goes to that match, with the money for it: only who is at the stadium has the commands of the curva. */
export function goToMatch(world: World, matchId: string): void {
  const p = getProtagonist(world);
  p.career.matchPlan[matchId] = true;
  p.personalMoney = Math.max(p.personalMoney, 500);
}
