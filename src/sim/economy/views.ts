/**
 * View model of the economy screen (sez. 21, 26): the books of the group whose cash is in the top bar, and its
 * merchandise (merchViews.ts), the accounts and who keeps them (accountsViews.ts).
 * Tables are in whole euros that always add up: along a row, down a column, and from one balance to
 * the next, so that the last one is the cash of today.
 */
import { month as monthOf, type GameDate } from '@/core/date';
import { seasonOf, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { round1 } from '@/sim/football/math';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fundedGroup } from '@/sim/law/who';
import { cashForecast } from './forecast';
import { financeBreakdown } from './groupFinance';
import { getAccountsView, type AccountsView } from './accountsViews';
import { getDealingsView, type DealingsView } from './dealingsCommands';
import { getMerchView, type MerchView } from './merchViews';
import { CASH_KINDS, LEGAL_KINDS, sumOf, type CashKind, type LegalKind, type Lines } from './ledger';

export interface BookRow<K extends string> {
  kind: K;
  /** One for each period; positive = in. */
  cells: number[];
  total: number;
}

export interface BookView<K extends string = string> {
  /** 'YYYY-MM' or the year in which a season starts, oldest first. */
  periods: string[];
  /** Kinds with something in them. */
  rows: BookRow<K>[];
  income: number[];
  expenses: number[];
  net: number[];
  /** What there is at the end of each period (today for the one in progress). */
  closing: number[];
  /** What there was before the first one. */
  opening: number;
}

export interface GroupBooks {
  groupName: string;
  cash: number;
  legalFund: number;
  /** Season in progress. */
  season: number;
  months: BookView<CashKind>;
  /** The season in progress is the last one. */
  seasons: BookView<CashKind>;
  /** The group was born in the season in progress: its months start there. */
  newborn: boolean;
  /** From today on: the first month has only what is still to come. */
  forecast: BookView<CashKind>;
  /** Cash at the end of the last forecast month of this season. */
  expected: { month: string; cash: number };
  /** Some forecast months are in the next season, whose away trips are not in the calendar yet. */
  pastCalendar: boolean;
  /** Legal fund, months of the season in progress. */
  legal: BookView<LegalKind>;
  /** Part of the dues that goes to the legal fund at the end of the month. */
  legalShare: number;
  /** Is it up to the protagonist to move money there (justice screen)? */
  canFund: boolean;
}

export interface EconomyView {
  /** Null: he has no group whose books he can look at. */
  books: GroupBooks | null;
  /** Merchandise, collections and parties of the same group. */
  merch: MerchView | null;
  accounts: AccountsView | null;
  /** Money from outside the curva, for who sees it and while there is any. */
  dealings: DealingsView | null;
}

interface Period<K extends string> {
  id: string;
  lines: Lines<K>;
}

const add = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

/**
 * Whole numbers that add up to `total` (whole, less than 1 away from the sum of the values): the ones
 * rounded the most the other way give way. Each ends up less than 1 away from its value.
 */
export function wholeShares(values: readonly number[], total: number): number[] {
  const out = values.map((v) => Math.round(v));
  const gap = total - add(out);
  const step = Math.sign(gap);
  values
    .map((v, i) => ({ i, lost: (v - out[i]!) * step }))
    .sort((a, b) => b.lost - a.lost || a.i - b.i)
    .slice(0, Math.abs(gap))
    .forEach(({ i }) => (out[i]! += step));
  // -0 is not something to show.
  return out.map((v) => v || 0);
}

/** Books of consecutive periods; `opening` is what there was before the first one. */
export function buildBook<K extends string>(kinds: readonly K[], periods: readonly Period<K>[], opening: number): BookView<K> {
  let balance = opening;
  let shown = Math.round(opening);
  const closing: number[] = [];
  const columns = periods.map(({ lines }) => {
    balance = round1(balance + sumOf(lines));
    const next = Math.round(balance);
    const cells = wholeShares(kinds.map((k) => lines[k] ?? 0), next - shown);
    closing.push((shown = next));
    return cells;
  });
  const rows = kinds
    .map((kind, i) => {
      const cells = columns.map((c) => c[i]!);
      return { kind, cells, total: add(cells) };
    })
    .filter((r) => r.cells.some((c) => c !== 0));
  return {
    periods: periods.map((p) => p.id),
    rows,
    income: columns.map((c) => add(c.filter((v) => v > 0))),
    expenses: columns.map((c) => add(c.filter((v) => v < 0))),
    net: columns.map(add),
    closing,
    opening: Math.round(opening),
  };
}

/** Every month of the season up to this one, also when nothing has moved; of what started meanwhile, since then. */
function monthsSoFar(world: World, data: GameData, since: GameDate | null): string[] {
  const { month: start } = data.balance.time.seasonStart;
  const now = world.date.slice(0, 7);
  const born = since?.slice(0, 7) ?? '';
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    const index = start - 1 + i;
    const id = `${world.season + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
    if (id >= born && id <= now) out.push(id);
  }
  return out;
}

/** The books that end with what there is today. */
function bookUpToNow<K extends string>(kinds: readonly K[], periods: readonly Period<K>[], now: number): BookView<K> {
  return buildBook(kinds, periods, round1(now - add(periods.map((p) => sumOf(p.lines)))));
}

/** Months of this season and every season kept, up to what there is now: the cash of a group, the protagonist's money (purseViews.ts). */
export function periodBooks<K extends string>(
  world: World,
  data: GameData,
  kinds: readonly K[],
  register: { months: readonly { month: string; lines: Lines<K> }[]; seasons: readonly { season: number; lines: Lines<K> }[] },
  now: number,
  since: GameDate | null,
): { months: BookView<K>; seasons: BookView<K> } {
  const linesOf = (id: string): Lines<K> => register.months.find((e) => e.month === id)?.lines ?? {};
  const months = bookUpToNow(kinds, monthsSoFar(world, data, since).map((id) => ({ id, lines: linesOf(id) })), now);
  const past = register.seasons.filter((s) => s.season < world.season).map((s) => ({ id: String(s.season), lines: s.lines }));
  // The season in progress is the total of its months, to the euro.
  const current = Object.fromEntries(months.rows.map((r) => [r.kind, r.total])) as Lines<K>;
  return { months, seasons: bookUpToNow(kinds, [...past, { id: String(world.season), lines: current }], Math.round(now)) };
}

function booksOf(world: World, data: GameData, group: Group): GroupBooks {
  const register = { months: group.ledger, seasons: group.ledgerSeasons };
  const funded = fundedGroup(world, data);
  const { seasonStart } = data.balance.time;
  const forecast = buildBook(
    CASH_KINDS,
    cashForecast(world, data, group).map((m) => ({ id: m.month, lines: m.lines })),
    group.treasury,
  );
  const inSeason = forecast.periods.filter((m) => seasonOf(`${m}-01`, seasonStart) === world.season).length;
  return {
    groupName: group.name,
    cash: Math.round(group.treasury),
    legalFund: Math.round(group.legalFund),
    season: world.season,
    ...periodBooks(world, data, CASH_KINDS, register, group.treasury, group.foundedOn),
    newborn: group.foundedOn !== null && seasonOf(group.foundedOn, seasonStart) === world.season,
    forecast,
    expected: { month: forecast.periods[inSeason - 1]!, cash: forecast.closing[inSeason - 1]! },
    pastCalendar: inSeason < forecast.periods.length,
    legal: bookUpToNow(
      LEGAL_KINDS,
      monthsSoFar(world, data, group.foundedOn).map((id) => ({ id, lines: group.ledger.find((e) => e.month === id)?.legal ?? {} })),
      group.legalFund,
    ),
    legalShare: financeBreakdown(data, group, monthOf(world.date)).legalFund,
    canFund: typeof funded !== 'string' && funded.id === group.id,
  };
}

export function getEconomy(world: World, data: GameData): EconomyView {
  const group = world.groups[protagonistGroupId(world) ?? ''];
  return { books: group ? booksOf(world, data, group) : null, merch: group ? getMerchView(world, data, group) : null, accounts: group ? getAccountsView(world, data, group) : null, dealings: group ? getDealingsView(world, data, group) : null };
}
