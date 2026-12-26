/**
 * What a group spends by choice when the protagonist does not lead it (balance economy.spending,
 * formulas in data/schemas/balance.ts): one rule for the other groups of the curva
 * (sim/curva/spending.ts) and for the leader of ours (sim/support/leaderPlan.ts). Pure reads, pure lots.
 */
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChoreographyDef } from '@/data/schemas/matchday';
import { lot } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { groupSize } from './groupFinance';

/** Cash left once the rent owed and that of the next months are set aside: who pays for a place does not lose it for a trip. */
export function cashOverRent(data: GameData, group: Group): number {
  const { spending, group: cfg } = data.balance.economy;
  if (!group.hq) return group.treasury;
  return group.treasury - group.hq.owed - spending.reserve.rentMonths * cfg.rent[group.hq.level];
}

/** Cash it can spend without touching the reserve; negative when it is already below. */
export function spendingBudget(data: GameData, group: Group): number {
  const { base, perPerson } = data.balance.economy.spending.reserve;
  return cashOverRent(data, group) - (base + perPerson * groupSize(group));
}

/** Does it want to prepare something for this match? The answer never changes. */
export function wantsChoreography(world: World, data: GameData, matchId: string, group: Group): boolean {
  const { chance } = data.balance.economy.spending.choreography;
  return lot(world.seed, matchId, lotKey('economy', 'choreography'), group.id) < chance;
}

export interface ChoreographyPick {
  def: ChoreographyDef;
  cost: number;
}

/** The choreography it can afford and picks for a match, null = none. `cost` and `fits`: what it pays, what is ready in time. */
export function pickChoreography(
  world: World,
  data: GameData,
  matchId: string,
  group: Group,
  cost: (def: ChoreographyDef) => number = (def) => def.cost,
  fits: (def: ChoreographyDef) => boolean = () => true,
): ChoreographyPick | null {
  const cfg = data.balance.economy.spending.choreography;
  const budget = spendingBudget(data, group);
  const size = groupSize(group);
  const open = data.content.choreographies.choreographies
    .filter((c) => !c.illegal && !cfg.exclude.includes(c.id) && c.people <= size && fits(c))
    .map((def) => ({ def, cost: cost(def) }))
    .filter((c) => c.cost <= budget);
  // Who has money does not turn up with the cheapest thing in the list.
  const top = Math.max(0, ...open.map((c) => c.cost));
  const candidates = open.filter((c) => c.cost >= cfg.minShare * top);
  const u = lot(world.seed, matchId, lotKey('economy', 'choreographyPick'), group.id);
  return candidates[Math.floor(u * candidates.length)] ?? null;
}
