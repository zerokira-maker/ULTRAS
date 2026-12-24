/**
 * Event engine (sez. 24).
 *
 * Each day, in the events system:
 *   onDayStart: run due scheduled effects -> auto-resolve expired decisions -> 'morning' pass
 *   onDayEnd:   'evening' pass (after the day's matches and the career system)
 * A pass fires every eligible `forced` event (max pace.maxForcedPerPass), then at most
 * one random event: chance = pace.<phase>Chance (+ matchdayBonus), weighted draw
 * among eligible events (weight x weightMods), capped by pace.maxRandomPerDay.
 * Eligible = not exhausted (repeatable / cooldownDays) + actors bound + conditions hold
 * + every param its texts use is resolvable now (no raw {param} is ever shown).
 * Quiet start: in the first balance noEventsDays days of a career the passes skip
 * events without `allowEarly` (chains and triggerEvent are not affected).
 * Decision events wait in world.events.pending until resolveDecision() or expiry.
 * 'chain' events fire only through chain effects (conditions checked, cooldown ignored).
 */
import { addDays, diffDays } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { isMatchday } from '@/core/agenda';
import { pushMessage } from '@/core/inbox';
import { walkConditions, eventTextKeys } from '@/data/contentRefs';
import { paramsOfKeys } from '@/data/textCatalog';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { EventChoice, EventDef, EventPhase } from '@/data/schemas/events';
import { getProtagonist } from '@/sim/members/people';
import { pendingClashOf, resolveClashDecision } from '@/sim/clashes/decision';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { bindActors, buildParams, missingParams, peopleNamed, type OpponentSource } from './context';
import { conditionsHold } from './conditions';
import { applyEffects } from './effects';
import type { EffectScope, PendingDecision } from './types';

/** Static facts about an event, derived once from its definition and the text catalog. */
interface EventMeta {
  /** Params used by any of its texts (message, choices, message/news effects). */
  needs: string[];
  /** 'last' when it has a recentResult condition (post-match event). */
  opponent: OpponentSource;
}

interface EventIndex {
  byId: Map<string, EventDef>;
  byPhase: Record<EventPhase, EventDef[]>;
  meta: Map<string, EventMeta>;
}

const cache = new WeakMap<GameData, EventIndex>();

function index(data: GameData): EventIndex {
  let idx = cache.get(data);
  if (!idx) {
    idx = { byId: new Map(), byPhase: { morning: [], evening: [], chain: [] }, meta: new Map() };
    for (const e of data.events) {
      idx.byId.set(e.id, e);
      idx.byPhase[e.phase].push(e);
      let postMatch = false;
      walkConditions(e.conditions, (c) => {
        if (c.type === 'recentResult') postMatch = true;
      });
      idx.meta.set(e.id, {
        needs: paramsOfKeys(data.text, eventTextKeys(e)),
        opponent: postMatch ? 'last' : 'auto',
      });
    }
    cache.set(data, idx);
  }
  return idx;
}

export function eventDef(data: GameData, id: string): EventDef | null {
  return index(data).byId.get(id) ?? null;
}

/** Params used by the event's texts (see EventMeta). */
export function eventNeeds(data: GameData, def: EventDef): readonly string[] {
  return index(data).meta.get(def.id)?.needs ?? [];
}

/** True during the career's quiet start (balance events.noEventsDays). */
export function inQuietStart(ctx: SimContext): boolean {
  const started = getProtagonist(ctx.world).career.startedOn;
  return diffDays(started, ctx.world.date) < ctx.data.balance.events.noEventsDays;
}

export function choiceTextKey(def: EventDef, choice: EventChoice): string {
  return choice.textKey ?? `event.${def.id}.choice.${choice.id}`;
}

/** Repeatability and cooldown. */
export function isExhausted(ctx: SimContext, def: EventDef): boolean {
  const h = ctx.world.events.history[def.id];
  if (!h) return false;
  if (!def.repeatable) return true;
  const cooldown = def.cooldownDays ?? ctx.data.balance.events.defaultCooldownDays;
  return diffDays(h.lastFired, ctx.world.date) < cooldown;
}

/**
 * Binds actors, checks conditions and builds the text params. Returns the scope
 * to fire with, or null (not eligible, also when a param its texts use is missing).
 * A chained event keeps the parent's {opponent}: same story, same match.
 */
export function prepareEvent(ctx: SimContext, def: EventDef, inherited?: EffectScope): EffectScope | null {
  const actors = bindActors(ctx, def.actors, inherited?.actors);
  if (!actors) return null;
  const scope: EffectScope = { actors, params: {}, eventId: def.id };
  if (!conditionsHold(ctx, def.conditions, scope)) return null;
  const meta = index(ctx.data).meta.get(def.id);
  const needs = meta?.needs ?? [];
  const inheritedOpponent = inherited?.params.opponent;
  scope.params = buildParams(ctx, actors, {
    subject: def.subject,
    opponent: meta?.opponent ?? 'auto',
    needs: inheritedOpponent === undefined ? needs : needs.filter((n) => n !== 'opponent'),
  });
  if (inheritedOpponent !== undefined) scope.params.opponent = inheritedOpponent;
  if (missingParams(needs, scope.params).length > 0) return null;
  return scope;
}

function effectiveWeight(ctx: SimContext, def: EventDef, scope: EffectScope): number {
  let w = def.weight;
  for (const mod of def.weightMods) if (conditionsHold(ctx, mod.when, scope)) w *= mod.factor;
  return w;
}

/** Fires a prepared event: history, immediate effects, then decision or notice. */
export function fireEvent(ctx: SimContext, def: EventDef, scope: EffectScope, depth = 0): void {
  const { world, data } = ctx;
  const prev = world.events.history[def.id];
  world.events.history[def.id] = { count: (prev?.count ?? 0) + 1, lastFired: world.date };
  const titleKey = resolveText(ctx, def.titleKey ?? `event.${def.id}.title`);
  const bodyKey = resolveText(ctx, def.bodyKey ?? `event.${def.id}.body`);

  if (def.choices.length > 0) {
    const decision: PendingDecision = {
      id: newId(world, 'dec'),
      eventId: def.id,
      messageId: '',
      createdOn: world.date,
      expiresOn: addDays(world.date, def.expiresInDays ?? data.balance.events.decisionExpiryDays),
      scope,
    };
    world.events.pending.push(decision);
    const msg = pushMessage(ctx, {
      kind: 'decision',
      titleKey,
      bodyKey,
      params: scope.params,
      people: peopleNamed(world, scope.actors, scope.params),
      important: def.important,
      refId: decision.id,
    });
    decision.messageId = msg.id;
    applyEffects(ctx, def.effects, scope, depth);
    return;
  }
  if (!def.silent) {
    const people = peopleNamed(world, scope.actors, scope.params);
    pushMessage(ctx, { kind: def.kind, titleKey, bodyKey, params: scope.params, people, important: def.important });
  }
  applyEffects(ctx, def.effects, scope, depth);
}

/** Chain effect: fires `eventId` now if its conditions hold (actors inherited by name). */
export function fireChainedEvent(
  ctx: SimContext,
  eventId: string,
  parent: EffectScope,
  depth: number,
): boolean {
  const def = eventDef(ctx.data, eventId);
  if (!def) return false;
  const scope = prepareEvent(ctx, def, parent);
  if (!scope) return false;
  fireEvent(ctx, def, scope, depth);
  return true;
}

/** Fires an event by id from code (systems, tests, debug). Respects exhaustion unless `force`. */
export function triggerEvent(ctx: SimContext, eventId: string, opts: { force?: boolean } = {}): boolean {
  const def = eventDef(ctx.data, eventId);
  if (!def || (!opts.force && isExhausted(ctx, def))) return false;
  const scope = prepareEvent(ctx, def);
  if (!scope) return false;
  fireEvent(ctx, def, scope);
  return true;
}

export function runEventPass(ctx: SimContext, phase: 'morning' | 'evening'): void {
  const { world, data } = ctx;
  const pace = data.balance.events.pace;
  const defs = index(data).byPhase[phase];
  const decisionsFull = () => world.events.pending.length >= data.balance.events.maxPendingDecisions;
  const quiet = inQuietStart(ctx);
  const allowed = (def: EventDef) =>
    !(quiet && !def.allowEarly) && !isExhausted(ctx, def) && !(def.choices.length > 0 && decisionsFull());

  let forced = 0;
  for (const def of defs) {
    if (forced >= pace.maxForcedPerPass) break;
    if (!def.forced || !allowed(def)) continue;
    const scope = prepareEvent(ctx, def);
    if (!scope) continue;
    fireEvent(ctx, def, scope);
    forced += 1;
  }

  const today = world.events.randomToday;
  if (today.day !== world.date) {
    today.day = world.date;
    today.count = 0;
  }
  if (today.count >= pace.maxRandomPerDay) return;
  const base = phase === 'morning' ? pace.morningChance : pace.eveningChance;
  if (!ctx.rng.chance(base + (isMatchday(world) ? pace.matchdayBonus : 0))) return;

  const candidates: { def: EventDef; scope: EffectScope; weight: number }[] = [];
  for (const def of defs) {
    if (def.forced || !allowed(def)) continue;
    const scope = prepareEvent(ctx, def);
    if (!scope) continue;
    const weight = effectiveWeight(ctx, def, scope);
    if (weight > 0) candidates.push({ def, scope, weight });
  }
  if (candidates.length === 0) return;
  const pick = ctx.rng.weighted(candidates, (c) => c.weight);
  fireEvent(ctx, pick.def, pick.scope);
  today.count += 1;
}

/** Runs scheduled effects due today or earlier (oldest first). */
export function runScheduled(ctx: SimContext): void {
  const list = ctx.world.events.scheduled;
  while (list.length > 0 && (list[0]?.runOn ?? '') <= ctx.world.date) {
    const entry = list.shift();
    if (entry) withCashNotice(ctx, null, () => applyEffects(ctx, entry.effects, entry.scope));
  }
}

/** Choices whose `requires` hold now (UI: enabled buttons). */
export function availableChoices(ctx: SimContext, def: EventDef, scope: EffectScope): EventChoice[] {
  return def.choices.filter((c) => conditionsHold(ctx, c.requires, scope));
}

/** Answers a pending decision. `auto` (expiry) skips the requires check. */
export function resolveDecision(
  ctx: SimContext,
  messageId: string,
  choiceId: string | null,
  auto = false,
): CommandResult {
  const { world, data } = ctx;
  const msg = world.inbox.find((m) => m.id === messageId);
  if (!msg || msg.kind !== 'decision') return { ok: false, errorKey: 'error.events.decisionNotFound' };
  if (msg.resolved) return { ok: false, errorKey: 'error.events.alreadyResolved' };
  const i = world.events.pending.findIndex((d) => d.id === msg.refId);
  const pending = world.events.pending[i];
  // M5: clash decisions share the inbox decision flow (sim/clashes/decision.ts).
  if (!pending && pendingClashOf(world, msg)) {
    let result: CommandResult = { ok: true };
    withCashNotice(ctx, msg, () => {
      result = resolveClashDecision(ctx, msg, choiceId, auto);
    });
    return result;
  }
  if (!pending) return { ok: false, errorKey: 'error.events.decisionNotFound' };
  const def = eventDef(data, pending.eventId);
  if (!def) {
    // Content removed in a newer version: close it without effects.
    world.events.pending.splice(i, 1);
    msg.resolved = true;
    msg.read = true;
    return { ok: true };
  }
  let choice: EventChoice | undefined;
  if (auto) {
    const available = availableChoices(ctx, def, pending.scope);
    choice =
      def.choices.find((c) => c.id === (choiceId ?? def.defaultChoice)) ??
      available[available.length - 1] ??
      def.choices[def.choices.length - 1];
  } else {
    choice = def.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, errorKey: 'error.events.unknownChoice' };
    if (!conditionsHold(ctx, choice.requires, pending.scope))
      return { ok: false, errorKey: 'error.events.choiceUnavailable' };
  }
  if (!choice) return { ok: false, errorKey: 'error.events.unknownChoice' };

  world.events.pending.splice(i, 1);
  msg.resolved = true;
  msg.read = true;
  msg.resolution = { choiceId: choice.id, textKey: choiceTextKey(def, choice), auto };
  withCashNotice(ctx, msg, () => applyEffects(ctx, choice.effects, pending.scope));
  ctx.bus.emit('events:decisionResolved', { eventId: def.id, choiceId: choice.id, auto });
  return { ok: true };
}

/** Decisions not answered by expiresOn are resolved with the default choice. */
export function expireDecisions(ctx: SimContext): void {
  const expired = ctx.world.events.pending.filter((d) => d.expiresOn < ctx.world.date);
  for (const d of expired) {
    const res = resolveDecision(ctx, d.messageId, null, true);
    if (!res.ok) ctx.world.events.pending = ctx.world.events.pending.filter((x) => x.id !== d.id);
  }
}
