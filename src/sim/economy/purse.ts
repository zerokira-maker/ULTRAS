/**
 * The protagonist's own money (sez. 9.3). movePurse() is the only way a system changes Protagonist.personalMoney: it
 * writes down what was actually moved, per kind, in the month and in the season (Protagonist.purse), as moveCash() does
 * for the cash of a group (ledger.ts). RNG-free.
 */
import type { GameDate } from '@/core/date';
import type { ID, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { round1 } from '@/sim/football/math';
import { getProtagonist } from '@/sim/members/people';
import { addTo, bookIn, movable, type Lines } from './ledger';

/** Labels: purseUi.kind.<kind>. Each kind only comes in or only goes out, but for what is given back (a trip banned after he had paid). */
export const PURSE_KINDS = [
  'salary',
  'oddJobs',
  'eventsIn',
  /** Taken from the cash box of the group (accountsMoves.ts). */
  'cashbox',
  'living',
  'seasonTicket',
  'tickets',
  'trips',
  'hub',
  'fees',
  'tasks',
  'given',
  /** Put back in that cash box. */
  'cashback',
  'legal',
  'eventsOut',
] as const;
export type PurseKind = (typeof PURSE_KINDS)[number];

/** They have to be paid also with nothing left: he goes below zero. */
const OWED: readonly PurseKind[] = ['living', 'fees'];

export interface PurseEntry {
  lines: Lines<PurseKind>;
}

export interface Purse {
  /** 'YYYY-MM', oldest first. */
  months: (PurseEntry & { month: string })[];
  /** By the year in which the season starts. */
  seasons: (PurseEntry & { season: number })[];
  /** Days of the last odd jobs, oldest first (oddJobs.ts). */
  jobs: GameDate[];
  /** Matches to come he has paid for in full, whatever they cost on the day (career/attendance.ts). */
  settled: ID[];
}

export const newPurse = (): Purse => ({ months: [], seasons: [], jobs: [], settled: [] });

/** Adds `delta` to his money: an expense takes at most what is there. Returns the amount actually moved. */
export function movePurse(world: World, data: GameData, kind: PurseKind, delta: number): number {
  const p = getProtagonist(world);
  const applied = OWED.includes(kind) ? round1(delta) : movable(p.personalMoney, delta);
  if (applied === 0) return 0;
  p.personalMoney = round1(p.personalMoney + applied);
  bookIn<PurseEntry>(world, data, p.purse, () => ({ lines: {} }), (entry) => addTo(entry.lines, kind, applied));
  return applied;
}

/** Euro of that kind moved in the calendar month in progress. */
export function movedThisMonth(world: World, kind: PurseKind): number {
  const month = world.date.slice(0, 7);
  return getProtagonist(world).purse.months.find((e) => e.month === month)?.lines[kind] ?? 0;
}
