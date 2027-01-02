/** The national campaigns against modern football (sim/movement): when, who decides, what they cost, how they end. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '@/core/date';
import { ROLE } from '@/data/schemas/content';
import type { Condition } from '@/data/schemas/events';
import { MOVEMENT_OUTCOMES } from '@/data/schemas/movementBalance';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { campaignBlock, openCampaign } from '@/sim/club/campaign';
import { evaluateCondition } from '@/sim/events/conditions';
import { applyEffect } from '@/sim/events/effects';
import { easedMeasure, easedTicket, easedTurnout } from '@/sim/movement/relief';
import { causesNow, joinChance, movementBlock } from '@/sim/movement/rules';
import { movementSystem } from '@/sim/movement/system';
import { getMovement } from '@/sim/movement/views';
import { setRivalry } from '@/sim/rivals/relations';
import { computeSupportIndex, supportTermsFor } from '@/sim/support';
import { getProtagonist } from '@/sim/members/people';
import { ourMatches, relation, send } from './clubHelpers';
import { realData, testContext } from './helpers';
import { buildGroup } from './m3helpers';
import { answer, autumn, campaign, measure, movementData, pass, pendingOf, printed, told } from './movementHelpers';

const real = realData();
const noScope = { actors: {}, params: {} };
const error = (key: string) => ({ ok: false, errorKey: `error.movement.${key}` });
const plain = movementData();

/** A campaign against the prices, started by the protagonist who leads. */
function started(data = plain, seed = 7) {
  const run = autumn(data, ROLE.groupLeader, seed);
  expect(send(run.ctx, 'startMovement', { cause: 'prices' })).toEqual({ ok: true });
  return { ...run, m: campaign(run.ctx)! };
}

describe('without a campaign', () => {
  it('nothing is written, nothing is drawn, nothing changes', () => {
    const { ctx } = autumn(movementData((d) => (d.balance.movement.causes.air.prices = 0)), ROLE.groupLeader);
    const before = JSON.stringify(ctx.rng.getState());
    pass(ctx, 40);
    movementSystem.onMonthEnd!(ctx);
    movementSystem.onSeasonEnd!(ctx);
    expect([ctx.world.movement, ctx.world.truces]).toEqual([undefined, undefined]);
    expect(JSON.stringify(ctx.rng.getState())).toBe(before);
    expect([easedTicket(ctx.world, real, 37), easedTurnout(ctx.world, real), easedMeasure(ctx.world, real, 'fanCard')]).toEqual([37, 1, 1]);
    expect('movement' in supportTermsFor(ctx.world, ctx.data, ourMatches(ctx.world, true)[0]!, 'home')).toBe(false);
  });
});

describe('when', () => {
  it('only with a cause, in its months, once a season', () => {
    const { ctx } = autumn(plain, ROLE.groupLeader);
    expect(causesNow(ctx.world, plain)).toEqual([{ cause: 'prices', measureId: null }]);
    expect(movementBlock(ctx.world, plain)).toBeNull();
    expect(send(ctx, 'startMovement', { cause: 'card' })).toEqual(error('noCause'));
    ctx.setDate(`${ctx.world.season + 1}-04-10`);
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual(error('tooLate'));
    ctx.setDate(`${ctx.world.season}-09-10`);
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual(error('noCause'));
    ctx.setDate(`${ctx.world.season}-10-06`);
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual({ ok: true });
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual(error('on'));
    expect(send(ctx, 'withdrawMovement')).toEqual({ ok: true });
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual(error('season'));
    expect(getMovement(ctx.world, plain).startBlockedKey).toBe('error.movement.season');
  });

  it('a measure of the government is a cause while there is still some of it, whatever its kind', () => {
    const { ctx } = autumn(movementData((d) => (d.balance.movement.causes.air.prices = 0)), ROLE.groupLeader);
    measure(ctx, 'fanCard', 20);
    expect(causesNow(ctx.world, ctx.data)).toEqual([]);
    const card = measure(ctx, 'namedTickets', 200);
    const guests = measure(ctx, 'regionTrips', 100);
    expect(causesNow(ctx.world, ctx.data)).toEqual([{ cause: 'card', measureId: card }, { cause: 'guests', measureId: guests }]);
  });

  it('never together with a campaign against the coach or the president, either way', () => {
    const { ctx, m } = started();
    expect(m.stage).toBe('on');
    expect(campaignBlock(ctx.world, plain)).toBe('movementOn');
    const other = autumn(plain, ROLE.groupLeader);
    openCampaign(other.ctx, other.group, other.ctx.world.protagonistId, 'coach');
    expect(send(other.ctx, 'startMovement', { cause: 'prices' })).toEqual(error('clubCampaign'));
  });

  it('it lasts from two to four months and never goes past the season', () => {
    const { ctx, m } = started();
    const { minDays, maxDays } = plain.balance.movement;
    expect(diffDays(ctx.world.date, m.dueOn)).toBeGreaterThanOrEqual(minDays);
    expect(diffDays(ctx.world.date, m.dueOn)).toBeLessThanOrEqual(maxDays);
    movementSystem.onSeasonEnd!(ctx);
    expect(campaign(ctx)).toBeNull();
  });
});

describe('who decides', () => {
  it('the leader alone, and who was against does not forget it', () => {
    const { ctx, group } = autumn(movementData((d) => (d.balance.movement.vote.base = -5)), ROLE.groupLeader);
    send(ctx, 'startMovement', { cause: 'prices' });
    expect(campaign(ctx)).toMatchObject({ stage: 'on', groupId: group.id, proposerId: ctx.world.protagonistId });
    expect(group.stats.cohesion).toBe(50 + plain.balance.movement.alone.cohesion);
    expect(printed(ctx, 'movement')).toEqual(['start']);
  });

  it('external relations and communications propose, the board votes: a no closes it for the season', () => {
    for (const role of [ROLE.externalRelationsHead, ROLE.communicationsHead])
      for (const base of [5, -5]) {
        const { ctx } = autumn(movementData((d) => (d.balance.movement.vote.base = base)), role);
        expect(getMovement(ctx.world, ctx.data)).toMatchObject({ alone: false, startBlockedKey: null, starts: [{ cause: 'prices', board: base > 0 ? 'high' : 'low' }] });
        expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual({ ok: true });
        expect(told(ctx, 'movementMsg')).toEqual([base > 0 ? 'voteYes' : 'voteNo']);
        expect(campaign(ctx)?.stage).toBe(base > 0 ? 'on' : undefined);
        expect(movementBlock(ctx.world, ctx.data)).toBe(base > 0 ? 'on' : 'season');
      }
  });

  it('who has no say in it cannot', () => {
    const { ctx } = autumn(plain, 'card-holder');
    expect(send(ctx, 'startMovement', { cause: 'prices' })).toEqual(error('role'));
    expect(getMovement(ctx.world, plain)).toMatchObject({ starts: [], startBlockedKey: 'error.movement.role' });
    expect(send(ctx, 'withdrawMovement')).toEqual(error('none'));
  });

  it('once a season somebody asks him, and a no leaves it open', () => {
    const data = movementData((d) => (d.balance.movement.ask = 1));
    for (const [role, id, yes, no] of [
      [ROLE.groupLeader, 'mv-start-leader', 'start', 'no'],
      [ROLE.externalRelationsHead, 'mv-start-propose', 'propose', 'leave'],
    ] as const) {
      const said = autumn(data, role);
      movementSystem.onMonthEnd!(said.ctx);
      expect(pendingOf(said.ctx, id)!.scope.params.cause).toBe('$t(movementUi.cause.prices)');
      expect(campaign(said.ctx)?.stage).toBe('idea');
      answer(said.ctx, id, yes);
      expect(said.ctx.world.movement!.usedSeason).toBe(said.ctx.world.season);

      const refused = autumn(data, role);
      movementSystem.onMonthEnd!(refused.ctx);
      answer(refused.ctx, id, no);
      pass(refused.ctx, 1);
      expect(campaign(refused.ctx)).toBeNull();
      expect(movementBlock(refused.ctx.world, data)).toBeNull();
      movementSystem.onMonthEnd!(refused.ctx);
      expect(pendingOf(refused.ctx, id)).toBeUndefined();
    }
  });

  it('an NPC leader takes it to the board, where the protagonist has a ballot', () => {
    const data = movementData((d) => {
      d.balance.movement.npc.chance = 100;
      d.balance.movement.vote.base = 5;
    });
    const base = autumn(data, 'card-holder');
    movementSystem.onMonthEnd!(base.ctx);
    expect(told(base.ctx, 'movementMsg')).toEqual(['voteYes']);
    expect(campaign(base.ctx)?.stage).toBe('on');
    expect(send(base.ctx, 'withdrawMovement')).toEqual(error('leaderOnly'));

    for (const reply of ['no', null]) {
      const board = autumn(data, ROLE.boardMember);
      movementSystem.onMonthEnd!(board.ctx);
      expect(campaign(board.ctx)?.stage).toBe('vote');
      expect(campaignBlock(board.ctx.world, data)).toBe('movementOn');
      if (reply) answer(board.ctx, 'mv-start-vote', reply);
      else pass(board.ctx, data.balance.movement.npc.voteDays + 1);
      expect(campaign(board.ctx)?.stage).toBe('on');
      const { params } = board.ctx.world.inbox.findLast((x) => x.titleKey.startsWith('movementMsg'))!;
      expect(params!.no).toBe(reply ? 1 : 0);
    }
  });

  it('the capo of the curva brings along every group that is not at war with his', () => {
    const { ctx } = autumn(plain, ROLE.groupLeader);
    const extra = buildGroup(ctx, 12).group;
    grantProtagonistRole(ctx, ROLE.capoUltras);
    send(ctx, 'startMovement', { cause: 'prices' });
    expect(campaign(ctx)!.groups).toContain(extra.id);
  });
});

describe('the weeks', () => {
  it('fanbases join, it is heard more, our people get tired, the club does not like it', () => {
    const { ctx, group, m } = started(movementData((d) => Object.assign(d.balance.movement.join, { min: 1, max: 1 })));
    const before = relation(ctx, group);
    pass(ctx, 7);
    expect(m.support).toBe(100);
    expect(m.pressure).toBeGreaterThan(0);
    const { base, spread } = plain.balance.movement.wear;
    expect(m.wear).toBeGreaterThanOrEqual(base);
    expect(m.wear).toBeLessThanOrEqual(base + spread);
    expect(relation(ctx, group)).toBeLessThan(before);
    expect(printed(ctx, 'movement')).toEqual(['start', 'wave']);
    expect(getMovement(ctx.world, ctx.data).current).toMatchObject({ stage: 'on', cause: 'prices', wear: 'low', withdrawBlockedKey: null });
  });

  it('honour, relations and reputation bring the others in', () => {
    const { ctx, group, m } = started(movementData((d) => Object.assign(d.balance.movement.join, { min: 0, max: 1 })));
    const odds = () => joinChance(ctx.world, ctx.data, m, group, 'spetia');
    setRivalry(ctx.world, ctx.data, ctx.world.followedClubId, 'spetia', 0);
    const plainOdds = odds();
    setRivalry(ctx.world, ctx.data, ctx.world.followedClubId, 'spetia', 60);
    expect(odds()).toBeGreaterThan(plainOdds);
    setRivalry(ctx.world, ctx.data, ctx.world.followedClubId, 'spetia', 0);
    group.honour = { value: 90, reasons: [], month: '2000-01', moved: 0 };
    expect(odds()).toBeGreaterThan(plainOdds);
    group.honour.value = 50;
    group.stats.reputation = 90;
    expect(odds()).toBeGreaterThan(plainOdds);
  });

  it('a long one can tire a curva out', () => {
    const { wear, maxDays } = real.balance.movement;
    expect(Math.floor(maxDays / 7) * (wear.base + wear.spread / 2) + 8 * wear.match).toBeGreaterThan(wear.tiredFrom);
  });

  it('less voice at home, never away, and the plan says how much', () => {
    const { ctx, m } = started();
    const [home, away] = [ourMatches(ctx.world, true)[0]!, ourMatches(ctx.world, false)[0]!];
    const terms = supportTermsFor(ctx.world, ctx.data, home, 'home');
    const { points } = plain.balance.movement.support;
    expect(terms.movement).toBeLessThan(0);
    expect(terms.movement).toBeGreaterThanOrEqual(-points);
    const { support } = ctx.data.balance;
    expect(computeSupportIndex(support, terms)).toBeLessThan(computeSupportIndex(support, { ...terms, movement: undefined }));
    expect('movement' in supportTermsFor(ctx.world, ctx.data, away, 'away')).toBe(false);
    m.groups = Object.keys(ctx.world.groups);
    expect(supportTermsFor(ctx.world, ctx.data, home, 'home').movement).toBeLessThanOrEqual(terms.movement!);
  });

  it('the events push it and tire it, within 0 and 100', () => {
    const { ctx, m } = started();
    applyEffect(ctx, { type: 'movement', op: 'push', delta: 5 }, noScope);
    applyEffect(ctx, { type: 'movement', op: 'wear', delta: 7 }, noScope);
    expect([m.pressure, m.wear]).toEqual([5, 7]);
    applyEffect(ctx, { type: 'movement', op: 'push', delta: -50 }, noScope);
    expect(m.pressure).toBe(0);
  });
});

/** The last day of a campaign against `cause`, with these numbers. */
function ended(heat: number, cause: 'prices' | 'tv' | 'card' = 'prices', left = 200) {
  const { ctx, group, m } = started();
  m.cause = cause;
  m.measureId = cause === 'card' ? measure(ctx, 'fanCard', left) : null;
  const until = ctx.world.politics.measures[0]?.until;
  // Not on a day on which a week closes.
  m.since = addDays(ctx.world.date, -60);
  m.dueOn = addDays(ctx.world.date, 1);
  Object.assign(m, { pressure: heat, support: heat, wear: 0 });
  const before = { ...group.stats };
  pass(ctx, 1);
  return { ctx, group, before, until, last: ctx.world.movement!.last!, relief: ctx.world.movement!.relief };
}

describe('the end', () => {
  it('four outcomes, each with its numbers, its message and its news', () => {
    const { effects } = plain.balance.movement;
    for (const [heat, outcome] of [[90, 'won'], [50, 'partial'], [30, 'compromise'], [5, 'failed']] as const) {
      const { ctx, group, before, last, relief } = ended(heat);
      expect(last).toEqual({ cause: 'prices', outcome, on: ctx.world.date });
      expect(campaign(ctx)).toBeNull();
      for (const k of ['respect', 'reputation', 'publicImage', 'cohesion'] as const) expect(group.stats[k], `${outcome} ${k}`).toBeCloseTo(before[k] + effects[outcome][k]);
      expect(relief === null).toBe(outcome === 'compromise' || outcome === 'failed');
      expect(told(ctx, 'movementMsg')).toEqual([`end.${outcome}${relief ? '.prices' : ''}`]);
      expect(printed(ctx, 'movement')).toEqual([outcome, 'start'].sort());
      const holds = (c: Condition) => evaluateCondition(ctx, c, noScope);
      for (const o of MOVEMENT_OUTCOMES) expect(holds({ type: 'movementOver', outcomes: [o], withinDays: 30 })).toBe(o === outcome);
      expect(holds({ type: 'movement', on: false })).toBe(true);
      ctx.setDate(addDays(ctx.world.date, 31));
      expect(holds({ type: 'movementOver', withinDays: 30 })).toBe(false);
    }
  });

  it('winning on prices or hours is a small thing that ends', () => {
    const { tickets, turnout, days } = plain.balance.movement.relief;
    const prices = ended(90);
    expect(easedTicket(prices.ctx.world, plain, 40)).toBe(Math.round(40 * tickets.won));
    expect(easedTurnout(prices.ctx.world, plain)).toBe(1);
    prices.ctx.setDate(addDays(prices.ctx.world.date, days + 1));
    expect(easedTicket(prices.ctx.world, plain, 40)).toBe(40);
    const tv = ended(50, 'tv');
    expect([easedTurnout(tv.ctx.world, plain), easedTicket(tv.ctx.world, plain, 40)]).toEqual([turnout.partial, 40]);
  });

  it('a real measure gets shorter and weighs less in the next decisions; without a result nothing moves', () => {
    const { measure: cut, kinds } = plain.balance.movement.relief;
    for (const [heat, outcome] of [[90, 'won'], [50, 'partial']] as const) {
      const { ctx, until } = ended(heat, 'card');
      const now = ctx.world.politics.measures[0]!.until;
      expect(now < until!).toBe(true);
      expect(diffDays(ctx.world.date, now)).toBe(Math.floor(diffDays(ctx.world.date, until!) * cut[outcome]));
      expect([easedMeasure(ctx.world, plain, 'fanCard'), easedMeasure(ctx.world, plain, 'riskTrips')]).toEqual([kinds[outcome], 1]);
      expect(told(ctx, 'movementMsg')).toEqual([`end.${outcome}.measure`]);
    }
    const lost = ended(5, 'card');
    expect(lost.ctx.world.politics.measures[0]!.until).toBe(lost.until);
  });

  it('withdrawing costs something and is not one of the outcomes', () => {
    const { ctx, group } = started();
    send(ctx, 'withdrawMovement');
    expect(ctx.world.movement).toMatchObject({ campaign: null, last: { outcome: 'withdrawn' }, relief: null });
    expect(group.stats.respect).toBe(50 + plain.balance.movement.effects.withdrawn.respect);
    expect(told(ctx, 'movementMsg')).toEqual(['withdrawn']);
    expect(evaluateCondition(ctx, { type: 'movementOver', withinDays: 1 }, noScope)).toBe(true);
    expect(evaluateCondition(ctx, { type: 'movementOver', outcomes: [...MOVEMENT_OUTCOMES], withinDays: 1 }, noScope)).toBe(false);
    // From an event, which tells it itself.
    const other = started();
    applyEffect(other.ctx, { type: 'movement', op: 'withdraw' }, noScope);
    expect([campaign(other.ctx), told(other.ctx, 'movementMsg')]).toEqual([null, []]);
  });

  it('it is gone with its group', () => {
    const { ctx, group } = started();
    group.dissolvedOn = ctx.world.date;
    pass(ctx, 1);
    expect(campaign(ctx)).toBeNull();
  });
});

describe('conditions', () => {
  it('movement: on, open, causes, support and tiredness', () => {
    const { ctx } = autumn(plain, ROLE.groupLeader);
    const holds = (c: Omit<Extract<Condition, { type: 'movement' }>, 'type'>) => evaluateCondition(ctx, { type: 'movement', ...c }, noScope);
    expect([holds({ on: false }), holds({ on: true }), holds({ open: true }), holds({ open: true, causes: ['card'] }), holds({ minSupport: 0 })]).toEqual([true, false, true, false, false]);
    send(ctx, 'startMovement', { cause: 'prices' });
    Object.assign(campaign(ctx)!, { support: 40, wear: 61 });
    expect([holds({ on: true, causes: ['prices'] }), holds({ on: true, causes: ['tv'] }), holds({ open: true })]).toEqual([true, false, false]);
    expect([holds({ maxSupport: 45 }), holds({ minSupport: 41 }), holds({ minWear: 60 }), holds({ maxWear: 60 })]).toEqual([true, false, true, false]);
    // Somebody else's campaign is not ours.
    getProtagonist(ctx.world).groupId = null;
    getProtagonist(ctx.world).career.affiliatedGroupId = null;
    expect(holds({ on: true })).toBe(false);
  });
});

describe('the same every time', () => {
  const season = (mirror: boolean) => {
    const data = movementData((d) => {
      d.balance.movement = structuredClone(real.balance.movement);
      Object.assign(d.balance.movement.causes.air, { prices: 1, tv: 0, months: [10] });
    });
    const { ctx, group } = autumn(data, ROLE.externalRelationsHead);
    const axis = { far_left: 'far_right', left: 'right', apolitical: 'apolitical', right: 'left', far_right: 'far_left' } as const;
    if (mirror) {
      for (const m of Object.values(ctx.world.members)) m.ideology.axis = axis[m.ideology.axis];
      for (const g of Object.values(ctx.world.groups)) {
        g.ideology.axis = axis[g.ideology.axis];
        g.ideologyPosition = -g.ideologyPosition;
      }
    }
    group.stats.reputation = 70;
    send(ctx, 'startMovement', { cause: 'prices' });
    pass(ctx, 130);
    return { ctx, out: JSON.stringify([ctx.world.movement, ctx.world.truces ?? null, group.stats]) };
  };

  it('same seed, same campaign; and no side of the axis is favoured', () => {
    const { out } = season(false);
    expect(season(false).out).toBe(out);
    expect(season(true).out).toBe(out);
  });

  it('a save keeps it, and an old one without it opens', async () => {
    const { ctx } = season(false);
    const open = async (world: typeof ctx.world) => (await importSaveFile(await exportSaveFile(createSaveFile(world)))).world;
    expect((await open(ctx.world)).movement).toEqual(ctx.world.movement);
    const old = testContext(plain, 3).world;
    expect((await open(old)).movement).toBeUndefined();
  });
});
