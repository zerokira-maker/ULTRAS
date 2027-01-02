/**
 * Event engine (sez. 24).
 *
 * Each day, in the events system:
 *   onDayStart: run due scheduled effects -> auto-resolve expired decisions -> 'morning' pass
 *   onDayEnd:   'evening' pass (after the day's matches and the career system)
 * A pass fires every eligible `forced` event (max pace.maxForcedPerPass), then at most
 * one random event: chance = pace.<phase>Chance (+ matchdayBonus), weighted draw
 * among eligible events (weight x weightMods, less for what has been seen often: novelty),
 * capped by pace.maxRandomPerDay. A decision seen in the last novelty.staleDays comes out only
 * with chance novelty.staleChance: otherwise nothing happens (better than the same thing again).
 * During a truce nothing that can end in a clash with that fanbase comes out (sim/rivals/truces.ts).
 * Eligible = not exhausted (repeatable / cooldownDays) + actors bound + conditions hold
 * + every param its texts use is resolvable now (no raw {param} is ever shown).
 * Quiet start: in the first balance noEventsDays days of a career the passes skip
 * events without `allowEarly` (chains and triggerEvent are not affected).
 * Decision events wait in world.events.pending until resolveDecision() or expiry.
 * 'chain' events fire only through chain effects and from code (conditions checked, cooldown ignored).
 */
import { addDays, diffDays } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { isMatchday } from '@/core/agenda';
import { pushMessage } from '@/core/inbox';
import { walkConditions, walkEffects, eventTextKeys } from '@/data/contentRefs';
import { paramsOfKeys } from '@/data/textCatalog';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId, type TextParams, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, CurvaGroupPick, Effect, EventChoice, EventDef, EventPhase, HqOffer } from '@/data/schemas/events';
import { matchCost, shutOutOf } from '@/sim/career/attendance';
import { meetTwo } from '@/sim/career/partner';
import { getProtagonist } from '@/sim/members/people';
import { pendingClashOf, resolveClashDecision } from '@/sim/clashes/decision';
import { answerDemand, pendingDemandOf } from '@/sim/group/demands';
import { sectorClosedToday } from '@/sim/club/sector';
import { tripBannedToday } from '@/sim/politics/events';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { pickCurvaGroups } from '@/sim/curva/picks';
import { recentDeed } from '@/sim/group/honour';
import { hqOffer } from '@/sim/group/hqEvents';
import { protagonistLeads } from '@/sim/group/queries';
import { closestFriend, strongestRival } from '@/sim/rivals/relations';
import { activeTruce, truceWith } from '@/sim/rivals/truces';
import { clubDef } from '@/sim/football/defs';
import { findMatch } from '@/sim/football/state';
import { affiliatedGroup, bindActors, buildParams, matchOfEffect, missingParams, peopleNamed, resolveOpponent, type OpponentSource } from './context';
import { conditionsHold } from './conditions';
import { applyEffects } from './effects';
import { PAST_PARAMS, pastEpisode, type PastCondition } from './past';
import type { EffectScope, PendingDecision, ScopeClubs } from './types';

type ClubName = keyof ScopeClubs;
const CLUB_NAMES: readonly ClubName[] = ['opponent', 'friend'];
/** Text params of the groups of our curva: a chained event keeps the parent's. */
const GROUP_PARAMS = ['otherGroup', 'otherLeader', 'otherLeader_g', 'thirdGroup'];

/** Static facts about an event, derived once from its definition and the text catalog. */
interface EventMeta {
  /** Params used by any of its texts (message, choices, message/news effects). */
  needs: string[];
  /** 'last' when it has a recentResult condition (post-match event). */
  opponent: OpponentSource;
  /** Fanbases its rivalry conditions look at: bound before the conditions are checked. */
  conditionClubs: ClubName[];
  /** Fanbases its texts, conditions or effects refer to. */
  clubs: ClubName[];
  /** Groups of our curva it is about: bound before the conditions are checked, first pick that finds one. */
  curvaPicks: CurvaGroupPick[];
  /** Place it offers our group: bound before the conditions are checked. */
  hqOffer: HqOffer | null;
  /** It happens in the stand of a match day: not when our sector is closed. */
  stand: boolean;
  aware: boolean;
  /** Matches it offers him to go to (effect attendMatch): not when he could not get in. */
  offers: Extract<Effect, { type: 'attendMatch' }>[];
  /** What of the past its texts name (the first one with a name). */
  past: PastCondition[];
  /** Deeds of the group its texts can name the other club of ({honourClub}). */
  deeds: Extract<Condition, { type: 'honourReason' }>[];
  /** Fanbases it can lead to a clash with: not during a truce with them. */
  clashes: ('match' | 'rival')[];
  /** It is about a trip that has been forbidden. */
  tripBan: boolean;
}

interface EventIndex {
  byId: Map<string, EventDef>;
  byPhase: Record<EventPhase, EventDef[]>;
  meta: Map<string, EventMeta>;
}

const cache = new WeakMap<GameData, EventIndex>();

/** Asks for a match day (or a match just played); `aware`: and says what a closed sector changes. */
function happensInStand(conditions: readonly Condition[]): { stand: boolean; aware: boolean } {
  let stand = false;
  let aware = false;
  const walk = (list: readonly Condition[]): void => {
    for (const c of list) {
      if (c.type === 'any') walk(c.conditions);
      if (c.type === 'sectorClosed') aware = true;
      if ((c.type === 'matchday' && c.value) || (c.type === 'flag' && c.key === 'mday.played' && c.set === true)) stand = true;
    }
  };
  walk(conditions);
  return { stand, aware };
}

function index(data: GameData): EventIndex {
  let idx = cache.get(data);
  if (!idx) {
    idx = { byId: new Map(), byPhase: { morning: [], evening: [], chain: [] }, meta: new Map() };
    for (const e of data.events) {
      idx.byId.set(e.id, e);
      idx.byPhase[e.phase].push(e);
      let postMatch = false;
      const conditionClubs = new Set<ClubName>();
      const curvaPicks: CurvaGroupPick[] = [];
      const offers: EventMeta['offers'] = [];
      const clashes: EventMeta['clashes'] = [];
      const past: PastCondition[] = [];
      const deeds: EventMeta['deeds'] = [];
      let hqOffer: HqOffer | null = null;
      walkConditions(e.conditions, (c) => {
        if (c.type === 'recentResult') postMatch = true;
        if (c.type === 'past') past.push(c);
        if (c.type === 'honourReason') deeds.push(c);
        if (c.type === 'curvaGroup') curvaPicks.push(c.pick);
        if (c.type === 'hq') hqOffer ??= c.offer ?? null;
        if (c.type === 'rivalry') conditionClubs.add(c.with === 'friend' ? 'friend' : 'opponent');
      });
      const needs = paramsOfKeys(data.text, eventTextKeys(e));
      const clubs = new Set([...conditionClubs, ...CLUB_NAMES.filter((name) => needs.includes(name) && !(name in e.actors))]);
      walkEffects([...e.effects, ...e.choices.flatMap((c) => c.effects)], (fx) => {
        if (fx.type === 'rivalry' && fx.opponent !== 'rival') clubs.add(fx.opponent === 'friend' ? 'friend' : 'opponent');
        if (fx.type === 'attendMatch') offers.push(fx);
        if (fx.type === 'clash') clashes.push(fx.opponent === 'rival' ? 'rival' : 'match');
        if (fx.type === 'truce' && fx.op === 'offer') clubs.add('opponent');
      });
      idx.meta.set(e.id, {
        needs,
        opponent: postMatch ? 'last' : 'auto',
        conditionClubs: [...conditionClubs],
        clubs: [...clubs],
        curvaPicks,
        hqOffer,
        ...happensInStand(e.conditions),
        past,
        deeds,
        tripBan: e.conditions.some((c) => c.type === 'guests' && !c.value),
        offers,
        clashes,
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
 * A chained event keeps the parent's {opponent}, {friend} and groups of the curva: same story.
 */
export function prepareEvent(ctx: SimContext, def: EventDef, inherited?: EffectScope): EffectScope | null {
  const meta = index(ctx.data).meta.get(def.id);
  if (meta?.stand && ((!meta.aware && sectorClosedToday(ctx.world)) || (!meta.tripBan && tripBannedToday(ctx.world, ctx.data)))) return null;
  if (meta?.offers.some((offer) => cannotEnter(ctx, offer))) return null;
  if (activeTruce(ctx.world) && meta?.clashes.some((with_) => truceWith(ctx.world, with_ === 'rival' ? strongestRival(ctx.world, ctx.world.followedClubId) : resolveOpponent(ctx.world, ctx.data, 'auto')))) return null;
  const trial = def.conditions.find((c) => c.type === 'trial' && c.who === 'member');
  const actors = bindActors(ctx, def.actors, inherited?.actors, trial?.type === 'trial' ? trial : {});
  if (!actors) return null;
  const scope: EffectScope = { actors, params: {}, eventId: def.id };
  const opponent = meta?.opponent ?? 'auto';
  const clubs: ScopeClubs = { ...inherited?.clubs };
  // An actor can have the same name (a {friend} who is a person): then it is not the fanbase.
  const isClub = (name: ClubName): boolean => !(name in def.actors) && !(name in (inherited?.actors ?? {}));
  const kept = CLUB_NAMES.filter((name) => inherited?.params[name] !== undefined && isClub(name));
  const bindClubs = (names: readonly ClubName[]): void => {
    for (const name of names) {
      // Named by the parent without its id: looked up when the effects run.
      if (clubs[name] || kept.includes(name)) continue;
      const id =
        name === 'friend'
          ? closestFriend(ctx.world, ctx.world.followedClubId)
          : resolveOpponent(ctx.world, ctx.data, opponent);
      if (id) clubs[name] = id;
    }
    if (Object.keys(clubs).length > 0) scope.clubs = clubs;
  };
  bindClubs(meta?.conditionClubs ?? []);
  let groups = inherited?.groups ?? null;
  for (const pick of meta?.curvaPicks ?? []) groups ??= pickCurvaGroups(ctx.world, ctx.data, pick);
  if (groups) scope.groups = { ...groups };
  const place = inherited?.place ?? (meta?.hqOffer ? hqOffer(ctx.world, ctx.data, affiliatedGroup(ctx.world), meta.hqOffer) : undefined);
  if (place !== undefined) scope.place = place;
  if (!conditionsHold(ctx, def.conditions, scope)) return null;
  bindClubs(meta?.clubs ?? []);
  const needs = meta?.needs ?? [];
  const strangers = inherited?.strangers ?? (needs.includes('woman') || needs.includes('man') ? meetTwo(ctx.world, ctx.data) : null);
  if (strangers) scope.strangers = structuredClone(strangers);
  // The first condition that has a name for a word keeps it.
  const past: TextParams = {};
  for (const c of meta?.past ?? []) Object.assign(past, { ...pastEpisode(ctx.world, ctx.data, c)?.params, ...past });
  for (const c of meta?.deeds ?? []) {
    const clubId = recentDeed(ctx.world, affiliatedGroup(ctx.world), c.kinds, c.withinDays)?.clubId;
    if (clubId) past.honourClub ??= clubDef(ctx.data, clubId).name;
  }
  scope.params = buildParams(ctx, actors, {
    subject: def.subject,
    opponent,
    clubs,
    ...(groups && { groups }),
    ...(strangers && { strangers }),
    ...(place !== undefined && { place }),
    past,
    needs: needs.filter((n) => !kept.some((name) => name === n)),
  });
  for (const name of kept) scope.params[name] = inherited!.params[name]!;
  for (const name of PAST_PARAMS) {
    const value = inherited?.params[name];
    if (value !== undefined && !(name in actors)) scope.params[name] = value;
  }
  if (needs.includes('fare')) {
    const fare = fareOf(ctx, meta?.offers[0]);
    if (fare > 0) scope.params.fare = fare;
  }
  if (inherited?.groups)
    for (const name of GROUP_PARAMS) {
      const value = inherited.params[name];
      if (value !== undefined) scope.params[name] = value;
    }
  if (missingParams(needs, scope.params).length > 0) return null;
  return scope;
}

function effectiveWeight(ctx: SimContext, def: EventDef, scope: EffectScope): number {
  const { perTime, maxTimes, recentDays, recentFactor } = ctx.data.balance.events.novelty;
  const past = ctx.world.events.history[def.id];
  let w = def.weight / (1 + perTime * Math.min(maxTimes, past?.count ?? 0));
  if (past && diffDays(past.lastFired, ctx.world.date) < recentDays) w *= recentFactor;
  for (const mod of def.weightMods) if (conditionsHold(ctx, mod.when, scope)) w *= mod.factor;
  return w;
}

/** A decision he has taken not so long ago. */
function isStale(ctx: SimContext, def: EventDef): boolean {
  const past = def.choices.length > 0 ? ctx.world.events.history[def.id] : undefined;
  return past !== undefined && diffDays(past.lastFired, ctx.world.date) < ctx.data.balance.events.novelty.staleDays;
}

/** The match an event offers him is one he is shut out of (DASPO, injury, away ban): there is nothing to choose. */
function cannotEnter(ctx: SimContext, offer: EventMeta['offers'][number]): boolean {
  const ref = matchOfEffect(ctx.world, ctx.data, offer);
  const loc = ref && findMatch(ctx.world, ref.matchId);
  return !!loc && shutOutOf(ctx.world, ctx.data, getProtagonist(ctx.world), loc.match) !== null;
}

/** What that match still costs him, 0 when there is none or he has paid it already (the event has nothing to offer then). */
function fareOf(ctx: SimContext, offer: EventMeta['offers'][number] | undefined): number {
  const ref = offer && matchOfEffect(ctx.world, ctx.data, offer);
  const loc = ref && findMatch(ctx.world, ref.matchId);
  return loc ? Math.ceil(matchCost(ctx.world, ctx.data, getProtagonist(ctx.world), loc.match)) : 0;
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
      people: peopleNamed(world, scope),
      important: def.important,
      refId: decision.id,
    });
    decision.messageId = msg.id;
    applyEffects(ctx, def.effects, scope, depth);
    return;
  }
  if (!def.silent) {
    const people = peopleNamed(world, scope);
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

/** Fires an event by id from code (systems, tests, debug). Respects exhaustion unless `force`. `actors`: already chosen. */
export function triggerEvent(
  ctx: SimContext,
  eventId: string,
  opts: { force?: boolean; actors?: Record<string, string> } = {},
): boolean {
  const def = eventDef(ctx.data, eventId);
  if (!def || (!opts.force && isExhausted(ctx, def))) return false;
  const scope = prepareEvent(ctx, def, opts.actors && { actors: opts.actors, params: {} });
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
  // Drawn but already known: that was the draw of the day, whether it comes out or not.
  today.count += 1;
  if (isStale(ctx, pick.def) && !ctx.rng.chance(data.balance.events.novelty.staleChance)) return;
  fireEvent(ctx, pick.def, pick.scope);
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
  // What a faction asks (sim/group/demands.ts).
  if (!pending && pendingDemandOf(world, msg)) {
    let result: CommandResult = { ok: true };
    withCashNotice(ctx, msg, () => {
      result = answerDemand(ctx, msg, choiceId, auto);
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
  dropLeaderDecisions(world, data);
  ctx.bus.emit('events:decisionResolved', { eventId: def.id, choiceId: choice.id, auto });
  return { ok: true };
}

/** Closes the decisions of an event without effects: what they ask has been settled another way. */
export function withdrawDecision(world: World, eventId: string): void {
  const withdrawn = world.events.pending.filter((d) => d.eventId === eventId);
  if (withdrawn.length === 0) return;
  world.events.pending = world.events.pending.filter((d) => d.eventId !== eventId);
  for (const m of world.inbox)
    if (withdrawn.some((d) => d.messageId === m.id)) {
      m.resolved = true;
      m.read = true;
    }
}

/** The place of his group has changed: what was offered before is out of date. */
export function withdrawPlaceOffers(world: World, data: GameData): void {
  for (const { eventId } of [...world.events.pending])
    if (eventDef(data, eventId)?.conditions.some((c) => c.type === 'hq' && c.offer)) withdrawDecision(world, eventId);
}

/** The protagonist no longer leads his group: what its leader was asked is not his to answer any more. */
export function dropLeaderDecisions(world: World, data: GameData): void {
  const { groupId } = getProtagonist(world);
  if (groupId !== null && protagonistLeads(world, data, groupId)) return;
  for (const { eventId } of [...world.events.pending]) if (eventDef(data, eventId)?.leaderOnly) withdrawDecision(world, eventId);
}

/** Decisions not answered by expiresOn are resolved with the default choice. */
export function expireDecisions(ctx: SimContext): void {
  const expired = ctx.world.events.pending.filter((d) => d.expiresOn < ctx.world.date);
  for (const d of expired) {
    const res = resolveDecision(ctx, d.messageId, null, true);
    if (!res.ok) ctx.world.events.pending = ctx.world.events.pending.filter((x) => x.id !== d.id);
  }
}
