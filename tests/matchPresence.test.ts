/** What an event says about being at a match is what happens: he goes, or he does not, and only for that match (effects attendMatch, skipMatch). */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { Effect } from '@/data/schemas/events';
import { matchCost, plansToAttend } from '@/sim/career/attendance';
import { affiliatedGroup, nextMatch, type FollowedMatchRef } from '@/sim/events/context';
import { applyEffect, applyEffects } from '@/sim/events/effects';
import { eventDef, resolveDecision, triggerEvent } from '@/sim/events/engine';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { protagonistTravels } from '@/sim/trips/journey';
import type { TripPlan } from '@/sim/trips/types';
import { answerPending, realData, testContext, type TestContext } from './helpers';

const data = realData();

type Kind = 'home' | 'away';
/** Which match every choice gives up. first: the match of the day, or the one before the match given up. */
const CASES: { event: string; choice: string; other: string; first: Kind; givenUp: Kind }[] = [
  { event: 'heavy-rain', choice: 'stay', other: 'go', first: 'home', givenUp: 'home' },
  { event: 'transport-strike', choice: 'skip', other: 'bus', first: 'away', givenUp: 'away' },
  { event: 'ticket-price-hike', choice: 'boycott', other: 'sign', first: 'away', givenUp: 'home' },
  { event: 'away-ticket-queue', choice: 'skip', other: 'friend', first: 'home', givenUp: 'away' },
];

/** League fixtures of the followed club from November on: every event of the table can happen then. */
function fixtures(ctx: Pick<TestContext, 'world'>): FollowedMatchRef[] {
  const { world } = ctx;
  return world.agenda.flatMap((a) => {
    const m = a.kind === 'match' && a.date >= '2026-11-01' && a.refId ? findMatch(world, a.refId)?.match : undefined;
    if (!m || (m.home !== world.followedClubId && m.away !== world.followedClubId)) return [];
    const home = m.home === world.followedClubId;
    return [{ matchId: m.id, date: m.date, clubId: home ? m.away : m.home, home, played: false, kickoff: m.kickoff, hostId: m.home }];
  });
}

/** Goes to every match, with money and a friend in the group. */
function regular(ctx: TestContext): void {
  const p = getProtagonist(ctx.world);
  p.personalMoney = 1000;
  for (const f of fixtures(ctx)) p.career.matchPlan[f.matchId] = true;
  const friend = affiliatedGroup(ctx.world)!.memberIds.find((id) => id !== p.id)!;
  changeRelation(ctx.world, p.id, friend, 60);
}

function answer(ctx: TestContext, eventId: string, choice: string): void {
  expect(triggerEvent(ctx, eventId, { force: true }), `${eventId} not eligible`).toBe(true);
  const pending = ctx.world.events.pending.find((d) => d.eventId === eventId)!;
  expect(resolveDecision(ctx, pending.messageId, choice)).toEqual({ ok: true });
}

const missed = (ctx: TestContext): string[] => {
  const p = getProtagonist(ctx.world);
  return fixtures(ctx)
    .filter((f) => !plansToAttend(ctx.world, p, findMatch(ctx.world, f.matchId)!.match))
    .map((f) => f.matchId);
};

describe('giving up a match', () => {
  it.each(CASES)('$event / $choice: only the right match is given up', ({ event, choice, other, first, givenUp }) => {
    const ctx = testContext(data, 3);
    regular(ctx);
    const list = fixtures(ctx);
    const today = list.findIndex((f, i) => f.home === (first === 'home') && (first === givenUp || list[i + 1]?.home === (givenUp === 'home')));
    ctx.setDate(list[today]!.date);
    const expected = list[first === givenUp ? today : today + 1]!;

    answer(ctx, event, other);
    expect(missed(ctx)).toEqual([]);
    answer(ctx, event, choice);
    expect(missed(ctx)).toEqual([expected.matchId]);
  });

  it('the boycott on the day of a home match is about that match', () => {
    const ctx = testContext(data, 3);
    regular(ctx);
    const today = fixtures(ctx).find((f) => f.home)!;
    ctx.setDate(today.date);
    answer(ctx, 'ticket-price-hike', 'boycott');
    expect(missed(ctx)).toEqual([today.matchId]);
  });

  it('nothing to give up when no such match is left', () => {
    const ctx = testContext(data, 3);
    const p = getProtagonist(ctx.world);
    ctx.world.agenda = ctx.world.agenda.filter((a) => a.kind !== 'match');
    for (const home of [undefined, true, false])
      applyEffect(ctx, { type: 'skipMatch', which: 'next', home }, { actors: {}, params: {}, eventId: 'test' });
    expect(p.career.matchPlan).toEqual({});
  });
});

/** Plays from November to the match given up, answering `choice` on the right day; which matches was he at? */
function playThrough(c: (typeof CASES)[number], choice: string): { kind: Kind; attended: boolean }[] {
  // Any other event that asks whether he goes would have the last word on the same match: only this one is left.
  const only = { ...data, events: data.events.filter((e) => e.id === c.event || !mentions(e.choices.flatMap((x) => x.effects))) };
  const engine = GameEngine.newGame(4, only, {}, {});
  const { ctx } = engine as unknown as { ctx: TestContext };
  const world = (): World => ctx.world;
  const seen: { kind: Kind; attended: boolean }[] = [];
  let answered = false;
  for (let i = 0; i < 220; i++) {
    while (answerPending(engine)) void 0;
    const p = getProtagonist(world());
    p.personalMoney = 1000;
    p.career.seasonTicketSeason = world().season;
    p.status.injuryUntil = null;
    p.status.daspo = null;
    if (!answered) {
      const next = nextMatch(world(), data);
      const after = nextMatch(world(), data, 1);
      const right = next?.date === world().date && next.home === (c.first === 'home') && (c.first === c.givenUp || after?.home === (c.givenUp === 'home'));
      if (right && world().date >= '2026-11-01') {
        regular(ctx);
        answer(ctx, c.event, choice);
        answered = true;
      }
    }
    const before = p.career.lastMatch?.matchId;
    engine.advanceOneDay();
    const last = getProtagonist(world()).career.lastMatch;
    if (!answered || !last || last.matchId === before) continue;
    seen.push({ kind: last.home ? 'home' : 'away', attended: last.attended });
    if (seen.length === (c.first === c.givenUp ? 1 : 2)) return seen;
  }
  throw new Error(`${c.event}: match not played`);
}

/* ------------------------------------------------------------ every event */

type Target = 'today' | 'home' | 'away';
/** event / choice [/ outcome]: does he go, to which match, and what he pays at once for it (fare: all that it costs him). */
const PRESENCE: Record<string, { goes: boolean; match: Target; price?: number | 'fare' }> = {
  'away-ticket-queue/queue/queueOk': { goes: true, match: 'away', price: 25 },
  'away-ticket-queue/queue/queueFail': { goes: false, match: 'away' },
  'away-ticket-queue/friend': { goes: true, match: 'away', price: 25 },
  'away-ticket-queue/skip': { goes: false, match: 'away' },
  'away-trip-offer/join': { goes: true, match: 'away', price: 'fare' },
  'exam-week/study': { goes: false, match: 'today' },
  'exam-week/both': { goes: true, match: 'today' },
  'exam-week/match': { goes: true, match: 'today' },
  'father-old-scarf/match': { goes: true, match: 'home' },
  'freezing-midweek/go': { goes: true, match: 'today' },
  'freezing-midweek/late': { goes: true, match: 'today' },
  'freezing-midweek/skip': { goes: false, match: 'today' },
  'heavy-rain/go': { goes: true, match: 'today' },
  'heavy-rain/stay': { goes: false, match: 'today' },
  'pa-anniversary-derby/home': { goes: false, match: 'home' },
  'partner-sunday/stay': { goes: false, match: 'today' },
  'partner-sunday/both': { goes: true, match: 'today' },
  'partner-sunday/match': { goes: true, match: 'today' },
  'partner-daspo/out': { goes: false, match: 'today' },
  'saturday-shift/accept': { goes: false, match: 'today' },
  'ticket-price-hike/boycott': { goes: false, match: 'home' },
  'ticket-tout/buy/buyOk': { goes: true, match: 'today', price: 45 },
  'ticket-tout/buy/buyBad': { goes: false, match: 'today', price: 45 },
  'transport-strike/car/carOk': { goes: true, match: 'today', price: 30 },
  'transport-strike/car/carBad': { goes: false, match: 'today', price: 30 },
  'transport-strike/bus': { goes: true, match: 'today', price: 20 },
  'transport-strike/skip': { goes: false, match: 'today' },
  'transport-strike/wait/waitOk': { goes: true, match: 'today' },
  'transport-strike/wait/waitBad': { goes: false, match: 'today' },
  'yr-sunday-morning/home': { goes: false, match: 'home' },
  'yr-wedding-day/church': { goes: false, match: 'home' },
};
/** Events of the partner that give up "the next match", whichever it is (tests/partner.test.ts). */
const NEXT_ONE = /^partner-(crisis|trial)/;

const aboutMatch = (e: Effect): boolean => e.type === 'attendMatch' || e.type === 'skipMatch';
/** At any depth: in a random outcome, a check, later. */
const mentions = (list: readonly Effect[]): boolean => /"type":"(attendMatch|skipMatch)"/.test(JSON.stringify(list));

/** The effects that really run when the story ends with `outcome` (undefined: the only ending). */
function ending(effects: readonly Effect[], outcome: string | undefined): Effect[] {
  const tells = (list: readonly Effect[]): boolean => outcome === undefined || JSON.stringify(list).includes(`.outcome.${outcome}"`);
  return effects.flatMap((e): Effect[] => {
    if (e.type === 'random') return ending(e.outcomes.find((o) => tells(o.effects))!.effects, outcome);
    if (e.type === 'check') return ending(tells(e.success) ? e.success : e.failure, outcome);
    return [e];
  });
}

describe('every event that says whether he goes', () => {
  it.each(Object.entries(PRESENCE))('%s', (key, { goes, match, price: asked = 0 }) => {
    const [event, choice, outcome] = key.split('/') as [string, string, string | undefined];
    // Wages (saturday-shift) are not about the match.
    const effects = ending(eventDef(data, event)!.choices.find((c) => c.id === choice)!.effects, outcome).filter(
      (e) => !(e.type === 'money' && e.delta > 0),
    );
    expect(effects.filter(aboutMatch)).toHaveLength(1);

    const ctx = testContext(data, 3);
    regular(ctx);
    const p = getProtagonist(ctx.world);
    const list = fixtures(ctx);
    // The match before the target is of the other kind, unless it is about today.
    const at = match === 'today' ? 0 : list.findIndex((f, i) => i > 0 && f.home === (match === 'home') && list[i - 1]!.home !== f.home);
    ctx.setDate(list[match === 'today' ? 0 : at - 1]!.date);
    for (const f of list) p.career.matchPlan[f.matchId] = !goes;
    const friend = affiliatedGroup(ctx.world)!.memberIds.find((id) => id !== p.id)!;
    const target = findMatch(ctx.world, list[at]!.matchId)!.match;
    const [money, cost] = [p.personalMoney, matchCost(ctx.world, data, p, target)];
    const price = asked === 'fare' ? cost : asked;

    applyEffects(ctx, effects, { actors: { friend, mate: friend }, params: asked === 'fare' ? { fare: cost } : {}, eventId: event });
    expect(fixtures(ctx).filter((f) => p.career.matchPlan[f.matchId] === goes).map((f) => f.matchId)).toEqual([target.id]);
    // What he pays now is taken off the cost of the day, unless the money is simply lost.
    expect(p.personalMoney).toBe(money - price);
    expect(matchCost(ctx.world, data, p, target)).toBe(goes ? Math.max(0, cost - price) : cost);
  });

  it('is in the table', () => {
    const found = data.events.flatMap((e) =>
      e.choices.filter((c) => mentions(c.effects)).map((c) => `${e.id}/${c.id}`),
    );
    const known = new Set(Object.keys(PRESENCE).map((k) => k.split('/').slice(0, 2).join('/')));
    expect(found.filter((k) => !known.has(k) && !NEXT_ONE.test(k))).toEqual([]);
  });
});

describe('a match paid ahead', () => {
  it('counts for the share of the group trip too', () => {
    const ctx = testContext(data, 3);
    regular(ctx);
    const p = getProtagonist(ctx.world);
    const { match } = findMatch(ctx.world, fixtures(ctx).find((f) => !f.home)!.matchId)!;
    const travel = { status: 'planned', perHead: 30 } as TripPlan;
    p.personalMoney = 10;
    expect(protagonistTravels(ctx.world, match, travel)).toBe(false);
    p.career.paidAhead[match.id] = 25;
    expect(protagonistTravels(ctx.world, match, travel)).toBe(true);
  });

  it('nothing is paid when there is no such match', () => {
    const ctx = testContext(data, 3);
    const p = getProtagonist(ctx.world);
    p.personalMoney = 100;
    ctx.world.agenda = ctx.world.agenda.filter((a) => a.kind !== 'match');
    applyEffect(ctx, { type: 'attendMatch', which: 'next', home: false, price: 25 }, { actors: {}, params: {}, eventId: 'test' });
    expect([p.personalMoney, p.career.matchPlan, p.career.paidAhead]).toEqual([100, {}, {}]);
  });

  it('on the day he pays the rest, once, and nothing is left behind', () => {
    const engine = GameEngine.newGame(4, data, {}, {});
    const { ctx } = engine as unknown as { ctx: TestContext };
    const p = getProtagonist(ctx.world);
    while (ctx.world.date < '2026-09-20' || nextMatch(ctx.world, data)?.home !== false) {
      while (answerPending(engine)) void 0;
      p.personalMoney = 1000;
      engine.advanceOneDay();
    }
    while (answerPending(engine)) void 0;
    const next = nextMatch(ctx.world, data)!;
    const { match } = findMatch(ctx.world, next.matchId)!;
    delete p.career.matchPlan[next.matchId];
    p.career.paidAhead = {};
    p.status.injuryUntil = null;
    p.status.daspo = null;
    applyEffect(ctx, { type: 'attendMatch', which: 'next', home: false, price: 25 }, { actors: {}, params: {}, eventId: 'test' });
    expect(p.career.paidAhead).toEqual({ [next.matchId]: 25 });
    while (ctx.world.date < next.date) {
      engine.advanceOneDay();
      while (answerPending(engine)) void 0;
    }
    p.career.matchPlan[next.matchId] = true;
    p.status.injuryUntil = null;
    p.status.daspo = null;
    p.personalMoney = 1000;
    const rest = matchCost(ctx.world, data, p, match);
    expect(rest).toBeGreaterThan(0);
    engine.advanceOneDay();
    expect(p.career.lastMatch).toMatchObject({ matchId: next.matchId, attended: true });
    expect(p.personalMoney).toBe(1000 - rest);
    expect([p.career.matchPlan[next.matchId], p.career.paidAhead]).toEqual([undefined, {}]);
  }, 60_000);
});

describe('in a real career', () => {
  it.each(CASES)('$event / $choice: absent at the match given up, present at the others', (c) => {
    const between = c.first === c.givenUp ? [] : [{ kind: c.first, attended: true }];
    expect(playThrough(c, c.choice)).toEqual([...between, { kind: c.givenUp, attended: false }]);
    expect(playThrough(c, c.other)).toEqual([...between, { kind: c.givenUp, attended: true }]);
  }, 120_000);

  it('every choice of the table exists', () => {
    for (const { event, choice, other } of CASES)
      expect(eventDef(data, event)?.choices.map((c) => c.id)).toEqual(expect.arrayContaining([choice, other]));
  });
});
