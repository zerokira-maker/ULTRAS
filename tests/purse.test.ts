/** The protagonist's own money (M8, block 9): register, what he gives to his group, odd jobs, the fare of an away match. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDays, weekday } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { purseBalanceSchema } from '@/data/schemas/purseBalance';
import { ROLE } from '@/data/schemas/content';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { matchCost, processFollowedMatch } from '@/sim/career/attendance';
import { sumOf } from '@/sim/economy/ledger';
import { give, giveBlock, leftToGive } from '@/sim/economy/giving';
import { doOddJob, jobRestsUntil, jobsGoing, jobsLeft, oddJobBlock } from '@/sim/economy/oddJobs';
import { PURSE_KINDS, movePurse, movedThisMonth, newPurse } from '@/sim/economy/purse';
import { getPurse } from '@/sim/economy/purseViews';
import { affiliatedGroup, nextMatch } from '@/sim/events/context';
import { applyEffect } from '@/sim/events/effects';
import { resolveDecision, triggerEvent } from '@/sim/events/engine';
import { findMatch } from '@/sim/football/state';
import { groupLeaderId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation, getRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import type { TripPlan } from '@/sim/trips/types';
import { as, clubData, engineOf, ourMatches, send, setup, worldOf } from './clubHelpers';
import { answerPending, dataWith, realData, testContext, type TestContext } from './helpers';

const data = realData();
const quiet = clubData();
const cfg = data.balance.purse;
const error = (key: string) => ({ ok: false, errorKey: `error.purse.${key}` });
const registered = (p: Protagonist): number => p.purse.seasons.reduce((sum, s) => sum + sumOf(s.lines), 0);

/** The protagonist with this role in our group and this much in his pocket. */
function with_(money: number, role: string = ROLE.cardHolder, d: GameData = quiet) {
  const ctx = setup(d);
  const { p, group } = as(ctx, role);
  Object.assign(p, { personalMoney: money, purse: newPurse() });
  Object.assign(group, { treasury: 1000, legalFund: 100, ledger: [], ledgerSeasons: [] });
  return { ctx, p, group };
}

describe('register', () => {
  it('writes down what really moves: an expense takes at most what is there', () => {
    const { ctx, p } = with_(30);
    expect(movePurse(ctx.world, data, 'hub', -10)).toBe(-10);
    expect(movePurse(ctx.world, data, 'eventsOut', -50)).toBe(-20);
    expect(movePurse(ctx.world, data, 'tickets', -5)).toBe(0);
    expect(p.personalMoney).toBe(0);
    expect(p.purse.months).toEqual([{ month: ctx.world.date.slice(0, 7), lines: { hub: -10, eventsOut: -20 } }]);
    expect(p.purse.seasons).toEqual([{ season: ctx.world.season, lines: { hub: -10, eventsOut: -20 } }]);
    expect(movedThisMonth(ctx.world, 'hub')).toBe(-10);
  });

  it('only living costs and the fee of a role go below zero, as before', () => {
    const below = PURSE_KINDS.filter((kind) => {
      const { ctx, p } = with_(10);
      movePurse(ctx.world, data, kind, -40);
      return p.personalMoney < 0;
    });
    expect(below).toEqual(['living', 'fees']);
    // Whoever is below zero already pays nothing else, and what comes in is all his.
    const { ctx, p } = with_(-60);
    expect(movePurse(ctx.world, data, 'legal', -10)).toBe(0);
    expect(movePurse(ctx.world, data, 'oddJobs', 25)).toBe(25);
    expect(p.personalMoney).toBe(-35);
  });

  it('nothing else in the source touches his money', () => {
    const src = join(process.cwd(), 'src', 'sim');
    const writes = /\.personalMoney\s*([-+*/]?=(?!=)|\+\+|--)/;
    const guilty = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && writes.test(readFileSync(join(src, f), 'utf8')))
      .map((f) => f.replaceAll('\\', '/'));
    expect(guilty).toEqual(['economy/purse.ts']);
  });

  it.each([
    [21, 'student'],
    [22, 'worker'],
  ])('seed %i, %s: a season of play, every day the register is the money', (seed, occupation) => {
    const engine = GameEngine.newGame(seed, data, {}, { protagonist: { occupation, age: 25 } });
    const world = engine.world as World;
    const p = getProtagonist(world);
    const start = p.personalMoney;
    while (world.date < '2027-07-01') {
      while (answerPending(engine)) void 0;
      if (p.groupId) engine.dispatch({ type: 'giveToGroup', to: 'legalFund', amount: 10 });
      const job = jobsGoing(world, data).find((j) => oddJobBlock(world, data, j) === null);
      if (job) engine.dispatch({ type: 'takeOddJob', jobId: job.id });
      engine.advanceOneDay();
      expect(start + registered(p), world.date).toBeCloseTo(p.personalMoney, 5);
    }
    const old = p.purse.seasons.find((s) => s.season === 2026)!;
    for (const kind of PURSE_KINDS) expect(p.purse.months.reduce((sum, m) => sum + (m.lines[kind] ?? 0), 0), kind).toBeCloseTo(old.lines[kind] ?? 0, 5);
    expect(p.purse.months).toHaveLength(12);
    expect(old.lines.living).toBeLessThan(0);
  }, 120_000);
});

describe('giving to the group', () => {
  it('goes from his pocket to the fund he chooses, and is worth a little', () => {
    const { ctx, p, group } = with_(200);
    const leader = groupLeaderId(group)!;
    const [respect, relation] = [p.status.respect, getRelation(ctx.world, p.id, leader)];
    expect(send(ctx, 'giveToGroup', { to: 'treasury', amount: 50 })).toEqual({ ok: true });
    expect(send(ctx, 'giveToGroup', { to: 'legalFund', amount: 25 })).toEqual({ ok: true });
    expect([p.personalMoney, group.treasury, group.legalFund]).toEqual([125, 1050, 125]);
    expect(group.ledger.at(-1)).toMatchObject({ lines: { given: 50 }, legal: { given: 25 } });
    expect(p.purse.months.at(-1)!.lines).toEqual({ given: -75 });
    expect(p.status.respect).toBeGreaterThan(respect);
    expect(p.status.respect - respect).toBeLessThan(1);
    expect(getRelation(ctx.world, p.id, leader)).toBeGreaterThan(relation);
  });

  it('is worth the same in small pieces', () => {
    const worth = (amount: number) => {
      const { ctx, p, group } = with_(500);
      const leader = groupLeaderId(group)!;
      const [respect, relation] = [p.status.respect, getRelation(ctx.world, p.id, leader)];
      for (let given = 0; given < 100; given += amount) expect(send(ctx, 'giveToGroup', { to: 'treasury', amount })).toEqual({ ok: true });
      return [p.status.respect - respect, getRelation(ctx.world, p.id, leader) - relation].map((n) => Math.round(n * 100) / 100);
    };
    for (const amount of cfg.give.steps) expect(worth(amount), String(amount)).toEqual([cfg.give.per100.respect, cfg.give.per100.leader]);
  });

  it('stops at the limit of the month, which starts again with the next one', () => {
    const { ctx, p } = with_(5000);
    ctx.setDate('2026-09-30');
    for (let given = 0; given < cfg.give.monthMax; given += 50) expect(send(ctx, 'giveToGroup', { to: 'treasury', amount: 50 })).toEqual({ ok: true });
    expect(leftToGive(ctx.world, data)).toBe(0);
    expect(send(ctx, 'giveToGroup', { to: 'legalFund', amount: 10 })).toEqual(error('monthMax'));
    expect(p.personalMoney).toBe(5000 - cfg.give.monthMax);
    ctx.setDate('2026-10-01');
    expect(giveBlock(ctx.world, data, 50)).toBeNull();
  });

  it('not without the money, not another sum, not to a group he is not in', () => {
    const { ctx, p, group } = with_(9);
    expect(send(ctx, 'giveToGroup', { to: 'treasury', amount: 10 })).toEqual(error('noMoney'));
    p.personalMoney = 500;
    expect(send(ctx, 'giveToGroup', { to: 'treasury', amount: 33 })).toEqual(error('badAmount'));
    p.groupId = null;
    expect(send(ctx, 'giveToGroup', { to: 'treasury', amount: 10 })).toEqual(error('notMember'));
    expect(give(ctx.world, data, 'treasury', 10)).toBe(0);
    expect([p.personalMoney, group.treasury]).toEqual([500, 1000]);
  });

  it('in an event he gives at most what he has, and it counts for the month', () => {
    const { ctx, p, group } = with_(30, ROLE.groupLeader);
    applyEffect(ctx, { type: 'give', to: 'treasury', amount: 50 }, { actors: {}, params: {}, eventId: 'test' });
    expect([p.personalMoney, group.treasury]).toEqual([0, 1030]);
    expect(leftToGive(ctx.world, data)).toBe(cfg.give.monthMax - 30);
  });
});

describe('odd jobs', () => {
  /** A day without a match and a job he can take. */
  function free(money = 100, d: GameData = quiet) {
    const all = with_(money, ROLE.cardHolder, d);
    all.ctx.setDate('2026-09-09');
    all.p.career.matchPlan = {};
    all.p.career.seasonTicketSeason = null;
    all.p.attributes.physique = 15;
    return { ...all, job: jobsGoing(all.ctx.world, d)[0]! };
  }

  it('the same ones all week long, others another week, never by chance', () => {
    const { ctx } = free();
    const weeks = Array.from({ length: 12 }, (_, w) => {
      const days = Array.from({ length: 7 }, (_, i) => {
        ctx.setDate(addDays('2026-09-07', w * 7 + i));
        return jobsGoing(ctx.world, data).map((j) => j.id).join();
      });
      expect(new Set(days).size).toBe(1);
      return days[0]!;
    });
    expect(weekday('2026-09-07')).toBe(1);
    expect(new Set(weeks).size).toBeGreaterThan(2);
    expect(new Set(weeks.flatMap((w) => w.split(','))).size).toBe(cfg.oddJobs.jobs.length);
  });

  it('pays at once and takes its toll', () => {
    const { ctx, p } = free();
    const job = cfg.oddJobs.jobs.find((j) => j.id === 'warehouse')!;
    Object.assign(p.personalLife, { partner: 'partner', partnerSatisfaction: 60 });
    Object.assign(p.job, { monthlySalary: 1200, standing: 60 });
    p.status.morale = 50;
    const pay = doOddJob(ctx.world, data, job);
    expect(pay).toBeGreaterThanOrEqual(job.pay.min);
    expect(pay).toBeLessThanOrEqual(job.pay.max);
    expect([p.personalMoney, p.purse.months.at(-1)!.lines]).toEqual([100 + pay, { oddJobs: pay }]);
    expect([p.status.morale, p.personalLife.partnerSatisfaction, p.job.standing]).toEqual([50 + job.morale, 60 + job.partner, 60 + job.standing]);
  });

  it('only for who needs it, fit and free, with some rest and a limit a month', () => {
    const { ctx, p, job } = free();
    const why = () => oddJobBlock(ctx.world, data, job);
    expect(why()).toBeNull();
    expect(oddJobBlock(ctx.world, data, cfg.oddJobs.jobs.find((j) => !jobsGoing(ctx.world, data).includes(j))!)).toBe('notOffered');
    p.personalMoney = cfg.oddJobs.below;
    expect(why()).toBe('wellOff');
    p.personalMoney = 100;
    p.status.injuryUntil = addDays(ctx.world.date, 5);
    expect(why()).toBe('injured');
    p.status.injuryUntil = null;
    p.attributes.physique = 1;
    const mover = { ...job, needs: { key: 'physique' as const, min: 9 } };
    const own = dataWith((d) => (d.balance.purse.oddJobs.jobs = [mover]));
    expect(oddJobBlock(ctx.world, own, own.balance.purse.oddJobs.jobs[0]!)).toBe('tooWeak');

    expect(send(ctx, 'takeOddJob', { jobId: job.id })).toEqual({ ok: true });
    expect(send(ctx, 'takeOddJob', { jobId: job.id })).toEqual(error('resting'));
    expect(jobRestsUntil(ctx.world, data)).toBe(addDays(ctx.world.date, cfg.oddJobs.restDays));
    p.purse.jobs = Array.from({ length: cfg.oddJobs.perMonth[p.job.kind]! }, () => '2026-09-01');
    expect([jobsLeft(ctx.world, data), why()]).toEqual([0, 'monthFull']);
    ctx.setDate('2026-10-01');
    expect(jobsLeft(ctx.world, data)).toBe(cfg.oddJobs.perMonth[p.job.kind]);
    expect(send(ctx, 'takeOddJob', { jobId: 'nothing' })).toEqual(error('notOffered'));
  });

  it('not on the day of a match, whatever he says he will do', () => {
    const { ctx, p } = free();
    const home = ourMatches(ctx.world, true)[0]!;
    ctx.setDate(home.date);
    p.career.matchPlan[home.id] = true;
    expect(oddJobBlock(ctx.world, data, jobsGoing(ctx.world, data)[0]!)).toBe('matchToday');
    p.career.matchPlan[home.id] = false;
    expect(oddJobBlock(ctx.world, data, jobsGoing(ctx.world, data)[0]!)).toBe('matchToday');
    ctx.setDate(addDays(home.date, 1));
    expect(oddJobBlock(ctx.world, data, jobsGoing(ctx.world, data)[0]!)).toBeNull();
  });

  it('every occupation has its limit', () => {
    expect(Object.keys(cfg.oddJobs.perMonth).sort()).toEqual(Object.keys(data.balance.career.occupations).sort());
  });
});

describe('the seat in the car', () => {
  /** Two days before an away match, with a friend who has a seat. */
  function offered(seed = 3) {
    const ctx = testContext(data, seed);
    const p = getProtagonist(ctx.world);
    p.personalMoney = 1000;
    p.roles = ['curva-fan'];
    const friend = affiliatedGroup(ctx.world)!.memberIds.find((id) => id !== p.id)!;
    changeRelation(ctx.world, p.id, friend, 60);
    ctx.setDate('2026-09-01');
    while (nextMatch(ctx.world, data)?.home !== false) ctx.setDate(addDays(ctx.world.date, 1));
    ctx.setDate(addDays(nextMatch(ctx.world, data)!.date, -1));
    const { match } = findMatch(ctx.world, nextMatch(ctx.world, data)!.matchId)!;
    return { ctx, p, match };
  }
  const join = (ctx: TestContext) => {
    const d = ctx.world.events.pending.find((e) => e.eventId === 'away-trip-offer')!;
    return resolveDecision(ctx, d.messageId, 'join');
  };

  it.each([3, 5, 8])('seed %i: he is told the real price, pays it at once and nothing more on the day', (seed) => {
    const { ctx, p, match } = offered(seed);
    const cost = matchCost(ctx.world, data, p, match);
    expect(cost).toBeGreaterThan(0);
    expect(triggerEvent(ctx, 'away-trip-offer', { force: true })).toBe(true);
    expect(ctx.world.inbox.at(-1)!.params).toMatchObject({ fare: cost });
    expect(join(ctx)).toEqual({ ok: true });
    expect(p.personalMoney).toBe(1000 - cost);
    expect(p.purse.months.at(-1)!.lines).toEqual({ trips: -cost });
    expect(matchCost(ctx.world, data, p, match)).toBe(0);
    // Nothing more is asked of him also if the trip costs more on the day.
    ctx.world.matchdayPlans[match.id] = { travel: { status: 'planned', transport: 'bus', perHead: cost + 20 } as unknown as TripPlan } as World['matchdayPlans'][string];
    expect(matchCost(ctx.world, data, p, match)).toBe(0);
    delete ctx.world.matchdayPlans[match.id];
    // Already paid: nobody offers him the same seat again.
    expect(triggerEvent(ctx, 'away-trip-offer', { force: true })).toBe(false);

    ctx.setDate(match.date);
    match.result = { home: 0, away: 0, aet: false, pens: null, winnerId: null };
    processFollowedMatch(ctx);
    expect(p.career.lastMatch).toMatchObject({ matchId: match.id, attended: true });
    expect(p.purse.months.reduce((sum, m) => sum + (m.lines.trips ?? 0), 0)).toBe(-cost);
    expect(p.purse.settled).toEqual([]);
  });

  it('cannot be taken without the money', () => {
    const { ctx, p, match } = offered();
    p.personalMoney = matchCost(ctx.world, data, p, match) - 1;
    expect(triggerEvent(ctx, 'away-trip-offer', { force: true })).toBe(true);
    expect(join(ctx).ok).toBe(false);
  });

  it.each([true, false])('if the trip is banned the money comes back, and he is told (still going: %s)', (going) => {
    const { ctx, p, match } = offered();
    triggerEvent(ctx, 'away-trip-offer', { force: true });
    join(ctx);
    p.career.matchPlan[match.id] = going;
    const cost = 1000 - p.personalMoney;
    ctx.world.matchdayPlans[match.id] = { travel: { status: 'banned', prescriptions: { bannedBy: 'questura' } } as TripPlan } as World['matchdayPlans'][string];
    ctx.setDate(match.date);
    match.result = { home: 0, away: 0, aet: false, pens: null, winnerId: null };
    processFollowedMatch(ctx);
    expect(p.personalMoney).toBe(1000);
    expect(p.purse.seasons.reduce((sum, s) => sum + (s.lines.trips ?? 0), 0)).toBe(0);
    expect(ctx.world.inbox.at(-1)).toMatchObject({ bodyKey: 'trips.msg.missedBanned.refunded', params: { refunded: cost } });
  });
});

describe('events, screen, save', () => {
  const EVENTS = data.events.filter((e) => e.id.startsWith('purse-'));

  it('five events, whose costs he can always pay', () => {
    expect(EVENTS.map((e) => e.id)).toEqual(['purse-cellar', 'purse-boiler', 'purse-empty-pockets', 'purse-debt-day', 'purse-group-short']);
    for (const { id, choices } of EVENTS)
      for (const c of choices) {
        const costs = c.effects.flatMap((e) => (e.type === 'money' && e.delta < 0 ? [-e.delta] : e.type === 'give' ? [e.amount] : []));
        // None later on, or by chance: he would be told he has paid what he may not have.
        const anywhere = JSON.stringify(c.effects).match(/"type":"money","delta":-|"type":"give"/g) ?? [];
        expect(anywhere, `${id}/${c.id}`).toHaveLength(costs.length);
        for (const cost of costs) expect(c.requires, `${id}/${c.id}`).toContainEqual({ type: 'stat', key: 'personalMoney', min: cost });
      }
  });

  it('who lends him money is who wants it back', () => {
    const d = clubData((x) => void x.events.push(...EVENTS));
    const { ctx, p, group } = with_(10, ROLE.cardHolder, d);
    const mate = group.memberIds.find((id) => id !== p.id)!;
    changeRelation(ctx.world, p.id, mate, 60);
    const match = ourMatches(ctx.world)[0]!;
    ctx.setDate(addDays(match.date, -2));
    expect(triggerEvent(ctx, 'purse-empty-pockets', { force: true, actors: { mate } })).toBe(true);
    const asked = ctx.world.events.pending.at(-1)!;
    expect(resolveDecision(ctx, asked.messageId, 'borrow')).toEqual({ ok: true });
    expect(p.personalMoney).toBe(60);
    const engine = engineOf(ctx);
    const world = worldOf(engine);
    while (!world.events.pending.some((e) => e.eventId === 'purse-debt-day') && world.date < addDays(match.date, 40)) engine.advanceOneDay();
    const debt = world.events.pending.find((e) => e.eventId === 'purse-debt-day')!;
    expect(debt.scope.actors.mate).toBe(mate);
  });

  it('the tables of the screen add up to what is in his pocket', () => {
    const { ctx, p } = with_(812.4);
    ctx.setDate('2026-09-10');
    movePurse(ctx.world, data, 'salary', 200.3);
    ctx.setDate('2026-10-02');
    movePurse(ctx.world, data, 'tickets', -25);
    movePurse(ctx.world, data, 'hub', -7.7);
    const { money, months, seasons } = getPurse(ctx.world, data);
    expect([money, months.closing.at(-1), seasons.closing.at(-1)]).toEqual([980, 980, 980]);
    expect(p.personalMoney).toBe(980);
    expect(months.opening + months.net.reduce((a, b) => a + b, 0)).toBe(980);
    expect(months.periods).toEqual(['2026-07', '2026-08', '2026-09', '2026-10']);
    expect(seasons.rows.map((r) => r.kind).sort()).toEqual(['hub', 'salary', 'tickets']);
  });

  it('the numbers are valid', () => {
    expect(purseBalanceSchema.parse(cfg)).toEqual(cfg);
    // An odd job is no second salary: the best month of a worker is worth less than a tenth of his wage.
    const best = Math.max(...cfg.oddJobs.jobs.map((j) => j.pay.max)) * cfg.oddJobs.perMonth.worker!;
    expect(best).toBeLessThan(data.balance.career.occupations.worker!.salary.min / 10);
  });

  it('a saved game goes on the same way; without the register it is not a save', async () => {
    const { ctx, p } = with_(300);
    send(ctx, 'giveToGroup', { to: 'treasury', amount: 25 });
    const engine = engineOf(ctx);
    for (let i = 0; i < 40; i++) engine.advanceOneDay();
    const loaded = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
    const again = engineOf({ world: loaded.world, data: ctx.data } as TestContext);
    for (const e of [engine, again]) for (let i = 0; i < 40; i++) e.advanceOneDay();
    expect(again.stateHash()).toBe(engine.stateHash());
    const me = getProtagonist(worldOf(again));
    expect(me.purse.months.length).toBeGreaterThan(1);
    expect(300 + registered(me)).toBeCloseTo(me.personalMoney, 5);

    const broken = structuredClone(createSaveFile(engine.exportWorld())) as unknown as { world: { members: Record<string, { purse?: unknown }> } };
    delete broken.world.members[p.id]!.purse;
    expect(() => parseSaveFile(broken)).toThrow(/purse/);
  });
});
