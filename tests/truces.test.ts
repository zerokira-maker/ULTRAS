/** Truces with a hostile fanbase (sim/rivals/truces.ts): how they are made, what they stop, who breaks them. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '@/core/date';
import { ROLE } from '@/data/schemas/content';
import { eventDefSchema, type Condition, type EventDef } from '@/data/schemas/events';
import type { GameData } from '@/data/loader';
import { openClash } from '@/sim/clashes/open';
import { evaluateCondition } from '@/sim/events/conditions';
import { applyEffect } from '@/sim/events/effects';
import { prepareEvent } from '@/sim/events/engine';
import { leadingGroup } from '@/sim/group/honour';
import { getRivalry, setRivalry } from '@/sim/rivals/relations';
import { activeTruce, breakTruce, offerTruce, truceOdds, truceParams, truceStops, truceWith } from '@/sim/rivals/truces';
import { getFanbases } from '@/sim/rivals/views';
import { send, US } from './clubHelpers';
import type { TestContext } from './helpers';
import { answer, autumn, campaign, movementData, pass, pendingOf, printed, told } from './movementHelpers';

const FOE = 'spetia';
const OTHER = 'atalanda';
const noScope = { actors: {}, params: {} };

/** They always say yes (or no) to us. */
const sure = (yes: boolean, mutate: (d: GameData) => void = () => undefined): GameData =>
  movementData((d) => {
    Object.assign(d.balance.movement.truce.answer, yes ? { min: 1, max: 1 } : { min: 0, max: 0 });
    mutate(d);
  });
const plain = sure(true);
const cfg = plain.balance.movement.truce;

const value = (ctx: TestContext, club = FOE): number => getRivalry(ctx.world, ctx.data, US, club).value;
type Honoured = ReturnType<typeof leadingGroup>;
const deeds = (group: Honoured) => (group?.honour?.reasons ?? []).map((r) => [r.kind, r.delta]);

function hostile(data = plain, role: string = ROLE.groupLeader) {
  const run = autumn(data, role);
  for (const id of [FOE, OTHER]) setRivalry(run.ctx.world, data, US, id, -60);
  return run;
}

/** A truce with FOE, asked by us. */
function agreed(data = plain, role: string = ROLE.groupLeader) {
  const run = hostile(data, role);
  offerTruce(run.ctx, FOE);
  pass(run.ctx, cfg.answerDays.max);
  expect(activeTruce(run.ctx.world)?.clubId).toBe(FOE);
  return run;
}

const fight = (ctx: TestContext, club = FOE) => openClash(ctx, { place: 'station', opponentClubId: club, protagonistPresent: false, ownNumbers: 60 });

describe('asking for one', () => {
  it('the answer comes some days later, with a message; the relation gets a little better', () => {
    const { ctx } = hostile();
    offerTruce(ctx, FOE);
    expect([activeTruce(ctx.world), told(ctx, 'truceMsg')]).toEqual([null, []]);
    pass(ctx, cfg.answerDays.max);
    const t = activeTruce(ctx.world)!;
    expect(diffDays(ctx.world.date, t.until)).toBeGreaterThanOrEqual(cfg.days.min - cfg.answerDays.max);
    expect(diffDays(ctx.world.date, t.until)).toBeLessThanOrEqual(cfg.days.max);
    expect(value(ctx)).toBeGreaterThan(-60);
    expect(told(ctx, 'truceMsg')).toEqual(['yes']);
    expect(printed(ctx, 'truce')).toEqual(['made']);
    expect(truceParams(ctx.world, plain)).toEqual({ truceClub: plain.world.clubs.clubs.find((c) => c.id === FOE)!.name, truceUntil: t.until });
    expect(getFanbases(ctx.world, plain).pairs.filter((p) => p.truceUntil).map((p) => p.truceUntil)).toEqual([t.until]);
  });

  it('they can say no, and who is not hostile has nothing to stop', () => {
    const { ctx } = hostile(sure(false));
    offerTruce(ctx, FOE);
    pass(ctx, cfg.answerDays.max);
    expect([activeTruce(ctx.world), told(ctx, 'truceMsg')]).toEqual([null, ['no']]);
    const friend = hostile();
    setRivalry(friend.ctx.world, plain, US, FOE, 50);
    offerTruce(friend.ctx, FOE);
    expect([friend.ctx.world.truces?.ask ?? null, told(friend.ctx, 'truceMsg')]).toEqual([null, ['no']]);
  });

  it('one at a time', () => {
    const { ctx } = agreed();
    offerTruce(ctx, OTHER);
    pass(ctx, cfg.answerDays.max);
    expect(activeTruce(ctx.world)!.clubId).toBe(FOE);
    expect(told(ctx, 'truceMsg')).toEqual(['yes', 'no']);
  });

  it('honour, the relation and a campaign they are in make a yes more likely', () => {
    const data = movementData((d) => Object.assign(d.balance.movement.truce.answer, { min: 0, max: 1 }));
    const { ctx, group } = hostile(data);
    const odds = () => truceOdds(ctx.world, data, FOE);
    const base = odds();
    group.honour = { value: 90, reasons: [], month: '2000-01', moved: 0 };
    const honoured = odds();
    expect(honoured).toBeGreaterThan(base);
    send(ctx, 'startMovement', { cause: 'prices' });
    const during = odds();
    expect(during).toBeGreaterThan(honoured);
    campaign(ctx)!.joined.push(FOE);
    expect(odds()).toBeGreaterThan(during);
  });
});

describe('asked by them', () => {
  const data = movementData((d) => {
    d.balance.movement.truce.ask = 1;
    Object.assign(d.balance.movement.join, { min: 0, max: 0, friends: 0 });
  });
  const during = (role: string, mutate: (d: GameData) => void = () => undefined) => {
    const d = structuredClone(data);
    mutate(d);
    const run = hostile(d);
    send(run.ctx, 'startMovement', { cause: 'prices' });
    campaign(run.ctx)!.joined.push(FOE);
    if (role !== ROLE.groupLeader) {
      // The campaign of a leader who is not him.
      const npc = autumn(d, role);
      for (const id of [FOE, OTHER]) setRivalry(npc.ctx.world, d, US, id, -60);
      npc.ctx.world.movement = structuredClone(run.ctx.world.movement);
      npc.ctx.world.movement!.campaign!.groupId = npc.group.id;
      return npc;
    }
    return run;
  };

  it('only by somebody who joined, once a campaign, and the leader answers', () => {
    const yes = during(ROLE.groupLeader);
    pass(yes.ctx, 7);
    const { scope } = pendingOf(yes.ctx, 'mv-truce-asked')!;
    expect(scope.clubs?.opponent).toBe(FOE);
    expect(scope.params).toMatchObject({ cause: '$t(movementUi.cause.prices)', truceUntil: yes.ctx.world.truces!.ask!.until });
    answer(yes.ctx, 'mv-truce-asked', 'accept');
    expect(activeTruce(yes.ctx.world)!.clubId).toBe(FOE);
    expect(told(yes.ctx, 'truceMsg')).toEqual([]);

    const no = during(ROLE.groupLeader);
    pass(no.ctx, 7);
    const before = value(no.ctx);
    answer(no.ctx, 'mv-truce-asked', 'refuse');
    expect(activeTruce(no.ctx.world)).toBeNull();
    expect(value(no.ctx)).toBeLessThanOrEqual(before);
    pass(no.ctx, 21);
    expect(pendingOf(no.ctx, 'mv-truce-asked')).toBeUndefined();
  });

  it('an NPC leader decides by himself', () => {
    for (const base of [5, -5]) {
      const { ctx } = during('card-holder', (d) => (d.balance.movement.truce.npc.base = base));
      pass(ctx, 7);
      expect(activeTruce(ctx.world) !== null).toBe(base > 0);
      expect(told(ctx, 'truceMsg')).toEqual(base > 0 ? ['ours'] : []);
      expect(ctx.world.events.pending).toEqual([]);
    }
  });
});

describe('while it lasts', () => {
  it('no clash with them, whoever wants it; with the others as ever', () => {
    const { ctx } = agreed();
    for (let i = 0; i < 5; i++) expect(fight(ctx)).toEqual({ ok: false, errorKey: 'error.clash.truce' });
    setRivalry(ctx.world, plain, US, FOE, -95);
    applyEffect(ctx, { type: 'clash', place: 'station', opponent: 'rival' }, noScope);
    expect([ctx.world.clashes.pending, activeTruce(ctx.world)?.clubId]).toEqual([[], FOE]);
    expect(fight(ctx, OTHER).ok).toBe(true);
  });

  it('without one nothing is asked and nothing is written', () => {
    const { ctx } = hostile();
    const before = JSON.stringify(ctx.world);
    expect([truceStops(ctx, FOE, 'station'), truceWith(ctx.world, FOE), truceWith(ctx.world, null)]).toEqual([false, false, false]);
    expect(JSON.stringify(ctx.world)).toBe(before);
  });

  it('now and then somebody does not keep to it: theirs, or one of ours', () => {
    for (const theirs of [1, 0]) {
      const { ctx, group } = agreed(sure(true, (d) => Object.assign(d.balance.movement.truce.slip, { chance: 1, theirs })));
      const them = leadingGroup(ctx.world, FOE);
      const before = value(ctx);
      expect(fight(ctx).ok).toBe(true);
      expect(activeTruce(ctx.world)).toBeNull();
      expect(ctx.world.truces!.last).toMatchObject({ clubId: FOE, brokenBy: theirs ? 'them' : 'us', endedOn: ctx.world.date });
      expect(value(ctx)).toBeLessThan(before);
      expect(told(ctx, 'truceMsg')).toEqual(['yes', theirs ? 'brokenThem' : 'brokenUs']);
      expect(printed(ctx, 'truce')).toEqual(['broken', 'made']);
      const { truceBroken } = plain.balance.honour.deeds;
      const broke = (g: Honoured) => deeds(g).filter(([kind]) => kind === 'truceBroken');
      if (theirs) {
        expect(broke(group)).toEqual([]);
        if (them) expect(broke(them)).toEqual([['truceBroken', truceBroken]]);
      } else expect(broke(group)).toEqual([['truceBroken', truceBroken * cfg.slip.ourScale]]);
    }
  });

  it('it can also happen without a meeting', () => {
    const { ctx } = agreed(sure(true, (d) => Object.assign(d.balance.movement.truce.slip, { whim: 1, theirs: 1 })));
    const { until } = activeTruce(ctx.world)!;
    pass(ctx, diffDays(ctx.world.date, until));
    expect(ctx.world.truces).toMatchObject({ active: null, last: { brokenBy: 'them' } });
    expect(ctx.world.truces!.last!.endedOn < until).toBe(true);
    expect(ctx.world.clashes.pending).toEqual([]);
  });

  it('events that end in a clash with them do not come out', () => {
    const data = sure(true, (d) => {
      d.events.push(eventDefSchema.parse({ id: 't-clash', effects: [{ type: 'clash', place: 'city', opponent: 'rival' }] }) as EventDef);
    });
    const { ctx } = hostile(data);
    setRivalry(ctx.world, data, US, FOE, -95);
    const def = data.events.find((e) => e.id === 't-clash')!;
    expect(prepareEvent(ctx, def)).not.toBeNull();
    offerTruce(ctx, FOE);
    pass(ctx, cfg.answerDays.max);
    setRivalry(ctx.world, data, US, FOE, -95);
    expect(prepareEvent(ctx, def)).toBeNull();
  });
});

describe('the end', () => {
  it('kept to the last day: both sides gain a little, and something is left', () => {
    const { ctx, group } = agreed();
    const them = leadingGroup(ctx.world, FOE);
    const before = value(ctx);
    const { until } = activeTruce(ctx.world)!;
    pass(ctx, diffDays(ctx.world.date, until));
    expect(activeTruce(ctx.world)).not.toBeNull();
    pass(ctx, 1);
    expect(activeTruce(ctx.world)).toBeNull();
    const kept = ['truceKept', plain.balance.honour.deeds.truceKept];
    expect(deeds(group)).toEqual([kept]);
    if (them) expect(deeds(them)).toEqual([kept]);
    expect(value(ctx)).toBeGreaterThan(before);
    expect(told(ctx, 'truceMsg')).toEqual(['yes', 'over']);
    expect(truceParams(ctx.world, plain).truceUntil).toBe(until);
  });

  it('breaking it is the worst thing a group can do with its word', () => {
    const { ctx, group } = agreed();
    const before = value(ctx);
    applyEffect(ctx, { type: 'truce', op: 'break' }, noScope);
    expect(activeTruce(ctx.world)).toBeNull();
    expect(deeds(group)).toEqual([['truceBroken', plain.balance.honour.deeds.truceBroken]]);
    expect(Math.min(...Object.values(plain.balance.honour.deeds))).toBe(plain.balance.honour.deeds.truceBroken);
    expect(value(ctx)).toBeLessThan(before);
    // The event tells it.
    expect(told(ctx, 'truceMsg')).toEqual(['yes']);
    breakTruce(ctx);
    expect(deeds(group)).toHaveLength(1);
    expect(fight(ctx).ok).toBe(true);
  });

  it('the temptation comes once', () => {
    const { ctx } = agreed();
    const { until, since } = activeTruce(ctx.world)!;
    let asked = 0;
    while (ctx.world.date < until) {
      pass(ctx, 1);
      if (!pendingOf(ctx, 'mv-truce-tempted')) continue;
      asked += 1;
      expect(diffDays(since, ctx.world.date)).toBeGreaterThan(0);
      answer(ctx, 'mv-truce-tempted', 'hold');
    }
    expect(asked).toBe(1);
  });
});

describe('conditions', () => {
  it('truce: in force, with whom, how the last one ended', () => {
    const { ctx } = agreed();
    const holds = (c: Omit<Extract<Condition, { type: 'truce' }>, 'type'>, opponent?: string) =>
      evaluateCondition(ctx, { type: 'truce', ...c }, opponent ? { ...noScope, clubs: { opponent } } : noScope);
    expect([holds({ on: true }), holds({ on: false }), holds({ on: true, with: 'match' }, FOE), holds({ on: true, with: 'match' }, OTHER)]).toEqual([true, false, true, false]);
    breakTruce(ctx);
    ctx.setDate(addDays(ctx.world.date, 10));
    expect([holds({ on: true }), holds({ on: false })]).toEqual([false, true]);
    expect([holds({ on: false, brokenBy: 'us', endedWithin: 10 }), holds({ on: false, brokenBy: 'us', endedWithin: 9 }), holds({ on: false, brokenBy: 'them' })]).toEqual([true, false, false]);
  });

  it('same seed, same truce', () => {
    const run = () => {
      const { ctx } = hostile(movementData((d) => (d.balance.movement.truce.slip.whim = 0.5)));
      offerTruce(ctx, FOE);
      pass(ctx, 130);
      return JSON.stringify(ctx.world.truces);
    };
    expect(run()).toBe(run());
  });
});
