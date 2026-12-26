/**
 * Group cash ledger (sez. 21). moveCash() is the only way a system changes
 * Group.treasury: it keeps the cash from going below zero and records what was
 * actually moved, per month and per kind, so the UI and the monthly report can
 * show where the money went. RNG-free.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Group } from '@/sim/group/types';
import { round1 } from '@/sim/football/math';

export const CASH_KINDS = [
  'dues',
  'cards',
  'bar',
  'rent',
  'material',
  'trips',
  'legal',
  'choreography',
  'events',
  'merger',
] as const;
export type CashKind = (typeof CASH_KINDS)[number];

export interface LedgerMonth {
  /** 'YYYY-MM'. */
  month: string;
  /** Net euro moved in the month, per kind (positive = in). */
  lines: Partial<Record<CashKind, number>>;
}

/**
 * Adds `delta` to the group's treasury. An expense takes at most what is there
 * (nothing is owed, nothing is forgiven later). Returns the amount actually moved.
 */
export function moveCash(world: World, data: GameData, group: Group, kind: CashKind, delta: number): number {
  const applied = round1(delta < 0 ? Math.max(delta, -Math.max(0, group.treasury)) : delta);
  if (applied === 0) return 0;
  group.treasury = round1(group.treasury + applied);
  const month = world.date.slice(0, 7);
  const ledger = (group.ledger ??= []);
  let entry = ledger.at(-1);
  if (!entry || entry.month !== month) {
    entry = { month, lines: {} };
    ledger.push(entry);
    const max = data.balance.economy.ledgerMonths;
    if (ledger.length > max) ledger.splice(0, ledger.length - max);
  }
  entry.lines[kind] = round1((entry.lines[kind] ?? 0) + applied);
  return applied;
}
