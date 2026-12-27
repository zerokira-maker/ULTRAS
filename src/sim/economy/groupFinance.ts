/**
 * Basic group cash (sez. 21, M3): monthly income and expenses of every active
 * detailed group, balance economy.group. Deterministic and RNG-free.
 *
 *   breakdown(world, data, group, month)   pure: the lines of one month (UI projection and the real run)
 *   applyGroupFinance(world, data)         month end: applies the breakdown to treasury/legalFund
 *
 * The treasury never goes negative: expenses are capped by what is available (ledger.ts). The rent it could
 * not pay stays in group.hq.owed and is asked for again (balance/hq.json; sim/group/hqSystem.ts acts on it).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { round1 } from '@/sim/football/math';
import { activeGroups } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { receiptless } from './accounts';
import { moveCash, moveLegalFund } from './ledger';

export interface FinanceBreakdown {
  dues: number;
  bar: number;
  cards: number;
  rent: number;
  material: number;
  /** Part of the dues that goes to the legal fund. */
  legalFund: number;
  /** Income - expenses of the treasury (legal fund share excluded). */
  net: number;
}

export function groupSize(group: Group): number {
  return group.memberIds.length + group.baseMembers;
}

export function financeBreakdown(data: GameData, group: Group, month: number): FinanceBreakdown {
  const cfg = data.balance.economy.group;
  const size = groupSize(group);
  const hq = group.hq?.level ?? 'none';
  const allDues = cfg.duesPerMember * cfg.collection * size;
  const legalFund = allDues * cfg.legalFundShare;
  const dues = allDues - legalFund;
  const bar = cfg.bar[hq] * size;
  const cards = cfg.cardFee * size * (cfg.cardShares[String(month)] ?? 0);
  const rent = cfg.rent[hq];
  const material = cfg.materialPerMember * size;
  const r = (x: number): number => Math.round(x);
  const out = {
    dues: r(dues),
    bar: r(bar),
    cards: r(cards),
    rent: r(rent),
    material: r(material),
    legalFund: r(legalFund),
    net: 0,
  };
  out.net = out.dues + out.bar + out.cards - out.rent - out.material;
  return out;
}

/** This month's rent and what was owed; what it cannot pay is owed again. */
function payRent(world: World, data: GameData, group: Group, rent: number): void {
  const due = round1(rent + (group.hq?.owed ?? 0));
  const paid = -moveCash(world, data, group, 'rent', -due);
  if (group.hq) group.hq.owed = round1(due - paid);
}

/** Applies one month of finance to every active detailed group; returns the breakdown per group id. */
export function applyGroupFinance(world: World, data: GameData, month: number): Record<string, FinanceBreakdown> {
  const out: Record<string, FinanceBreakdown> = {};
  for (const group of activeGroups(world)) {
    const b = financeBreakdown(data, group, month);
    moveCash(world, data, group, 'dues', b.dues);
    moveCash(world, data, group, 'bar', b.bar);
    moveCash(world, data, group, 'cards', b.cards);
    payRent(world, data, group, b.rent);
    const lost = receiptless(world, data, group, b.material);
    moveCash(world, data, group, 'material', -(b.material - lost));
    moveCash(world, data, group, 'noReceipt', -lost);
    moveLegalFund(world, data, group, 'dues', b.legalFund);
    out[group.id] = b;
  }
  return out;
}
