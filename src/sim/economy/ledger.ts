/**
 * The books of a group (sez. 21). moveCash() and moveLegalFund() are the only ways a system
 * changes Group.treasury and Group.legalFund: they keep them from going below zero and write down
 * what was actually moved, per kind, in its month (Group.ledger) and in its season
 * (Group.ledgerSeasons). So the months of a season always add up to it. RNG-free.
 */
import { seasonOf, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Group } from '@/sim/group/types';
import { round1 } from '@/sim/football/math';

/** Labels: groupUi.finance.<kind>. For our group each kind only comes in or only goes out, in this order. */
export const CASH_KINDS = [
  'dues',
  'cards',
  'bar',
  'merchIn',
  'fundraising',
  'given',
  'eventsIn',
  'repaid',
  'merger',
  'dealingsIn',
  'rent',
  'material',
  'noReceipt',
  'equipment',
  'merchOut',
  'party',
  'trips',
  'choreography',
  'legal',
  'legalFund',
  'banned',
  'solidarity',
  'dealingsOut',
  'eventsOut',
] as const;
export type CashKind = (typeof CASH_KINDS)[number];

/** Labels: economyUi.fund.<kind>. */
export const LEGAL_KINDS = ['dues', 'transfer', 'given', 'merger', 'events', 'lawyers', 'costs', 'search'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** Net euro moved, per kind (positive = in). */
export type Lines<K extends string> = Partial<Record<K, number>>;

export interface LedgerEntry {
  /** Cassa del gruppo. */
  lines: Lines<CashKind>;
  /** Cassa legale. */
  legal: Lines<LegalKind>;
}

export interface LedgerMonth extends LedgerEntry {
  /** 'YYYY-MM'. */
  month: string;
}

export interface LedgerSeason extends LedgerEntry {
  /** Year in which it starts. */
  season: number;
}

/** The last entry when it is the right one, else a new one; the oldest beyond `max` go. */
function entryFor<T>(entries: T[], isIt: (entry: T) => boolean, make: () => T, max: number): T {
  const last = entries.at(-1);
  if (last && isIt(last)) return last;
  const entry = make();
  entries.push(entry);
  if (entries.length > max) entries.splice(0, entries.length - max);
  return entry;
}

/** Writes down in the month and in the season of today, of a group or of the protagonist (purse.ts). */
export function bookIn<E extends object>(
  world: World,
  data: GameData,
  { months, seasons }: { months: (E & { month: string })[]; seasons: (E & { season: number })[] },
  empty: () => E,
  add: (entry: E) => void,
): void {
  const { ledgerMonths, ledgerSeasons } = data.balance.economy;
  const month = world.date.slice(0, 7);
  const season = seasonOf(world.date, data.balance.time.seasonStart);
  add(entryFor(months, (e) => e.month === month, () => ({ month, ...empty() }), ledgerMonths));
  add(entryFor(seasons, (e) => e.season === season, () => ({ season, ...empty() }), ledgerSeasons));
}

const write = (world: World, data: GameData, group: Group, add: (entry: LedgerEntry) => void): void =>
  bookIn<LedgerEntry>(world, data, { months: group.ledger, seasons: group.ledgerSeasons }, () => ({ lines: {}, legal: {} }), add);

export const addTo = <K extends string>(lines: Lines<K>, kind: K, amount: number): void => {
  lines[kind] = round1((lines[kind] ?? 0) + amount);
};

/** What really moves: an expense takes at most what is there (who asks for the rest keeps the account: Group.hq.owed). */
export const movable = (there: number, delta: number): number =>
  round1(delta < 0 ? Math.max(delta, -Math.max(0, there)) : delta);

/** Adds `delta` to the group's treasury. Returns the amount actually moved. */
export function moveCash(world: World, data: GameData, group: Group, kind: CashKind, delta: number): number {
  const applied = movable(group.treasury, delta);
  if (applied === 0) return 0;
  group.treasury = round1(group.treasury + applied);
  write(world, data, group, (entry) => addTo(entry.lines, kind, applied));
  return applied;
}

/** The same for the group's legal fund. */
export function moveLegalFund(world: World, data: GameData, group: Group, kind: LegalKind, delta: number): number {
  const applied = movable(group.legalFund, delta);
  if (applied === 0) return 0;
  group.legalFund = round1(group.legalFund + applied);
  write(world, data, group, (entry) => addTo(entry.legal, kind, applied));
  return applied;
}

export function sumOf(lines: Lines<string>): number {
  let total = 0;
  for (const amount of Object.values(lines)) total += amount ?? 0;
  return round1(total);
}
