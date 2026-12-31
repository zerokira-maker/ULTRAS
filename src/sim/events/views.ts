/**
 * View models of the event engine for the UI (worker queries).
 *   getDecision(messageId) -> DecisionView | null
 * Choice availability is evaluated read-only (conditions with 'chance' are
 * treated as available, so the query never consumes the RNG).
 */
import type { World } from '@/core/world';
import type { SimContext } from '@/core/system';
import type { GameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import type { RiskHint } from '@/data/schemas/people';
import { Rng } from '@/core/rng';
import { EventBus } from '@/core/eventBus';
import type { TextParams } from '@/core/world';
import { conditionsHold } from './conditions';
import { choiceTextKey, eventDef } from './engine';
import { demandChoices, pendingDemandOf } from '@/sim/group/demands';
import { clashChoices, pendingClashOf } from '@/sim/clashes/decision';

export interface DecisionChoiceView {
  id: string;
  textKey: string;
  riskHint: RiskHint | null;
  available: boolean;
}

export interface DecisionView {
  messageId: string;
  eventId: string;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  expiresOn: string | null;
  resolved: boolean;
  /** Choice taken, once resolved (choices is empty then: the decision is closed). */
  chosenId: string | null;
  chosenTextKey: string | null;
  /** Resolved automatically at expiry. */
  auto: boolean;
  choices: DecisionChoiceView[];
}

function stripChance(conditions: readonly Condition[]): Condition[] {
  return conditions.map((c) => {
    if (c.type === 'chance') return { type: 'chance', p: 1 };
    if (c.type === 'any') return { type: 'any', conditions: stripChance(c.conditions) };
    if (c.type === 'not') return { type: 'not', condition: stripChance([c.condition])[0] as Condition };
    return c;
  });
}

/**
 * Read-only SimContext for queries: a throwaway RNG and bus, interrupts ignored.
 * Only for evaluating conditions: never run effects with it.
 */
export function queryContext(world: World, data: GameData): SimContext {
  return {
    world,
    data,
    rng: Rng.fromSeed(0),
    bus: new EventBus(),
    date: world.date,
    interrupt() {},
  };
}

export function getDecision(world: World, data: GameData, messageId: string): DecisionView | null {
  const msg = world.inbox.find((m) => m.id === messageId);
  if (!msg || msg.kind !== 'decision') return null;
  const pending = world.events.pending.find((d) => d.id === msg.refId) ?? null;
  const clash = pending ? null : pendingClashOf(world, msg);
  if (clash) {
    // M5: clash decision (sim/clashes/decision.ts); eventId = 'clash.<stage>'.
    return {
      messageId: msg.id,
      eventId: `clash.${clash.stage}`,
      titleKey: msg.titleKey,
      bodyKey: msg.bodyKey,
      params: { ...msg.params },
      expiresOn: clash.expiresOn,
      resolved: false,
      chosenId: null,
      chosenTextKey: null,
      auto: false,
      choices: clashChoices(world, data, clash),
    };
  }
  const asked = pending ? null : pendingDemandOf(world, msg);
  if (asked) {
    return {
      messageId: msg.id,
      eventId: `faction.${asked.demand.kind}`,
      titleKey: msg.titleKey,
      bodyKey: msg.bodyKey,
      params: { ...msg.params },
      expiresOn: asked.demand.expiresOn,
      resolved: false,
      chosenId: null,
      chosenTextKey: null,
      auto: false,
      choices: demandChoices(world, asked.group),
    };
  }
  const eventId = pending?.eventId ?? null;
  const def = eventId ? eventDef(data, eventId) : null;
  const ctx = queryContext(world, data);
  const choices: DecisionChoiceView[] = (def?.choices ?? []).map((c) => ({
    id: c.id,
    textKey: def ? choiceTextKey(def, c) : '',
    riskHint: c.riskHint ?? null,
    available:
      pending !== null && !msg.resolved && conditionsHold(ctx, stripChance(c.requires), pending.scope),
  }));
  return {
    messageId: msg.id,
    eventId: eventId ?? '',
    titleKey: msg.titleKey,
    bodyKey: msg.bodyKey,
    params: { ...msg.params },
    expiresOn: pending?.expiresOn ?? null,
    resolved: msg.resolved === true,
    chosenId: msg.resolution?.choiceId ?? null,
    chosenTextKey: msg.resolution?.textKey ?? null,
    auto: msg.resolution?.auto ?? false,
    choices,
  };
}
