/** Events set at the stadium or on the way there and back only happen to who is there (conditions goesToMatch, activityToday). */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { Condition, EventDef } from '@/data/schemas/events';
import { absenceReason, goesToday, type AbsenceReason } from '@/sim/career/attendance';
import type { ClashRecord } from '@/sim/clashes/types';
import { evaluateCondition } from '@/sim/events/conditions';
import { nextMatch, todaysMatch } from '@/sim/events/context';
import { eventDef, fireEvent, prepareEvent, resolveDecision } from '@/sim/events/engine';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import type { TripPlan } from '@/sim/trips/types';
import { answerPending, realData, testContext, type TestContext } from './helpers';

const data = realData();
const noScope = { actors: {}, params: {} };
const NOT_THERE: AbsenceReason[] = ['none', 'daspo', 'injured', 'banned', 'money'];

/** A flag of the match just played or of a clash of today. */
const dayFlag = (c: Condition): boolean => c.type === 'flag' && /^(mday\.|clash\.(today|outflow)$)/.test(c.key) && c.set !== false;
/** Asks for a match day (or the day of a clash), at any depth. */
const onTheDay = (list: readonly Condition[]): boolean =>
  list.some((c) => (c.type === 'any' ? onTheDay(c.conditions) : (c.type === 'matchday' && c.value) || dayFlag(c)));
const saysThere = (c: Condition): boolean => (c.type === 'goesToMatch' && c.value) || (c.type === 'activityToday' && c.activity !== 'hub');

const decisions = data.events.filter((e) => e.choices.length > 0);
const stadium = decisions.filter((e) => e.conditions.some(saysThere));

/** Decisions of a match day that are not set at the stadium, or that must reach who is not going too. */
const ELSEWHERE: Record<string, string> = {
  'heavy-rain': 'decides whether he goes',
  'freezing-midweek': 'decides whether he goes',
  'transport-strike': 'decides whether he goes',
  'saturday-shift': 'decides whether he goes',
  'exam-week': 'decides whether he goes',
  'partner-sunday': 'decides whether he goes',
  'ticket-tout': 'decides whether he goes: for who has no ticket',
  'lw-daspo-outside': 'for who is kept out',
  'partner-daspo': 'for who is kept out',
  'club-outside-gates': 'the sector is closed: he is outside with the group',
  'colleague-rival-fan': 'at work',
  'online-taunt': 'on the phone',
  'matchday-club-call': 'on the phone',
  'matchday-questura-talk': 'at the questura',
  'cl-hurt-friend': 'at the hospital',
  'cl-legal-fund': 'at the hub',
  'cl-revenge-talk': 'near the hub',
  'cl-truce-message': 'on the phone',
};

/** The day of a match of the followed club that he goes to, before kick-off. */
function matchMorning(home = true): TestContext {
  const ctx = testContext(data, 3);
  const { world } = ctx;
  const p = getProtagonist(world);
  p.personalMoney = 1000;
  ctx.setDate(world.agenda.flatMap((a) => (a.kind === 'match' && a.date >= '2026-11-01' ? [a.date] : [])).find((date) => {
    world.date = date;
    return nextMatch(world, data)?.home === home;
  })!);
  p.career.matchPlan[todaysMatch(world, data)!.matchId] = true;
  return ctx;
}

const todayOf = (ctx: TestContext) => findMatch(ctx.world, todaysMatch(ctx.world, data)!.matchId)!.match;

function keepAway(ctx: TestContext, reason: AbsenceReason): void {
  const { world } = ctx;
  const p = getProtagonist(world);
  const { id } = todayOf(ctx);
  if (reason === 'none') p.career.matchPlan[id] = false;
  if (reason === 'daspo') p.status.daspo = { from: '2026-10-01', until: '2027-06-30', reporting: false };
  if (reason === 'injured') p.status.injuryUntil = '2027-06-30';
  if (reason === 'money') p.personalMoney = 0;
  if (reason === 'banned') world.matchdayPlans[id] = { ...world.matchdayPlans[id], travel: { status: 'banned' } as TripPlan } as never;
}

/** The match has been played; was he there, was there a clash and was he in it. */
function evening(ctx: TestContext, there: boolean): void {
  const { world } = ctx;
  const m = todayOf(ctx);
  const home = m.home === world.followedClubId;
  m.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null };
  getProtagonist(world).career.lastMatch = { matchId: m.id, date: m.date, home, opponentId: home ? m.away : m.home, outcome: home ? 'win' : 'loss', attended: there };
  world.flags['mday.played'] = 1;
  world.flags['clash.today'] = 1;
  world.clashes.history.push({ date: world.date, protagonist: there ? { stance: 'front' } : null } as ClashRecord);
}

/** The event with nothing left to ask but the day and his presence. */
function bare(def: EventDef): EventDef {
  return { ...def, conditions: def.conditions.filter((c) => saysThere(c) || c.type === 'matchday' || dayFlag(c)) };
}
const isAway = (def: EventDef): boolean => def.conditions.some((c) => c.type === 'matchday' && c.home === false);

describe('decisions set at the stadium', () => {
  const morning = stadium.filter((e) => e.phase === 'morning');
  const night = stadium.filter((e) => e.phase === 'evening');

  it('are many, morning and evening', () => {
    expect(morning.length).toBeGreaterThan(30);
    expect(night.length).toBeGreaterThan(15);
  });

  it.each(morning.map((e) => [e.id, e] as const))('%s (morning): only if he goes', (_, def) => {
    const ctx = matchMorning(!isAway(def));
    // The names its texts need are there, whatever the state of the curva.
    const scope = prepareEvent(ctx, bare(def), { actors: {}, params: { otherGroup: 'X', otherLeader: 'Y', otherLeader_g: 'm' }, groups: { other: 'x' } } as never);
    expect(scope).not.toBeNull();
    for (const reason of NOT_THERE) {
      if (reason === 'banned' && !isAway(def)) continue;
      const out = matchMorning(!isAway(def));
      keepAway(out, reason);
      expect(def.conditions.filter(saysThere).every((c) => evaluateCondition(out, c, noScope)), reason).toBe(false);
      expect(prepareEvent(out, bare(def)), reason).toBeNull();
    }
  });

  it.each(night.map((e) => [e.id, e] as const))('%s (evening): only if he was there', (_, def) => {
    const [ctx, out] = [matchMorning(!isAway(def)), matchMorning(!isAway(def))];
    evening(ctx, true);
    evening(out, false);
    expect(prepareEvent(ctx, bare(def))).not.toBeNull();
    expect(prepareEvent(out, bare(def))).toBeNull();
  });

  it('a new one cannot forget it: on a match day, either he is there or it is in the table', () => {
    const forgot = decisions.filter((e) => e.phase !== 'chain' && onTheDay(e.conditions) && !e.conditions.some(saysThere)).map((e) => e.id);
    expect(forgot.sort()).toEqual(Object.keys(ELSEWHERE).sort());
  });

  it('the evening condition never holds in the morning: nobody uses it there', () => {
    expect(data.events.filter((e) => e.phase === 'morning' && e.conditions.some((c) => c.type === 'activityToday')).map((e) => e.id)).toEqual([]);
  });

  it('one already waiting for an answer can be answered by who has changed his mind', () => {
    const ctx = matchMorning();
    const def = eventDef(data, 'gate-search')!;
    fireEvent(ctx, def, prepareEvent(ctx, def)!);
    keepAway(ctx, 'none');
    expect(resolveDecision(ctx, ctx.world.events.pending[0]!.messageId, def.choices[0]!.id)).toEqual({ ok: true });
  });
});

describe('the morning and the evening agree on who is at the match', () => {
  it.each(NOT_THERE)('%s keeps him away', (reason) => {
    const ctx = matchMorning(false);
    const p = getProtagonist(ctx.world);
    expect([absenceReason(ctx.world, data, p, todayOf(ctx)), goesToday(ctx.world, data)]).toEqual([null, true]);
    keepAway(ctx, reason);
    expect([absenceReason(ctx.world, data, p, todayOf(ctx)), goesToday(ctx.world, data)]).toEqual([reason, false]);
  });

  it('no match today: he does not go', () => {
    const ctx = matchMorning();
    ctx.world.agenda = ctx.world.agenda.filter((a) => a.date !== ctx.world.date);
    expect(goesToday(ctx.world, data)).toBe(false);
  });

  it.each([true, false])('through a season (goes: %s)', (goes) => {
    const engine = GameEngine.newGame(5, data, {}, {});
    const { ctx } = engine as unknown as { ctx: TestContext };
    const world = ctx.world as World;
    const ids = new Set(stadium.map((e) => e.id));
    let [matches, there, fired] = [0, 0, 0];
    while (world.date < '2027-06-01') {
      const today = world.date;
      const lived = () => Object.keys(world.events.history).filter((id) => ids.has(id) && world.events.history[id]!.lastFired === today);
      // Fired this morning, before any answer.
      const before = lived();
      if (before.length > 0) expect(goesToday(world, data), before.join()).toBe(true);
      while (answerPending(engine)) void 0;
      const p = getProtagonist(world);
      p.personalMoney = Math.max(p.personalMoney, 300);
      p.career.seasonTicketSeason = goes ? world.season : null;
      for (const a of world.agenda) if (a.kind === 'match' && a.refId && (goes ? a.date > today : true)) p.career.matchPlan[a.refId] = goes;
      const [match, expected] = [todaysMatch(world, data), goesToday(world, data)];
      engine.advanceOneDay();
      const last = p.career.lastMatch;
      const after = lived().filter((id) => !before.includes(id));
      fired += before.length + after.length;
      if (!match || last?.date !== today) {
        expect(after.filter((id) => !id.startsWith('cl-'))).toEqual([]);
        continue;
      }
      matches += 1;
      if (last.attended) there += 1;
      expect(last.attended, today).toBe(expected);
      if (!last.attended) expect(after).toEqual([]);
    }
    expect(matches).toBeGreaterThan(30);
    if (goes) expect([there > 15, fired > 3]).toEqual([true, true]);
    else expect([there, fired]).toEqual([0, 0]);
  }, 60_000);
});
