/**
 * What the group can expect to earn and spend in the next months (balance economy.forecastMonths),
 * the current one included for the part that has still to come. Pure: nothing is reserved or decided.
 *
 *   fixed lines      financeBreakdown() with the people and the hq of today (sim/economy/groupFinance.ts)
 *   trips            every away match in the calendar, on its plan or, without one, on the default one
 *   choreographies   the ones already in a match plan
 *
 * Legal costs, events, worn out material (sim/group/equipment.ts), merchandise, collections and parties, and what
 * nobody has chosen yet cannot be known: the screen says so.
 */
import { daysInMonth, month as monthOf, year as yearOf } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { sectorClosed } from '@/sim/club/sector';
import { round1 } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import type { Group } from '@/sim/group/types';
import { rulesFor } from '@/sim/politics/measures';
import { choreographyCost, choreographyDef } from '@/sim/support/choreography';
import { defaultParticipants, defaultTransport, groupContribution, quote, upcomingAway } from '@/sim/trips/plan';
import { financeBreakdown } from './groupFinance';
import { receiptless } from './accounts';
import { isFrozen, monthlyIncome } from './dealings';
import type { CashKind, Lines } from './ledger';

export interface ForecastMonth {
  /** 'YYYY-MM'. */
  month: string;
  lines: Lines<CashKind>;
}

/** Transport of an away match that has not left yet, 0 = nobody goes. */
function tripCost(world: World, data: GameData, group: Group, match: Match, hostId: string): number {
  const travel = world.matchdayPlans[match.id]?.travel;
  if (travel && travel.status !== 'planned') return 0;
  const rules = rulesFor(world, data, match);
  if (!travel && rules.ban) return 0;
  const people = travel ? travel.participants : defaultParticipants(world, data, group, hostId, rules.tripShare);
  const transport = travel ? travel.transport : defaultTransport(world, data, hostId, people);
  return transport ? quote(world, data, transport, hostId, people).cost : 0;
}

/** Expenses already in the calendar, by date. `cost` is what it takes with `cash` in hand. */
function planned(world: World, data: GameData, group: Group) {
  const trips = upcomingAway(world, Infinity).map(({ match, opponentId }) => {
    const cost = tripCost(world, data, group, match, opponentId);
    return {
      date: match.date,
      kind: 'trips' as const,
      cost: (cash: number) => groupContribution(data, cash, cost),
    };
  });
  const shows = Object.values(world.matchdayPlans).flatMap((plan) => {
    const def = plan.choreographyId ? choreographyDef(data, plan.choreographyId) : undefined;
    const match = findMatch(world, plan.matchId)?.match;
    if (!def || !match || match.result || plan.prematch || sectorClosed(world, match)) return [];
    const cost = choreographyCost(world, data, match.id, def);
    return [{ date: match.date, kind: 'choreography' as const, cost: () => cost }];
  });
  return [...trips, ...shows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function cashForecast(world: World, data: GameData, group: Group): ForecastMonth[] {
  const costs = planned(world, data, group);
  let cash = group.treasury;
  let owed = group.hq?.owed ?? 0;
  const out: ForecastMonth[] = [];
  for (let i = 0; i < data.balance.economy.forecastMonths; i++) {
    const index = yearOf(world.date) * 12 + monthOf(world.date) - 1 + i;
    const number = (index % 12) + 1;
    const month = `${Math.floor(index / 12)}-${String(number).padStart(2, '0')}`;
    const lines: Lines<CashKind> = {};
    /** As moveCash(): an expense takes at most what is there. Returns what it moved. */
    const move = (kind: CashKind, amount: number): number => {
      const applied = round1(Math.max(amount, -cash));
      if (applied === 0) return 0;
      cash = round1(cash + applied);
      lines[kind] = round1((lines[kind] ?? 0) + applied);
      return applied;
    };
    for (const c of costs) if (c.date.startsWith(month)) move(c.kind, -c.cost(cash));
    // Month end: what comes from outside first (dealingsSystem.ts), then in the order of applyGroupFinance().
    if (!isFrozen(group, `${month}-${daysInMonth(Math.floor(index / 12), number)}`)) move('dealingsIn', monthlyIncome(group));
    const fixed = financeBreakdown(data, group, number);
    move('dues', fixed.dues);
    move('bar', fixed.bar);
    move('cards', fixed.cards);
    const due = fixed.rent + owed;
    owed = round1(due + move('rent', -due));
    const lost = receiptless(world, data, group, fixed.material);
    move('material', -(fixed.material - lost));
    move('noReceipt', -lost);
    out.push({ month, lines });
  }
  return out;
}
