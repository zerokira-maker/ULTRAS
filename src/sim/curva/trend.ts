/** Respect and size of the groups of the followed curva at the month ends (balance curva.keep). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { round1 } from '@/sim/football/math';
import { followedGroups, sizeOf } from './queries';
import { curvaState } from './state';

export function recordPoints(world: World, data: GameData): void {
  const { points } = curvaState(world);
  const groups = followedGroups(world);
  for (const id of Object.keys(points)) if (!groups.some((g) => g.id === id)) delete points[id];
  for (const g of groups) {
    const list = (points[g.id] ??= []);
    list.push({ date: world.date, respect: g.stats.respect, size: sizeOf(g) });
    if (list.length > data.balance.curva.keep.points) list.splice(0, list.length - data.balance.curva.keep.points);
  }
}

/** Last month end against the one `trendMonths` before, or the oldest one. */
export function trendOf(world: World, data: GameData, groupId: string): { respect: number; size: number; months: number } {
  const list = world.curva?.points[groupId] ?? [];
  const last = list.at(-1);
  const months = Math.max(0, Math.min(list.length - 1, data.balance.curva.keep.trendMonths));
  const from = list[list.length - 1 - months];
  if (!last || !from) return { respect: 0, size: 0, months: 0 };
  return { respect: round1(last.respect - from.respect), size: last.size - from.size, months };
}
