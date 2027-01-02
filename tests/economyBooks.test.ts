/** The books of the group (M8, block 4): both funds in the ledger, seasons, forecast, tables of the economy screen. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { seasonOf, type World } from '@/core/world';
import { economyBalanceSchema } from '@/data/schemas/balance';
import { followedGroups } from '@/sim/curva/queries';
import { cashForecast } from '@/sim/economy/forecast';
import { CASH_KINDS, LEGAL_KINDS, moveCash, moveLegalFund, sumOf, type LedgerEntry } from '@/sim/economy/ledger';
import { buildBook, getEconomy, wholeShares, type BookView, type GroupBooks } from '@/sim/economy/views';
import { applyEffect } from '@/sim/events/effects';
import { protagonistGroupId } from '@/sim/group/queries';
import { foundGroup } from '@/sim/group/split';
import type { Group } from '@/sim/group/types';
import { payLegalCost } from '@/sim/law/justice';
import { planOf } from '@/sim/support/planBase';
import { upcomingAway } from '@/sim/trips/plan';
import { answerPending, dataWith, realData, testContext, type TestContext } from './helpers';
import { bringMatch, send } from './mediaHelpers';

const data = realData();
const ours = (world: World): Group => world.groups[protagonistGroupId(world)!]!;
const books = (world: World): GroupBooks => getEconomy(world, data).books!;

/** Months of the ledger that belong to a season. */
const monthsOf = (g: Group, season: number): LedgerEntry[] =>
  g.ledger.filter((e) => seasonOf(`${e.month}-01`, data.balance.time.seasonStart) === season);

function sameTotals(months: LedgerEntry[], season: LedgerEntry, what: string): void {
  for (const k of CASH_KINDS)
    expect(months.reduce((t, e) => t + (e.lines[k] ?? 0), 0), `${what} ${k}`).toBeCloseTo(season.lines[k] ?? 0, 5);
  for (const k of LEGAL_KINDS)
    expect(months.reduce((t, e) => t + (e.legal[k] ?? 0), 0), `${what} fund ${k}`).toBeCloseTo(season.legal[k] ?? 0, 5);
}

/** Along the rows, down the columns, from one balance to the next. */
function addsUp(book: BookView): void {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  let balance = book.opening;
  book.periods.forEach((_, i) => {
    const column = sum(book.rows.map((r) => r.cells[i]!));
    expect(book.net[i]).toBe(column);
    expect(book.income[i]! + book.expenses[i]!).toBe(column);
    balance += column;
    expect(book.closing[i]).toBe(balance);
  });
  for (const r of book.rows) expect(r.total).toBe(sum(r.cells));
  for (const n of [...book.rows.flatMap((r) => r.cells), ...book.closing]) expect(Number.isInteger(n)).toBe(true);
}

describe('ledger of the two funds', () => {
  it('writes every movement in its month and in its season', () => {
    const ctx = testContext(data);
    const g = ours(ctx.world);
    Object.assign(g, { treasury: 1000, legalFund: 50 });
    ctx.setDate('2027-06-30');
    moveCash(ctx.world, data, g, 'trips', -120.4);
    expect(moveLegalFund(ctx.world, data, g, 'lawyers', -80)).toBe(-50);
    expect(moveLegalFund(ctx.world, data, g, 'lawyers', -1)).toBe(0);
    ctx.setDate('2027-07-01');
    moveCash(ctx.world, data, g, 'trips', -30);
    moveLegalFund(ctx.world, data, g, 'dues', 12);
    expect(g).toMatchObject({ treasury: 849.6, legalFund: 12 });
    expect(g.ledger).toEqual([
      { month: '2027-06', lines: { trips: -120.4 }, legal: { lawyers: -50 } },
      { month: '2027-07', lines: { trips: -30 }, legal: { dues: 12 } },
    ]);
    expect(g.ledgerSeasons).toEqual([
      { season: 2026, lines: { trips: -120.4 }, legal: { lawyers: -50 } },
      { season: 2027, lines: { trips: -30 }, legal: { dues: 12 } },
    ]);
  });

  it('keeps as many months and seasons as the balance says', () => {
    const short = dataWith((d) => (d.balance.economy.ledgerSeasons = 2));
    const ctx = testContext(short);
    const g = ours(ctx.world);
    for (let year = 2026; year < 2031; year++)
      for (const m of ['08', '12']) {
        ctx.setDate(`${year}-${m}-10`);
        moveCash(ctx.world, short, g, 'dues', 10);
      }
    expect(g.ledgerSeasons.map((s) => s.season)).toEqual([2029, 2030]);
    expect(g.ledgerSeasons[1]!.lines.dues).toBe(20);
    // The season in progress is always whole, month by month.
    expect(economyBalanceSchema.safeParse({ ...data.balance.economy, ledgerMonths: 11 }).success).toBe(false);
  });

  it('what goes from the cash to the legal fund is in both', () => {
    const ctx = testContext(data);
    const g = lead(ctx);
    Object.assign(g, { treasury: 500, legalFund: 0, ledger: [], ledgerSeasons: [] });
    const amount = data.balance.justice.fundSteps[0]!;
    expect(send(ctx, 'moveToLegalFund', { amount })).toEqual({ ok: true });
    expect(g).toMatchObject({ treasury: 500 - amount, legalFund: amount });
    expect(g.ledger[0]).toMatchObject({ lines: { legalFund: -amount }, legal: { transfer: amount } });
  });

  it('a legal cost takes the fund first, then the cash; events of the two signs stay apart', () => {
    const ctx = testContext(data);
    const g = ours(ctx.world);
    Object.assign(g, { treasury: 1000, legalFund: 100, ledger: [], ledgerSeasons: [] });
    payLegalCost(ctx.world, data, ctx.world.members[g.memberIds.find((id) => id !== ctx.world.protagonistId)!]!, 150);
    const scope = { actors: {}, params: {} };
    applyEffect(ctx, { type: 'treasury', delta: 20 }, scope);
    applyEffect(ctx, { type: 'treasury', delta: -35 }, scope);
    expect(g.ledger[0]).toMatchObject({ lines: { legal: -50, eventsIn: 20, eventsOut: -35 }, legal: { costs: -100 } });
  });

  it('nothing else in the source touches the two funds', () => {
    const src = join(process.cwd(), 'src', 'sim');
    const writes = /\.(treasury|legalFund)\s*([-+*/]?=(?!=)|\+\+|--)/;
    const guilty = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && writes.test(readFileSync(join(src, f), 'utf8')))
      .map((f) => f.replaceAll('\\', '/'));
    expect(guilty).toEqual(['economy/ledger.ts']);
  });
});

function lead(ctx: TestContext): Group {
  const g = ours(ctx.world);
  const p = ctx.world.members[ctx.world.protagonistId]!;
  p.groupId = g.id;
  if (!g.memberIds.includes(p.id)) g.memberIds.push(p.id);
  p.roles = ['group-leader'];
  g.roles['group-leader'] = [p.id];
  return g;
}

describe('three seasons', () => {
  it.each([4242, 11])('seed %i: months add up to seasons, days to the ledger, tables to the euro', (seed) => {
    const engine = GameEngine.newGame(seed, data);
    const world = engine.world as World;
    const total = (g: Group, fund: 'lines' | 'legal') => g.ledgerSeasons.reduce((t, s) => t + sumOf(s[fund]), 0);
    const start = new Map(
      followedGroups(world).map((g) => [g.id, { cash: g.treasury - total(g, 'lines'), fund: g.legalFund - total(g, 'legal') }]),
    );
    while (world.date < '2029-08-15') {
      while (answerPending(engine)) void 0;
      engine.advanceOneDay();
      for (const g of followedGroups(world)) {
        const from = start.get(g.id);
        if (!from) continue;
        // To the cent: a movement outside the ledger would show the same day.
        expect(g.treasury, `${world.date} ${g.name}`).toBeCloseTo(from.cash + total(g, 'lines'), 5);
        expect(g.legalFund, `${world.date} ${g.name}`).toBeCloseTo(from.fund + total(g, 'legal'), 5);
      }
      if (!/-(01|15|30)$/.test(world.date)) continue;
      for (const g of followedGroups(world)) {
        const season = g.ledgerSeasons.find((s) => s.season === world.season) ?? { lines: {}, legal: {} };
        sameTotals(monthsOf(g, world.season), season, `${world.date} ${g.name}`);
      }
      const view = books(world);
      for (const book of [view.months, view.seasons, view.legal, view.forecast]) addsUp(book);
      expect(view.months.closing.at(-1)).toBe(Math.round(engine.getSnapshot().treasury!));
      expect(view.seasons.closing.at(-1)).toBe(view.cash);
      expect(view.legal.closing.at(-1)).toBe(view.legalFund);
      // The season in progress is the total of its months.
      expect(view.seasons.net.at(-1)).toBe(view.months.net.reduce((a, b) => a + b, 0));
    }
    expect(ours(world).ledgerSeasons.map((s) => s.season)).toEqual([2026, 2027, 2028, 2029]);
    expect(books(world).seasons.periods).toEqual(['2026', '2027', '2028', '2029']);
    expect(books(world).months.periods).toEqual(['2029-07', '2029-08']);
  }, 120_000);
});

describe('tables', () => {
  it('whole shares: they add up, each less than one euro from its value', () => {
    expect(wholeShares([10.4, 10.4, 10.4], 31)).toEqual([11, 10, 10]);
    expect(wholeShares([-0.4, 0, 5], 5)).toEqual([0, 0, 5]);
    expect(wholeShares([], 0)).toEqual([]);
    for (let i = 1; i < 200; i++) {
      const values = Array.from({ length: 9 }, (_, k) => (((i * 7919 + k * 104729) % 4001) - 2000) / 10);
      const sum = values.reduce((a, b) => a + b, 0);
      for (const total of [Math.floor(sum), Math.ceil(sum)]) {
        const out = wholeShares(values, total);
        expect(out.reduce((a, b) => a + b, 0)).toBe(total + 0);
        out.forEach((n, k) => expect(Math.abs(n - values[k]!)).toBeLessThan(1));
      }
    }
  });

  it('leaves out the rows with nothing in them, keeps the months without movements', () => {
    const book = buildBook(CASH_KINDS, [{ id: '2026-07', lines: { dues: 10.6 } }, { id: '2026-08', lines: {} }], 99.6);
    expect(book.rows).toEqual([{ kind: 'dues', cells: [10, 0], total: 10 }]);
    expect(book).toMatchObject({ opening: 100, closing: [110, 110], net: [10, 0], income: [10, 0], expenses: [0, 0] });
  });

  it('of a group born in the season, the months start with it', () => {
    const ctx = testContext(data);
    const p = ctx.world.members[ctx.world.protagonistId]!;
    ctx.setDate('2027-02-10');
    const g = foundGroup(ctx, p.id, []);
    const opening = Math.round(g.treasury);
    ctx.setDate('2027-04-03');
    moveCash(ctx.world, data, g, 'dues', 40);
    const view = books(ctx.world);
    expect(view).toMatchObject({ groupName: g.name, newborn: true });
    expect(view.months.periods).toEqual(['2027-02', '2027-03', '2027-04']);
    expect(view.months).toMatchObject({ opening, closing: [opening, opening, opening + 40] });
    // The season after it is a group like the others.
    ctx.world.season = 2027;
    ctx.setDate('2027-08-03');
    expect(books(ctx.world)).toMatchObject({ newborn: false, months: { periods: ['2027-07', '2027-08'] } });
  });

  it('no group, no books', () => {
    const { world } = testContext(data);
    const p = world.members[world.protagonistId] as unknown as { groupId: null; career: { affiliatedGroupId: null } };
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    expect(getEconomy(world, data)).toEqual({ books: null, merch: null, accounts: null, dealings: null });
  });
});

describe('forecast', () => {
  it('the last day of the month it tells what the month end writes', () => {
    const engine = GameEngine.newGame(5, data);
    const world = engine.world as World;
    const until = (date: string): void => {
      while (world.date < date) {
        while (answerPending(engine)) void 0;
        engine.advanceOneDay();
      }
      while (answerPending(engine)) void 0;
    };
    const g = ours(world);
    let checked = 0;
    for (const last of ['2026-10-31', '2026-11-30', '2026-12-31']) {
      until(last);
      const size = g.memberIds.length;
      const [now] = cashForecast(world, data, g);
      const month = last.slice(0, 7);
      expect(now!.month).toBe(month);
      const before = { ...(g.ledger.at(-1)?.lines ?? {}) };
      engine.advanceOneDay();
      // Somebody who comes or goes that very day pays, or does not: it could not be known.
      if (g.memberIds.length !== size) continue;
      const after = g.ledger.find((e) => e.month === month)!.lines;
      for (const k of ['dues', 'bar', 'cards', 'rent', 'material'] as const)
        expect(after[k] ?? 0, `${month} ${k}`).toBe((before[k] ?? 0) + (now!.lines[k] ?? 0));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  }, 60_000);

  it('counts the trips in the calendar and the choreographies of the plans, not what is called off or done', () => {
    const ctx = testContext(data);
    const g = ours(ctx.world);
    g.treasury = 50_000;
    const spent = (kind: 'trips' | 'choreography') =>
      cashForecast(ctx.world, data, g).reduce((t, m) => t + (m.lines[kind] ?? 0), 0);
    const trips = spent('trips');
    expect(trips).toBeLessThan(0);
    const away = upcomingAway(ctx.world, 1)[0]!;
    planOf(ctx.world, away.match.id).travel = { status: 'banned' } as never;
    expect(spent('trips')).toBeGreaterThan(trips);

    expect(spent('choreography')).toBe(0);
    const home = bringMatch(ctx, true, 10);
    const plan = planOf(ctx.world, home.id);
    plan.choreographyId = 'card-mosaic';
    const cost = data.content.choreographies.choreographies.find((c) => c.id === 'card-mosaic')!.cost;
    expect(spent('choreography')).toBe(-cost);
    plan.prematch = { choreography: null, banners: [], delayed: false, setlist: [], carried: [] };
    expect(spent('choreography')).toBe(0);
  });

  it('in the last months of a season it stops the expected cash there, and says so', () => {
    const ctx = testContext(data);
    expect(books(ctx.world)).toMatchObject({ pastCalendar: false, expected: { month: '2026-12' } });
    ctx.setDate('2027-06-20');
    const view = books(ctx.world);
    expect(view.forecast.periods).toEqual(['2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11']);
    expect(view).toMatchObject({ pastCalendar: true, expected: { month: '2027-06', cash: view.forecast.closing[0] } });
  });

  it('never below zero, and it changes nothing', () => {
    const ctx = testContext(data);
    const g = ours(ctx.world);
    g.treasury = 0;
    g.hq = { ...(g.hq ?? {}), level: 'full' } as Group['hq'];
    g.baseMembers = 0;
    const before = JSON.stringify(ctx.world);
    const view = books(ctx.world);
    expect(JSON.stringify(ctx.world)).toBe(before);
    for (const n of view.forecast.closing) expect(n).toBeGreaterThanOrEqual(0);
    expect(view.forecast.periods).toHaveLength(data.balance.economy.forecastMonths);
    expect(view.forecast.periods[0]).toBe('2026-07');
    addsUp(view.forecast);
  });
});
