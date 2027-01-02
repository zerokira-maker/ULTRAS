/** Shared by tests/movement.test.ts and tests/truces.test.ts: a season in autumn, a cause, no noise, the days one by one. */
import { expect } from 'vitest';
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { paramsOfKeys } from '@/data/textCatalog';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import type { MovementCause } from '@/data/schemas/movementBalance';
import { missingParams } from '@/sim/events/context';
import { resolveDecision } from '@/sim/events/engine';
import type { Group } from '@/sim/group/types';
import { movementSystem } from '@/sim/movement/system';
import type { Movement } from '@/sim/movement/types';
import { as, clubData, setup } from './clubHelpers';
import { castOf, realData, type TestContext } from './helpers';

const asked = (id: string, choices: Record<string, unknown[]>, defaultChoice: string): EventDef =>
  eventDefSchema.parse({
    id,
    ...castOf(id),
    phase: 'chain',
    repeatable: true,
    cooldownDays: 0,
    important: true,
    expiresInDays: 5,
    choices: Object.entries(choices).map(([choice, effects]) => ({ id: choice, effects })),
    defaultChoice,
  }) as EventDef;

/** The five questions asked from code. */
const QUESTIONS: EventDef[] = [
  asked('mv-start-leader', { start: [{ type: 'movement', op: 'start' }], no: [] }, 'no'),
  asked('mv-start-propose', { propose: [{ type: 'movement', op: 'start' }], leave: [] }, 'leave'),
  asked('mv-start-vote', Object.fromEntries(['yes', 'no', 'abstain'].map((vote) => [vote, [{ type: 'movement', op: 'vote', vote }]])), 'abstain'),
  asked('mv-truce-asked', { accept: [{ type: 'truce', op: 'accept' }], refuse: [{ type: 'truce', op: 'refuse' }] }, 'refuse'),
  asked('mv-truce-tempted', { break: [{ type: 'truce', op: 'break' }], hold: [] }, 'hold'),
];

/** Ticket prices are talked about in October, nothing else; nobody thinks of a campaign or breaks a truce unless a test wants it. */
export function movementData(mutate: (d: GameData) => void = () => undefined): GameData {
  return clubData((d) => {
    d.events = structuredClone(QUESTIONS);
    const m = d.balance.movement;
    Object.assign(m.causes.air, { prices: 1, tv: 0, months: [10], days: 90 });
    Object.assign(m.npc, { chance: 0 });
    m.ask = 0;
    m.vote.noise = 0;
    m.outcome.noise = 0;
    m.truce.ask = 0;
    Object.assign(m.truce.slip, { chance: 0, whim: 0 });
    mutate(d);
  });
}

/** The protagonist with this role, on 6 October. */
export function autumn(data: GameData, role: string, seed = 7): { ctx: TestContext; group: Group } {
  const ctx = setup(data, seed);
  ctx.setDate(`${ctx.world.season}-10-06`);
  const { group } = as(ctx, role);
  Object.assign(group.stats, { respect: 50, reputation: 50, publicImage: 50, cohesion: 50 });
  return { ctx, group };
}

export const campaign = (ctx: { world: World }): Movement | null => ctx.world.movement?.campaign ?? null;
export const pendingOf = (ctx: { world: World }, id: string) => ctx.world.events.pending.find((d) => d.eventId === id);

export function answer(ctx: TestContext, id: string, choice: string): void {
  expect(resolveDecision(ctx, pendingOf(ctx, id)!.messageId, choice)).toEqual({ ok: true });
}

export function pass(ctx: TestContext, days: number): void {
  for (let i = 0; i < days; i++) {
    ctx.setDate(addDays(ctx.world.date, 1));
    movementSystem.onDayStart!(ctx);
  }
}

/** A measure of the government that lasts `left` days more. */
export function measure(ctx: TestContext, kind: GameData['balance']['movement']['causes']['measures'][MovementCause & ('card' | 'guests')][number], left: number): string {
  const { world } = ctx;
  const id = `ms-${world.politics.measures.length}`;
  world.politics.measures.push({ id, kind, region: null, season: world.season, decidedOn: world.date, from: world.date, until: addDays(world.date, left), cause: { kind: 'climate' } });
  return id;
}

const { text } = realData();

/** Keys under this namespace of the messages received, oldest first: every param their texts use must be there. */
export function told(ctx: { world: World }, namespace: 'movementMsg' | 'truceMsg'): string[] {
  const list = ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${namespace}.`));
  for (const m of list) expect(missingParams(paramsOfKeys(text, [m.titleKey, m.bodyKey]), m.params ?? {}), m.bodyKey).toEqual([]);
  return list.map((m) => m.bodyKey.slice(namespace.length + 1).replace(/\.body$/, ''));
}

/** The same for the news, newest or oldest first as they are kept: sorted. */
export function printed(ctx: { world: World }, namespace: 'movement' | 'truce'): string[] {
  const prefix = ['news', namespace, ''].join('.');
  const list = ctx.world.news.filter((n) => n.titleKey.startsWith(prefix));
  for (const n of list) expect(missingParams(paramsOfKeys(text, [n.titleKey, n.bodyKey]), n.params ?? {}), n.bodyKey).toEqual([]);
  return list.map((n) => n.titleKey.slice(prefix.length).replace(/\.title$/, '')).sort();
}
