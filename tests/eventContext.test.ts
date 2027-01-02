import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { PAST_WORDS, type EventDef } from '@/data/schemas/events';
import { addDays, diffDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { personParams } from '@/core/text';
import type { TextParams } from '@/core/world';
import { eventTextKeys, taskTextKeys } from '@/data/contentRefs';
import { paramsOfKeys, templateParams } from '@/data/textCatalog';
import { registerFormatters, resources } from '@/i18n';
import { evaluateCondition } from '@/sim/events/conditions';
import { nextMatch, resolveOpponent } from '@/sim/events/context';
import { applyEffects } from '@/sim/events/effects';
import { eventDef, fireChainedEvent, prepareEvent, resolveDecision, runScheduled } from '@/sim/events/engine';
import { eventsSystem } from '@/sim/events/system';
import { clubDef } from '@/sim/football/defs';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { pairKey } from '@/sim/members/relations';
import { closestFriend, getRivalry, setRivalry } from '@/sim/rivals/relations';
import { ROLE } from '@/data/schemas/content';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { dataWithContent, realData, testContext, type TestContext } from './helpers';

const noScope = { actors: {}, params: {} };

/** Plays (fake result) the followed club's next match and records it as lastMatch. */
function playNext(ctx: TestContext): { matchId: string; opponentId: string } {
  const next = nextMatch(ctx.world, ctx.data);
  if (!next) throw new Error('no next match');
  ctx.setDate(next.date);
  const loc = findMatch(ctx.world, next.matchId);
  if (!loc) throw new Error('match not found');
  loc.match.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null };
  getProtagonist(ctx.world).career.lastMatch = {
    matchId: next.matchId,
    date: next.date,
    home: next.home,
    opponentId: next.clubId,
    outcome: next.home ? 'win' : 'loss',
    attended: true,
  };
  return { matchId: next.matchId, opponentId: next.clubId };
}

describe('hasNextMatch and {opponent}', () => {
  it('hasNextMatch: future match, withinDays, none left', () => {
    const ctx = testContext();
    const next = nextMatch(ctx.world, ctx.data);
    expect(next).not.toBeNull();
    const first = ctx.world.agenda.find((e) => e.kind === 'match');
    expect(next?.matchId).toBe(first?.refId);
    const days = diffDays(ctx.world.date, next?.date ?? ctx.world.date);
    expect(days).toBeGreaterThan(0);
    const ok = (withinDays?: number) =>
      evaluateCondition(
        ctx,
        withinDays === undefined ? { type: 'hasNextMatch' } : { type: 'hasNextMatch', withinDays },
        noScope,
      );
    expect(ok()).toBe(true);
    expect(ok(days)).toBe(true);
    expect(ok(days - 1)).toBe(false);
    // Matchday before kickoff: today's match is still the next one.
    ctx.setDate(next?.date ?? '');
    expect(ok(0)).toBe(true);
    expect(nextMatch(ctx.world, ctx.data)?.matchId).toBe(next?.matchId);
    ctx.world.agenda = [];
    expect(ok()).toBe(false);
    expect(evaluateCondition(ctx, { type: 'not', condition: { type: 'hasNextMatch' } }, noScope)).toBe(true);
  });

  it('resolveOpponent: last match on its day and for "last", next match otherwise', () => {
    const ctx = testContext();
    const played = playNext(ctx);
    const after = nextMatch(ctx.world, ctx.data);
    expect(after?.matchId).not.toBe(played.matchId);
    // Evening of the match day: the match just played.
    expect(resolveOpponent(ctx.world, ctx.data, 'auto')).toBe(played.opponentId);
    expect(resolveOpponent(ctx.world, ctx.data, 'next')).toBe(after?.clubId);
    // The day after: auto -> next match, last -> still the one played.
    ctx.setDate(addDay(ctx.world.date));
    expect(resolveOpponent(ctx.world, ctx.data, 'auto')).toBe(after?.clubId);
    expect(resolveOpponent(ctx.world, ctx.data, 'last')).toBe(played.opponentId);
    ctx.world.agenda = [];
    expect(resolveOpponent(ctx.world, ctx.data, 'next')).toBeNull();
  });

  it('events: post-match events name the last opponent, others the next; unresolved -> not eligible', () => {
    const data = dataWithContent([
      {
        id: 't-post',
        conditions: [{ type: 'recentResult', results: ['win', 'draw', 'loss'], withinDays: 5 }],
        effects: [{ type: 'chain', eventId: 't-chain', delayDays: 3 }],
      },
      { id: 't-pre', conditions: [] },
      { id: 't-chain', phase: 'chain' },
      { id: 't-plain', conditions: [] },
    ]);
    for (const id of ['t-post', 't-pre', 't-chain'])
      data.text.params[`event.${id}.body`] = ['opponent', 'club'];
    const ctx = testContext(data);
    const played = playNext(ctx);
    const next = nextMatch(ctx.world, data);
    const name = (id: string) => clubDef(data, id).name;
    const prep = (id: string, parent?: Parameters<typeof prepareEvent>[2]) =>
      prepareEvent(ctx, eventDef(data, id) as NonNullable<ReturnType<typeof eventDef>>, parent);

    ctx.setDate(addDay(ctx.world.date)); // day after the match
    const post = prep('t-post');
    expect(post?.params.opponent).toBe(name(played.opponentId));
    expect(prep('t-pre')?.params.opponent).toBe(name(next?.clubId ?? ''));
    // A chained event keeps the parent's opponent even days later.
    expect(prep('t-chain', post ?? undefined)?.params.opponent).toBe(name(played.opponentId));

    // No match left: events that need {opponent} are not eligible, the others are.
    ctx.world.agenda = [];
    expect(prep('t-pre')).toBeNull();
    expect(prep('t-plain')).not.toBeNull();
    expect(prep('t-post')?.params.opponent).toBe(name(played.opponentId));
  });

  it("matchday home/away uses today's match even after it is played", () => {
    const ctx = testContext();
    playNext(ctx);
    const home = getProtagonist(ctx.world).career.lastMatch?.home;
    expect(evaluateCondition(ctx, { type: 'matchday', value: true, home: home ?? true }, noScope)).toBe(true);
    expect(evaluateCondition(ctx, { type: 'matchday', value: true, home: !home }, noScope)).toBe(false);
  });
});

describe('relations between fanbases: condition, {friend}, effects', () => {
  const rivalry = (w: 'match' | 'friend', types: ('twinned' | 'friendly' | 'neutral' | 'rival' | 'hatred')[], range = {}) =>
    ({ type: 'rivalry', with: w, types, ...range }) as const;
  /** The followed club without any friend. */
  function alone(data = realData()): TestContext {
    const ctx = testContext(data);
    const { world } = ctx;
    for (const r of Object.values(world.rivalries))
      if ((r.a === world.followedClubId || r.b === world.followedClubId) && r.value > 0) setRivalry(world, data, r.a, r.b, 0);
    return ctx;
  }
  const others = (ctx: TestContext) =>
    Object.keys(ctx.world.clubs).filter((id) => id !== ctx.world.followedClubId && id !== nextMatch(ctx.world, ctx.data)?.clubId);
  const us = (ctx: TestContext) => ctx.world.followedClubId;

  it('the closest friend is the best relation, ties by id', () => {
    const ctx = alone();
    const [a, b, c] = others(ctx).sort() as [string, string, string];
    expect(closestFriend(ctx.world, us(ctx))).toBeNull();
    setRivalry(ctx.world, ctx.data, us(ctx), c, 45);
    setRivalry(ctx.world, ctx.data, us(ctx), b, 45);
    setRivalry(ctx.world, ctx.data, us(ctx), a, 20);
    expect(closestFriend(ctx.world, us(ctx))).toBe(b);
    setRivalry(ctx.world, ctx.data, us(ctx), c, 85);
    expect(closestFriend(ctx.world, us(ctx))).toBe(c);
  });

  it('condition: type and value of the opponent or of the friend; false without one', () => {
    const ctx = alone();
    const next = nextMatch(ctx.world, ctx.data)!.clubId;
    const [friend] = others(ctx) as [string];
    const holds = (c: ReturnType<typeof rivalry>) => evaluateCondition(ctx, c, noScope);
    const all = ['twinned', 'friendly', 'neutral', 'rival', 'hatred'] as const;
    expect(holds(rivalry('friend', [...all]))).toBe(false);
    setRivalry(ctx.world, ctx.data, us(ctx), next, 20);
    expect(holds(rivalry('match', ['neutral']))).toBe(true);
    expect(holds(rivalry('match', ['neutral'], { min: 20 }))).toBe(true);
    expect(holds(rivalry('match', ['neutral'], { min: 21 }))).toBe(false);
    expect(holds(rivalry('match', ['neutral'], { max: 19 }))).toBe(false);
    expect(holds(rivalry('match', ['twinned', 'friendly']))).toBe(false);
    setRivalry(ctx.world, ctx.data, us(ctx), friend, 85);
    expect(holds(rivalry('friend', ['twinned']))).toBe(true);
    expect(holds(rivalry('friend', ['friendly']))).toBe(false);
    ctx.world.agenda = [];
    expect(holds(rivalry('match', [...all]))).toBe(false);
  });

  it('an answer given days later hits the fanbase named in the text, also through chains', () => {
    const favour = (opponent: 'match' | 'friend') => ({ type: 'rivalry', kind: 'favour', opponent });
    const data = dataWithContent([
      {
        id: 't-ask',
        conditions: [rivalry('match', ['neutral']), rivalry('friend', ['friendly', 'twinned'])],
        choices: [
          { id: 'both', effects: [favour('match'), favour('friend'), { type: 'chain', eventId: 't-later', delayDays: 3 }] },
        ],
      },
      { id: 't-later', phase: 'chain', silent: true, conditions: [rivalry('friend', ['friendly', 'twinned'])], effects: [favour('match'), favour('friend')] },
    ]);
    data.text.params['event.t-ask.body'] = ['opponent', 'friend'];
    const ctx = alone(data);
    const { world } = ctx;
    const [friend, newFriend] = others(ctx) as [string, string];
    const opponent = nextMatch(world, data)!.clubId;
    setRivalry(world, data, us(ctx), opponent, 0);
    setRivalry(world, data, us(ctx), friend, 45);
    expect(fireChainedEvent(ctx, 't-ask', { actors: {}, params: {} }, 0)).toBe(true);
    const decision = world.events.pending[0]!;
    expect(decision.scope.params).toMatchObject({ opponent: clubDef(data, opponent).name, friend: clubDef(data, friend).name });
    expect(decision.scope.clubs).toEqual({ opponent, friend });

    // The match is played and somebody else becomes our closest friend.
    world.agenda = world.agenda.slice(1);
    world.agenda = world.agenda.filter((e) => e.refId !== nextMatch(world, data)?.matchId || nextMatch(world, data)?.clubId !== opponent);
    expect(nextMatch(world, data)!.clubId).not.toBe(opponent);
    setRivalry(world, data, us(ctx), newFriend, 85);
    const kinds = (id: string) => (world.rivalries[pairKey(us(ctx), id)]?.history ?? []).map((h) => h.kind);
    resolveDecision(ctx, decision.messageId, 'both');
    expect([kinds(opponent), kinds(friend), kinds(newFriend)]).toEqual([['favour'], ['favour'], []]);
    ctx.setDate(addDays(world.date, 3));
    runScheduled(ctx);
    expect([kinds(opponent), kinds(friend), kinds(newFriend)]).toEqual([['favour', 'favour'], ['favour', 'favour'], []]);
    // Without the ids (older saves): whoever it is today.
    applyEffects(ctx, [{ type: 'rivalry', kind: 'favour', opponent: 'friend' }], noScope);
    expect(kinds(newFriend)).toEqual(['favour']);
    expect(getRivalry(world, data, us(ctx), newFriend).value).toBeGreaterThan(85);
  });

  it('an actor called friend is a person, not the fanbase', () => {
    const actors = { friend: { pick: 'groupMember' } };
    const data = dataWithContent([
      { id: 't-person', actors, choices: [{ id: 'ok', effects: [{ type: 'chain', eventId: 't-fans' }, { type: 'chain', eventId: 't-same' }] }] },
      { id: 't-fans', phase: 'chain' },
      { id: 't-same', phase: 'chain', actors },
    ]);
    for (const id of ['t-person', 't-fans', 't-same']) data.text.params[`event.${id}.body`] = ['friend'];
    const ctx = alone(data);
    const prep = (id: string, parent?: Parameters<typeof prepareEvent>[2]) => prepareEvent(ctx, eventDef(data, id)!, parent);
    const person = prep('t-person')!;
    const name = person.params.friend;
    expect(person.clubs).toBeUndefined();
    expect(prep('t-fans', person)).toBeNull();
    const [club] = others(ctx) as [string];
    setRivalry(ctx.world, data, us(ctx), club, 85);
    const fans = prep('t-fans', person)!;
    expect(fans.params.friend).toBe(clubDef(data, club).name);
    expect(prep('t-same', person)!.params.friend).toBe(name);
    expect(prep('t-same', fans)!.params.friend).not.toBe(clubDef(data, club).name);
  });

  it('the shipped events about friends need one', () => {
    const data = realData();
    const usesFriend = data.events.filter(
      // A call for help is asked from code, which says who the friend is (sim/rivals/allyCall.ts, tests/honour.test.ts).
      (e) => !e.id.startsWith('hn-call-') && !('friend' in e.actors) && paramsOfKeys(data.text, eventTextKeys(e)).includes('friend'),
    );
    expect(usesFriend.map((e) => e.id)).toEqual(
      expect.arrayContaining(['friends-call', 'friends-call-ride', 'friends-doubt', 'friends-dinner', 'friendly-visit']),
    );
    /** Only the conditions on the friendship: the rest (month, role, chance) is not the point here. */
    const ready = (ctx: TestContext, id: string) => {
      const def = structuredClone(eventDef(data, id)!);
      def.conditions = def.conditions.filter((c) => c.type === 'rivalry');
      expect(def.conditions.length, id).toBe(1);
      return prepareEvent(ctx, def);
    };
    for (const { id } of usesFriend) {
      const ctx = alone();
      grantProtagonistRole(ctx, 'card-holder');
      grantProtagonistRole(ctx, ROLE.externalRelationsHead);
      const [friend] = others(ctx) as [string];
      expect(ready(ctx, id), id).toBeNull();
      setRivalry(ctx.world, data, us(ctx), friend, 85);
      const scope = ready(ctx, id);
      expect(scope?.params.friend, id).toBe(clubDef(data, friend).name);
      expect(scope?.clubs?.friend, id).toBe(friend);
    }
  });
});

const addDay = (date: string): string => addDays(date, 1);

describe('quiet start (balance events.noEventsDays)', () => {
  it('holds back pass events without allowEarly; chains and allowEarly fire', () => {
    const data = dataWithContent([
      {
        id: 'early',
        forced: true,
        allowEarly: true,
        silent: true,
        effects: [{ type: 'chain', eventId: 'kid' }],
      },
      { id: 'kid', phase: 'chain', silent: true },
      { id: 'late', forced: true, silent: true },
    ]);
    data.balance.events.noEventsDays = 7;
    const engine = GameEngine.newGame(3, data, { systems: [eventsSystem] });
    const h = engine.world.events.history;
    expect(h.early?.lastFired).toBe('2026-07-01');
    expect(h.kid?.lastFired).toBe('2026-07-01');
    for (let i = 0; i < 6; i++) engine.advanceOneDay(); // 07-07
    expect(h.late).toBeUndefined();
    engine.advanceOneDay(); // 07-08: day 7 of the career
    expect(h.late?.lastFired).toBe('2026-07-08');
  });

  it('with the shipped content only allowEarly or chained events fire in the first days', () => {
    const data = realData();
    const engine = GameEngine.newGame(5, data);
    for (let i = 1; i < data.balance.events.noEventsDays; i++) engine.advanceOneDay();
    for (const id of Object.keys(engine.world.events.history)) {
      const def = eventDef(data, id);
      expect(def?.allowEarly || def?.phase === 'chain', id).toBe(true);
    }
  });
});

describe('shipped texts render without raw placeholders', () => {
  const data = realData();
  const PERSON = ['Mario Rossi', 'Giulia Bianchi'] as const;

  /** What buildParams can provide for any event (group, leader and opponent resolved). */
  function standardParams(gender: 'm' | 'f'): TextParams {
    const club = data.world.clubs.clubs[0];
    const rival = data.world.clubs.clubs[1];
    return {
      ...personParams('protagonist', gender === 'm' ? PERSON[0] : PERSON[1], gender),
      ...personParams('leader', 'Franco Neri', 'm'),
      ...personParams('otherLeader', 'Paola Verdi', gender),
      ...personParams('partner', gender === 'm' ? 'Andrea' : 'Chiara', gender),
      woman: 'Elena',
      man: 'Dario',
      otherGroup: 'Armata',
      thirdGroup: 'Legione',
      slo: 'Marta Riva',
      president: 'Ugo Bassi',
      coach: 'Piero Galli',
      protagonistFirst: gender === 'm' ? 'Mario' : 'Giulia',
      club: club?.name ?? 'X',
      city: club?.city ?? 'Y',
      group: 'Fedelissimi',
      opponent: rival?.name ?? 'Z',
      friend: data.world.clubs.clubs[2]?.name ?? 'W',
      context: gender,
    };
  }
  /** Params about the place and the material of the group (sim/group/hqEvents.ts, equipmentEvents.ts, sim/economy/merchEvents.ts, accountsEvents.ts) and the measures of the government: only events that ask for one can use them. */
  function placeParams(e: EventDef): TextParams {
    const asked = e.conditions.flatMap((c) => (c.type === 'hq' ? [c] : []));
    return {
      ...(asked.some((c) => c.value) && { rent: 150 }),
      ...(asked.some((c) => c.owed) && { owed: 90 }),
      ...(e.conditions.some((c) => c.type === 'equipment' && c.missing) && { missing: '$t(equipment.list.flag-drum)', missingCost: 180 }),
      ...(e.conditions.some((c) => c.type === 'merch' && c.canOrder) && { scarfCost: 150, hoodieCost: 180, tshirtCost: 140 }),
      ...(e.conditions.some((c) => c.type === 'merch' && c.min) && { pieces: 30 }),
      ...(e.conditions.some((c) => c.type === 'accounts' && c.noReceipt) && { noReceipt: 60 }),
      ...(e.conditions.some((c) => c.type === 'accounts' && c.caught && c.caught !== 'nobody') && { stolen: 120 }),
      ...(e.conditions.some((c) => c.type === 'merch' && c.old) && { oldPieces: 40 }),
      ...(e.conditions.some((c) => c.type === 'fundraiser' && c.partyIn) && { partyDay: '2026-10-08' }),
      ...(e.conditions.some((c) => c.type === 'measure') && { measure: '$t(politics.kind.fanCard.name)' }),
      ...(e.conditions.some((c) => c.type === 'honourReason') && { honourClub: data.world.clubs.clubs[4]?.name ?? 'U' }),
      ...(e.conditions.some((c) => c.type === 'banned') && { bannedCount: 4 }),
      ...(e.conditions.some((c) => c.type === 'dealings' && (c.on || c.offer)) && { broker: 'Ferri', offerMonthly: 45, exitCost: 380 }),
      // The national campaign and the truces: from their conditions, or asked from code (sim/movement/campaign.ts, sim/rivals/truces.ts).
      ...((e.conditions.some((c) => (c.type === 'movement' && c.on) || c.type === 'movementOver') || /^mv-(start|truce)-/.test(e.id)) && { cause: '$t(movementUi.cause.prices)' }),
      ...((e.conditions.some((c) => c.type === 'truce' && (c.on || c.brokenBy)) || e.id.startsWith('mv-truce-')) && {
        truceClub: data.world.clubs.clubs[5]?.name ?? 'T',
        truceUntil: '2026-10-08',
      }),
      // Asked from code (sim/rivals/allyCall.ts).
      ...(e.id.startsWith('hn-call-') && { callDay: '2026-10-08', callCost: 240 }),
      // What the match offered costs him (prepareEvent).
      ...(JSON.stringify(e.choices).includes('"price":"fare"') && { fare: 51 }),
      ...(asked.some((c) => c.offer) && { newPlace: '$t(hqPlace.a.small)', newRent: 150, newCost: 450 }),
    };
  }
  /** Who or what a condition `past` is about: the event that asks for it, and the steps that follow from it. */
  function pastParams(e: EventDef): TextParams {
    const before = data.events.filter((x) => JSON.stringify(x.choices).includes(`"eventId":"${e.id}"`)).map(pastParams);
    const words = e.conditions.flatMap((c) => (c.type === 'past' ? [PAST_WORDS[c.fact]] : []));
    return {
      ...Object.assign({}, ...before),
      ...(words.includes('former') && { former: 'Aldo Neri', former_g: 'm' }),
      ...(words.includes('pastClub') && { pastClub: data.world.clubs.clubs[3]?.name ?? 'V' }),
    };
  }
  function withActors(base: TextParams, names: readonly string[], gender: 'm' | 'f'): TextParams {
    const p = { ...base };
    names.forEach((n, i) => Object.assign(p, personParams(n, `Attore${i} Prova`, gender)));
    return p;
  }
  function expand(keys: readonly string[]): string[] {
    return keys.flatMap((k) => {
      const n = data.text.variants[k] ?? 0;
      return n === 0 ? [k] : Array.from({ length: n }, (_, i) => `${k}.v${i + 1}`);
    });
  }

  it('every param used by event/task texts is one the engine can provide', () => {
    const std = Object.keys(standardParams('m'));
    const bad: string[] = [];
    for (const e of data.events) {
      const allowed = new Set(Object.keys(withActors({ ...standardParams('m'), ...placeParams(e), ...pastParams(e) }, Object.keys(e.actors), 'm')));
      for (const n of paramsOfKeys(data.text, eventTextKeys(e)))
        if (!allowed.has(n)) bad.push(`event ${e.id}: {${n}}`);
      // {partner} exists only while he is in a couple.
      const couple = e.conditions.some((c) => c.type === 'partner' && c.value);
      if (!couple && paramsOfKeys(data.text, eventTextKeys(e)).includes('partner')) bad.push(`event ${e.id}: {partner} for a single`);
    }
    for (const t of data.tasks) {
      const allowed = new Set([...std, 'due', 'supervisor', 'supervisor_g']);
      for (const n of paramsOfKeys(data.text, taskTextKeys(t)))
        if (!allowed.has(n)) bad.push(`task ${t.id}: {${n}}`);
    }
    expect(bad).toEqual([]);
  });

  it('renders every event, message, news and task text (m/f) with no {param} left', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      resources,
      lng: 'it',
      interpolation: { prefix: '{', suffix: '}', escapeValue: false },
      // Keep unresolved placeholders visible instead of rendering them empty.
      missingInterpolationHandler: (_text: string, match: RegExpExecArray) => match[0],
    });
    registerFormatters(i18n);
    const bad: string[] = [];
    const check = (key: string, params: TextParams) => {
      const out = i18n.t(key, params);
      if (out === key || /[{}]/.test(out) || templateParams(out).length > 0) bad.push(`${key}: ${out}`);
    };
    for (const g of ['m', 'f'] as const) {
      for (const e of data.events) {
        const params = withActors({ ...standardParams(g), ...placeParams(e), ...pastParams(e) }, Object.keys(e.actors), g);
        for (const key of expand(eventTextKeys(e))) check(key, params);
      }
      for (const t of data.tasks) {
        const params = { ...withActors(standardParams(g), ['supervisor'], g), due: '2026-08-10' };
        for (const key of expand(taskTextKeys(t))) check(key, params);
      }
    }
    expect(bad).toEqual([]);
  });
});
