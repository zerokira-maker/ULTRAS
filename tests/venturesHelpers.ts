/** Shared by the tests of «Imprese»: one world in autumn, cloned only where a story writes; the days one by one. */
import { addDays } from '@/core/date';
import { executeCommand } from '@/core/commands';
import { EventBus } from '@/core/eventBus';
import { Rng } from '@/core/rng';
import type { SimContext, SimEvents } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ventureIssues, ventureSchema, type VentureDef, type VentureOutcome } from '@/data/schemas/ventures';
import { lot } from '@/sim/football/math';
import { getProtagonist } from '@/sim/members/people';
import { offerVenture, settingFor } from '@/sim/ventures/arrival';
import { autoCommand, type AutoStyle } from '@/sim/ventures/auto';
import { venturesSystem } from '@/sim/ventures/system';
import type { VentureRecord } from '@/sim/ventures/types';
import { realData, testContext, type TestContext } from './helpers';

export const data: GameData = realData();
export const AUTUMN = '2026-10-05';

const base = (() => {
  const ctx = testContext(data, 7);
  ctx.setDate(AUTUMN);
  const p = getProtagonist(ctx.world);
  p.personalMoney = 400;
  return ctx.world;
})();

/** Its own copy of whatever a story can write on; matches, clubs, footballers and the other members are shared. */
export function autumnWorld(seed: number, d: GameData = data): TestContext {
  const { members, football, footballers, clubs, news, ...rest } = base;
  const own = structuredClone(rest);
  const world: World = { ...own, seed, football, footballers, clubs, news: [...news], members: { ...members, [base.protagonistId]: structuredClone(members[base.protagonistId]!) } };
  const interrupts: TestContext['interrupts'] = [];
  const ctx: SimContext = {
    world,
    data: d,
    rng: Rng.fromSeed(seed),
    bus: new EventBus<SimEvents>(),
    get date() {
      return world.date;
    },
    interrupt: (reason, refId) => void interrupts.push(refId === undefined ? { reason } : { reason, refId }),
  };
  return Object.assign(Object.create(null, Object.getOwnPropertyDescriptors(ctx)) as SimContext, { interrupts, setDate: (date: string) => void (world.date = date) }) as TestContext;
}

export function nextDay(ctx: TestContext): void {
  venturesSystem.onDayEnd!(ctx);
  ctx.setDate(addDays(ctx.world.date, 1));
  venturesSystem.onDayStart!(ctx);
}

/** A story on the table today. */
export function offered(ctx: TestContext, def: VentureDef, truth?: string): void {
  ctx.world.ventures = { since: ctx.world.date, active: null, done: [], waiting: { [def.id]: '2020-01-01' } };
  const setting = settingFor(ctx, def);
  if (!setting) throw new Error(`${def.id}: nowhere to set it`);
  const run = offerVenture(ctx, def, setting);
  if (truth) run.truth = truth;
}

export interface Played {
  outcome: VentureOutcome;
  record: VentureRecord;
  days: number;
  /** Ways to win that worked, whatever the outcome. */
  keys: string[];
  trace: string;
}

/** From the offer to the end. Throws when it gets stuck. */
export function play(ctx: TestContext, def: VentureDef, truth: string, style: AutoStyle): Played {
  offered(ctx, def, truth);
  const run = ctx.world.ventures!.active!;
  let n = 0;
  const rnd = () => lot(ctx.world.seed, def.id, style.kind, n++);
  for (let day = 0; day < 200; day++) {
    for (let guard = 0; guard < 60; guard++) {
      const command = autoCommand(ctx.world, ctx.data, style, rnd);
      if (!command) break;
      const res = executeCommand(ctx, command);
      if (!res.ok) throw new Error(`${def.id}: ${JSON.stringify(command)} ${res.errorKey}`);
    }
    const record = ctx.world.ventures!.done[0];
    if (record)
      return {
        outcome: record.outcome as VentureOutcome,
        record,
        days: day,
        keys: (run.finale?.log ?? []).filter((l) => l.how === 'ok' && def.finale.moves.find((m) => m.id === l.moveId)?.kind === 'key').map((l) => l.moveId),
        trace: JSON.stringify([run, record]),
      };
    nextDay(ctx);
  }
  throw new Error(`${def.id}: never over`);
}

export const won = (o: string): boolean => o === 'triumph' || o === 'costly';

/** A story built in a test. */
export function storyFrom(raw: unknown): VentureDef {
  const def = ventureSchema.parse(raw);
  const issues = ventureIssues(def);
  if (issues.length > 0) throw new Error(issues.join('\n'));
  return def;
}
