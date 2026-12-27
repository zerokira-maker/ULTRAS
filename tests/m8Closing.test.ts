/** What the review of the whole M8 found: events and tasks that did not agree with the money, the clubhouse, the stall and the measures. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { nextMatch } from '@/sim/events/context';
import { conditionsHold } from '@/sim/events/conditions';
import { eventDef, resolveDecision, triggerEvent } from '@/sim/events/engine';
import { newHq } from '@/sim/group/types';
import type { Measure } from '@/sim/politics/types';
import { as, clubData, ourMatches, setup } from './clubHelpers';
import { realData, type TestContext } from './helpers';

const data = realData();
const withEvents = (...ids: string[]): GameData => clubData((d) => void d.events.push(...data.events.filter((e) => ids.includes(e.id))));
const scope = { actors: {}, params: {} } as never;
/** The conditions of the event as the content defines them. */
const canHappen = (ctx: TestContext, id: string): boolean => conditionsHold(ctx, eventDef(ctx.data, id)!.conditions, scope);

function measure(ctx: TestContext, kind: Measure['kind'], more: Partial<Measure> = {}): Measure {
  const { date, season } = ctx.world;
  const m: Measure = { id: `m-${kind}`, kind, region: null, season, decidedOn: addDays(date, -8), from: date, until: addDays(date, 300), cause: { kind: 'climate' }, ...more };
  ctx.world.politics.measures.push(m);
  return m;
}

describe('the money goes where the text says', () => {
  const asked = (choice: string, pass = true) => {
    const ctx = setup(withEvents('cl-legal-fund'));
    const { p, group } = as(ctx, 'card-holder');
    Object.assign(group, { treasury: 1000, legalFund: 100 });
    p.personalMoney = 200;
    p.attributes.organization = p.attributes.charisma = pass ? 20 : 1;
    ctx.world.flags['clash.today'] = 1;
    expect(triggerEvent(ctx, 'cl-legal-fund', { force: true })).toBe(true);
    resolveDecision(ctx, ctx.world.events.pending[0]!.messageId, choice);
    return { p, group };
  };

  it('what he pays towards the legal fund is in the legal fund', () => {
    const { p, group } = asked('give');
    expect(p.personalMoney).toBe(170);
    expect([group.treasury, group.legalFund]).toEqual([1000, 130]);
  });

  it('a collection for the legal fund does not end in the cash box', () => {
    const { group } = asked('organize');
    expect([group.treasury, group.legalFund]).toEqual([1000, 220]);
  });
});

describe('who is asked, and when', () => {
  it('nobody shows the protagonist a cash box he keeps himself', () => {
    const almostEmpty = (role: string) => {
      const ctx = setup(withEvents('purse-group-short', 'msg-treasury-note'));
      const { p, group } = as(ctx, role);
      Object.assign(group, { treasury: 100, hq: newHq('small') });
      p.personalMoney = 200;
      return ctx;
    };
    expect(canHappen(almostEmpty('card-holder'), 'purse-group-short')).toBe(true);
    expect(canHappen(almostEmpty(ROLE.treasurer), 'purse-group-short')).toBe(false);
    expect(canHappen(almostEmpty('hq-manager'), 'msg-treasury-note')).toBe(true);
    expect(canHappen(almostEmpty(ROLE.treasurer), 'msg-treasury-note')).toBe(false);
  });

  it('flares: only with the zero tolerance in force, and not to who cannot be there', () => {
    const before = (days: number) => {
      const ctx = setup(withEvents('gov-pyro'));
      const { p } = as(ctx, 'card-holder');
      const match = ourMatches(ctx.world, true).find((m) => !m.neutral && m.date > '2026-10-10')!;
      ctx.setDate(addDays(match.date, -3));
      expect(nextMatch(ctx.world, ctx.data, 0)?.matchId).toBe(match.id);
      measure(ctx, 'zeroPyro', { from: addDays(ctx.world.date, days) });
      return { ctx, p };
    };
    expect(canHappen(before(-10).ctx, 'gov-pyro')).toBe(true);
    // Announced: it will be in force for that match, not yet today.
    expect(canHappen(before(2).ctx, 'gov-pyro')).toBe(false);
    const { ctx, p } = before(-10);
    p.status.daspo = { from: ctx.world.date, until: addDays(ctx.world.date, 200), reporting: false };
    expect(canHappen(ctx, 'gov-pyro')).toBe(false);
  });

  it('a forbidden trip: who is injured is not asked to leave anyway', () => {
    const ctx = setup(withEvents('gov-away-ban'));
    const { p } = as(ctx, 'card-holder');
    const match = ourMatches(ctx.world, false).find((m) => !m.neutral && m.date > '2026-10-10')!;
    ctx.setDate(match.date);
    ctx.world.matchdayPlans[match.id] = { travel: { status: 'banned' } } as never;
    expect(canHappen(ctx, 'gov-away-ban')).toBe(true);
    p.status.injuryUntil = addDays(match.date, 20);
    expect(canHappen(ctx, 'gov-away-ban')).toBe(false);
  });

  it('a garage has no bar to count or to open for an evening', () => {
    const ctx = setup(withEvents('gr-missing-cash', 'gr-trip-fund'));
    const { group } = as(ctx, 'card-holder');
    group.treasury = 1000;
    const night = eventDef(ctx.data, 'gr-trip-fund')!.choices.find((c) => c.id === 'night')!.requires!;
    for (const [level, bar] of [['garage', false], ['small', true], ['full', true]] as const) {
      group.hq = newHq(level);
      expect(canHappen(ctx, 'gr-missing-cash'), level).toBe(bar);
      expect(conditionsHold(ctx, night, scope), level).toBe(bar);
    }
  });

  it('scarves to reorder only when there are few left and an order can be placed', () => {
    const ctx = setup(clubData());
    const { group } = as(ctx, 'merchandising');
    group.treasury = 2000;
    const match = ourMatches(ctx.world, true).find((m) => !m.neutral && m.date > '2026-10-10')!;
    ctx.setDate(addDays(match.date, -7));
    const { conditions } = data.tasks.find((t) => t.id === 'merch-restock')!;
    group.merch.stock.scarf = 2;
    expect(conditionsHold(ctx, conditions, scope)).toBe(true);
    group.merch.stock.scarf = 60;
    expect(conditionsHold(ctx, conditions, scope)).toBe(false);
  });
});
