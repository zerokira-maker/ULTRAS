import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { rawGameData } from '@/data';
import { DataValidationError, loadGameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import { eventsSystem } from '@/sim/events/system';
import { evaluateCondition } from '@/sim/events/conditions';
import { applyEffects } from '@/sim/events/effects';
import { checkChance } from '@/sim/events/checks';
import { affiliatedGroup, bindActors } from '@/sim/events/context';
import { getProtagonist } from '@/sim/members/people';
import { getRelation, setRelation } from '@/sim/members/relations';
import { bestContact } from '@/sim/group/queries';
import { dataWith, dataWithContent, testContext } from './helpers';

const noScope = { actors: {}, params: {} };

function engineWith(events: unknown[], mutate?: (d: ReturnType<typeof dataWithContent>) => void): GameEngine {
  const data = dataWithContent(events);
  mutate?.(data);
  return GameEngine.newGame(7, data, { systems: [eventsSystem] });
}

describe('event conditions', () => {
  it('evaluates date, career, stats, flags, history and composition', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const ok = (c: Condition) => evaluateCondition(ctx, c, noScope);
    expect(ok({ type: 'month', months: [7] })).toBe(true);
    expect(ok({ type: 'month', months: [8, 9] })).toBe(false);
    expect(ok({ type: 'level', max: 0 })).toBe(true);
    expect(ok({ type: 'role', roles: ['occasional-fan'] })).toBe(true);
    expect(ok({ type: 'role', roles: ['card-holder'], has: false })).toBe(true);
    p.attributes.voice = 15;
    expect(ok({ type: 'attribute', key: 'voice', min: 15 })).toBe(true);
    expect(ok({ type: 'stat', key: 'personalMoney', min: p.personalMoney + 1 })).toBe(false);
    expect(ok({ type: 'flag', key: 'x', set: false })).toBe(true);
    ctx.world.flags.x = 3;
    expect(ok({ type: 'flag', key: 'x', min: 2, max: 3 })).toBe(true);
    expect(ok({ type: 'recentResult', results: ['win'], withinDays: 3 })).toBe(false);
    p.career.lastMatch = {
      matchId: 'm',
      date: ctx.world.date,
      home: true,
      opponentId: 'x',
      outcome: 'win',
      attended: true,
    };
    expect(ok({ type: 'recentResult', results: ['win'], withinDays: 3 })).toBe(true);
    expect(ok({ type: 'recentResult', results: ['win'], withinDays: 3, home: true })).toBe(true);
    expect(ok({ type: 'recentResult', results: ['win'], withinDays: 3, home: false })).toBe(false);
    expect(ok({ type: 'activityToday', activity: 'match' })).toBe(true);
    expect(ok({ type: 'event', id: 'e', fired: false })).toBe(true);
    ctx.world.events.history.e = { count: 1, lastFired: '2026-06-01' };
    expect(ok({ type: 'event', id: 'e', fired: true, withinDays: 10 })).toBe(false);
    expect(
      ok({
        type: 'any',
        conditions: [
          { type: 'month', months: [1] },
          { type: 'level', max: 0 },
        ],
      }),
    ).toBe(true);
    expect(ok({ type: 'not', condition: { type: 'level', max: 0 } })).toBe(false);
    expect(ok({ type: 'ideology', axes: ['apolitical'] })).toBe(true);
    expect(ok({ type: 'occupation', kinds: ['student'] })).toBe(true);
  });

  it('relation conditions use bound actors', () => {
    const ctx = testContext();
    const group = affiliatedGroup(ctx.world);
    const p = getProtagonist(ctx.world);
    const target = group?.memberIds[2] as string;
    setRelation(ctx.world, p.id, target, 60);
    const actors = bindActors(ctx, { friend: { pick: 'contact' } });
    expect(actors?.friend).toBe(target);
    expect(
      evaluateCondition(
        ctx,
        { type: 'relation', actor: 'friend', min: 50 },
        { actors: actors ?? {}, params: {} },
      ),
    ).toBe(true);
    // Unbindable actor -> null (no member with relation >= 99).
    expect(bindActors(ctx, { x: { pick: 'groupMember', minRelation: 99 } })).toBeNull();
  });
});

describe('event engine', () => {
  const decision = {
    id: 'test-decision',
    forced: true,
    choices: [
      {
        id: 'pay',
        riskHint: 'low',
        requires: [{ type: 'stat', key: 'personalMoney', min: 100 }],
        effects: [
          { type: 'money', delta: -100 },
          { type: 'flag', key: 'paid', op: 'set' },
        ],
      },
      { id: 'rich', requires: [{ type: 'stat', key: 'personalMoney', min: 99999 }], effects: [] },
      { id: 'no', effects: [{ type: 'flag', key: 'refused', op: 'set' }] },
    ],
    defaultChoice: 'no',
    expiresInDays: 2,
  };

  it('a decision goes to the inbox and resolveDecision applies the choice', () => {
    const engine = engineWith([decision]);
    const msg = engine.world.inbox.find((m) => m.kind === 'decision');
    expect(msg?.refId).toBe(engine.world.events.pending[0]?.id);
    expect(engine.getSnapshot().flags.hasPendingDecision).toBe(true);
    const money = getProtagonist(engine.world).personalMoney;
    const id = msg?.id as string;
    expect(engine.dispatch({ type: 'resolveDecision', messageId: id, choiceId: 'rich' })).toMatchObject({
      ok: false,
      errorKey: 'error.events.choiceUnavailable',
    });
    expect(engine.dispatch({ type: 'resolveDecision', messageId: id, choiceId: 'zzz' })).toMatchObject({
      errorKey: 'error.events.unknownChoice',
    });
    expect(engine.dispatch({ type: 'resolveDecision', messageId: id, choiceId: 'pay' })).toEqual({
      ok: true,
    });
    expect(getProtagonist(engine.world).personalMoney).toBe(money - 100);
    expect(engine.world.flags.paid).toBe(1);
    expect(engine.world.events.pending).toHaveLength(0);
    expect(engine.world.inbox.find((m) => m.id === id)?.resolution).toMatchObject({
      choiceId: 'pay',
      auto: false,
    });
    expect(engine.dispatch({ type: 'resolveDecision', messageId: id, choiceId: 'pay' })).toMatchObject({
      errorKey: 'error.events.alreadyResolved',
    });
    // Non-repeatable: never again.
    for (let i = 0; i < 5; i++) engine.advanceOneDay();
    expect(engine.world.events.history['test-decision']?.count).toBe(1);
  });

  it('unanswered decisions expire with the default choice', () => {
    const engine = engineWith([decision]);
    engine.advanceOneDay(); // 07-02
    engine.advanceOneDay(); // 07-03 = expiresOn, still open
    expect(engine.world.flags.refused).toBeUndefined();
    engine.advanceOneDay(); // 07-04: expired
    expect(engine.world.flags.refused).toBe(1);
    expect(engine.world.inbox.find((m) => m.kind === 'decision')?.resolution?.auto).toBe(true);
  });

  it('cooldown and uniqueness', () => {
    const engine = engineWith([
      { id: 'every-three', forced: true, repeatable: true, cooldownDays: 3, silent: true },
      { id: 'once', forced: true, silent: true },
    ]);
    for (let i = 0; i < 9; i++) engine.advanceOneDay(); // days 1..10
    expect(engine.world.events.history['every-three']?.count).toBe(4); // 07-01, 04, 07, 10
    expect(engine.world.events.history.once?.count).toBe(1);
  });

  it('delayed effects run after N days and survive save/load', () => {
    const engine = engineWith([
      {
        id: 'later',
        forced: true,
        silent: true,
        effects: [{ type: 'delay', days: 3, effects: [{ type: 'flag', key: 'done', op: 'set' }] }],
      },
    ]);
    engine.advanceOneDay();
    engine.advanceOneDay(); // 07-03
    expect(engine.world.flags.done).toBeUndefined();
    const restored = GameEngine.fromWorld(engine.exportWorld(), engine.data, { systems: [eventsSystem] });
    restored.advanceOneDay(); // 07-04
    expect(restored.world.flags.done).toBe(1);
    expect(restored.world.events.scheduled).toHaveLength(0);
  });

  it('chained events inherit actors, immediately or delayed', () => {
    const engine = engineWith([
      {
        id: 'parent',
        forced: true,
        silent: true,
        actors: { friend: { pick: 'contact' } },
        effects: [
          { type: 'chain', eventId: 'child' },
          { type: 'chain', eventId: 'child', delayDays: 2 },
        ],
      },
      {
        id: 'child',
        phase: 'chain',
        actors: { friend: { pick: 'groupMember' } },
        effects: [{ type: 'relation', actor: 'friend', delta: 10 }],
      },
    ]);
    const w = engine.world;
    const p = getProtagonist(w);
    const group = w.groups[p.career.affiliatedGroupId as string];
    // The contact was chosen before the relation boost, the boost keeps it the best contact.
    const contact = bestContact(w, group!, p.id) as string;
    const afterFirst = getRelation(w, p.id, contact);
    expect(w.events.history.child?.count).toBe(1);
    engine.advanceOneDay();
    engine.advanceOneDay();
    expect(w.events.history.child?.count).toBe(2);
    expect(getRelation(w, p.id, contact)).toBe(afterFirst + 10);
  });

  it('random pace: at most maxRandomPerDay, weighted draw', () => {
    const engine = engineWith(
      [
        { id: 'heavy', repeatable: true, cooldownDays: 0, weight: 3, silent: true },
        { id: 'light', repeatable: true, cooldownDays: 0, weight: 1, silent: true },
      ],
      (d) => {
        d.balance.events.pace = {
          ...d.balance.events.pace,
          morningChance: 1,
          eveningChance: 1,
          matchdayBonus: 0,
          maxRandomPerDay: 1,
        };
      },
    );
    const DAYS = 400;
    for (let i = 0; i < DAYS - 1; i++) engine.advanceOneDay();
    const heavy = engine.world.events.history.heavy?.count ?? 0;
    const light = engine.world.events.history.light?.count ?? 0;
    expect(heavy + light).toBe(DAYS);
    expect(heavy / DAYS).toBeGreaterThan(0.68);
    expect(heavy / DAYS).toBeLessThan(0.82);
  });
});

describe('effects', () => {
  it('random outcomes follow the weights; checks follow the formula', () => {
    const ctx = testContext();
    for (let i = 0; i < 1000; i++) {
      applyEffects(
        ctx,
        [
          {
            type: 'random',
            outcomes: [
              { weight: 3, effects: [{ type: 'flag', key: 'a', op: 'add' }] },
              { weight: 1, effects: [{ type: 'flag', key: 'b', op: 'add' }] },
            ],
          },
        ],
        noScope,
      );
    }
    expect((ctx.world.flags.a ?? 0) / 1000).toBeGreaterThan(0.7);
    expect((ctx.world.flags.a ?? 0) / 1000).toBeLessThan(0.8);

    const p = getProtagonist(ctx.world);
    p.attributes.courage = 10;
    const cfg = ctx.data.balance.events.check;
    expect(checkChance(ctx.data, p, { attributes: ['courage'], difficulty: 10 })).toBeCloseTo(0.5);
    expect(checkChance(ctx.data, p, { attributes: ['courage'], difficulty: 20 })).toBe(
      Math.max(cfg.minChance, 1 / (1 + Math.exp(cfg.slope * 10))),
    );
    expect(checkChance(ctx.data, p, { attributes: ['courage'], difficulty: 1, modifier: 30 })).toBe(
      cfg.maxChance,
    );
    for (let i = 0; i < 300; i++) {
      applyEffects(
        ctx,
        [
          {
            type: 'check',
            attributes: ['courage'],
            difficulty: 1,
            modifier: 30,
            success: [{ type: 'flag', key: 'w', op: 'add' }],
            failure: [],
          },
        ],
        noScope,
      );
    }
    const wins = ctx.world.flags.w ?? 0;
    expect(wins / 300).toBeGreaterThan(0.9);
  });

  it('stats are clamped, injuries extend, ideology shifts slowly', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    applyEffects(
      ctx,
      [
        { type: 'stat', key: 'morale', delta: 500 },
        { type: 'injury', days: 4 },
      ],
      noScope,
    );
    expect(p.status.morale).toBe(100);
    expect(p.status.injuryUntil).toBe('2026-07-05');
    applyEffects(ctx, [{ type: 'ideology', shift: 60 }], noScope);
    expect(p.ideology.axis).toBe('apolitical');
    applyEffects(ctx, [{ type: 'ideology', shift: 60, intensity: 5 }], noScope);
    expect(p.ideology.axis).toBe('right');
    expect(p.ideology.intensity).toBe(15);
  });
});

describe('event content validation', () => {
  it('rejects references to unknown events, roles and actors', () => {
    const raw = structuredClone(rawGameData);
    raw.events = {
      './events/bad.json': {
        events: [
          {
            id: 'bad',
            effects: [
              { type: 'chain', eventId: 'missing' },
              { type: 'role', role: 'nope' },
              { type: 'relation', actor: 'ghost', delta: 1 },
            ],
          },
        ],
      },
    };
    try {
      loadGameData(raw);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(DataValidationError);
      const issues = (err as DataValidationError).issues.join('\n');
      expect(issues).toMatch(/unknown event missing/);
      expect(issues).toMatch(/unknown role nope/);
      expect(issues).toMatch(/undeclared actor ghost/);
    }
  });

  it('rejects malformed events', () => {
    const raw = structuredClone(rawGameData);
    raw.events = { './events/bad.json': { events: [{ id: 'Bad Id', choices: [{ id: 'a' }, { id: 'a' }] }] } };
    expect(() => loadGameData(raw)).toThrow(DataValidationError);
    expect(() => dataWith(() => {})).not.toThrow();
  });
});
