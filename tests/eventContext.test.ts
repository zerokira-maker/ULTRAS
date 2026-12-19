import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { addDays, diffDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { personParams } from '@/core/text';
import type { TextParams } from '@/core/world';
import { eventTextKeys, taskTextKeys } from '@/data/contentRefs';
import { paramsOfKeys, templateParams } from '@/data/textCatalog';
import { registerFormatters, resources } from '@/i18n';
import { evaluateCondition } from '@/sim/events/conditions';
import { nextMatch, resolveOpponent } from '@/sim/events/context';
import { eventDef, prepareEvent } from '@/sim/events/engine';
import { eventsSystem } from '@/sim/events/system';
import { clubDef } from '@/sim/football/defs';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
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
      protagonistFirst: gender === 'm' ? 'Mario' : 'Giulia',
      club: club?.name ?? 'X',
      city: club?.city ?? 'Y',
      group: 'Fedelissimi',
      opponent: rival?.name ?? 'Z',
      context: gender,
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
      const allowed = new Set(Object.keys(withActors(standardParams('m'), Object.keys(e.actors), 'm')));
      for (const n of paramsOfKeys(data.text, eventTextKeys(e)))
        if (!allowed.has(n)) bad.push(`event ${e.id}: {${n}}`);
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
        const params = withActors(standardParams(g), Object.keys(e.actors), g);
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
