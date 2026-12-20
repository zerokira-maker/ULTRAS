/**
 * Relations between groups of the same curva (sez. 13): alliance, coexistence,
 * tension, open conflict. Stored in Fanbase.groupRelations (pairKey -> value/type).
 *
 * Monthly (updateCurvaRelations, balance group.curva.relations):
 *   target = base - ideology * distance/4 * Ia*Ib/10^4 * 100 - rivalry * closeness
 *   closeness = max(0, 1 - |respectA - respectB| / cfg.closenessRange) * min(respectA, respectB) / 100
 *   value += (target - value) * rate
 * Symmetric in ideology (distance and intensities only). Events and the leader's
 * diplomacy (Sonnet, later phases) move values with changeCurvaRelation().
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { ideologyDistance, MAX_DISTANCE } from '@/sim/ideology/math';
import { pairKey } from '@/sim/members/relations';
import { curvaGroups } from './queries';
import type { CurvaRelation, CurvaRelationType } from './types';

export function curvaRelationType(data: GameData, value: number): CurvaRelationType {
  const t = data.balance.group.curva.relations.thresholds;
  if (value >= t.alliance) return 'alliance';
  if (value >= t.coexistence) return 'coexistence';
  if (value >= t.tension) return 'tension';
  return 'conflict';
}

export function getCurvaRelation(world: World, clubId: string, a: string, b: string): CurvaRelation | null {
  if (a === b) return null;
  return world.fanbases[clubId]?.groupRelations[pairKey(a, b)] ?? null;
}

export function setCurvaRelation(
  world: World,
  data: GameData,
  clubId: string,
  a: string,
  b: string,
  value: number,
): void {
  const fb = world.fanbases[clubId];
  if (!fb || a === b) return;
  const v = round1(clamp(value, -100, 100));
  fb.groupRelations[pairKey(a, b)] = { value: v, type: curvaRelationType(data, v) };
}

export function changeCurvaRelation(
  world: World,
  data: GameData,
  clubId: string,
  a: string,
  b: string,
  delta: number,
): void {
  const cur = getCurvaRelation(world, clubId, a, b)?.value ?? data.balance.group.curva.relations.base;
  setCurvaRelation(world, data, clubId, a, b, cur + delta);
}

/** Monthly drift of every pair of the fanbase. No RNG. */
export function updateCurvaRelations(world: World, data: GameData, clubId: string): void {
  const cfg = data.balance.group.curva.relations;
  const groups = curvaGroups(world, clubId);
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i]!;
      const b = groups[j]!;
      const ideology =
        ((cfg.ideology * ideologyDistance(a.ideologyPosition, b.ideologyPosition)) / MAX_DISTANCE) *
        ((a.ideology.intensity * b.ideology.intensity) / 10_000) *
        100;
      const closeness =
        Math.max(0, 1 - Math.abs(a.respect - b.respect) / 30) * (Math.min(a.respect, b.respect) / 100);
      const target = cfg.base - ideology - cfg.rivalry * closeness;
      const cur = getCurvaRelation(world, clubId, a.id, b.id)?.value ?? cfg.base;
      setCurvaRelation(world, data, clubId, a.id, b.id, cur + (target - cur) * cfg.rate);
    }
  }
}
