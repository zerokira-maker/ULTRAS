/**
 * Relations between groups of the same curva (sez. 13): alliance, coexistence,
 * tension, open conflict. Stored in Fanbase.groupRelations (pairKey -> value/type).
 *
 * Monthly (updateCurvaRelations, balance group.curva.relations):
 *   target = base - ideology * distance/4 * Ia*Ib/10^4 * 100 - rivalry * closeness - grudge + bond
 *   closeness = max(0, 1 - |respectA - respectB| / cfg.closenessRange) * min(respectA, respectB) / 100
 *   value += (target - value) * rate
 * plus a little for their honour: the mean of the two (balance honour.weights.curvaRelation).
 * Symmetric in ideology (distance and intensities only). Events and the leader's
 * diplomacy (Sonnet, later phases) move values with changeCurvaRelation().
 * The grudge of a split (setSplitRivalry) fades every month (afterSplit.grudgeDecay), and so does
 * the bond of what two groups did together (changeLasting, balance curva.bond). Pairs of groups that
 * no longer exist are dropped.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { groupWithHonour, honourPull } from '@/sim/group/honour';
import { ideologyDistance, MAX_DISTANCE } from '@/sim/ideology/math';
import { pairIds, pairKey } from '@/sim/members/relations';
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
  const key = pairKey(a, b);
  const { grudge, bond } = fb.groupRelations[key] ?? {};
  fb.groupRelations[key] = {
    value: v,
    type: curvaRelationType(data, v),
    ...(grudge ? { grudge } : {}),
    ...(bond ? { bond } : {}),
  };
}

function setLasting(rel: CurvaRelation, key: 'grudge' | 'bond', value: number): void {
  if (value > 0) rel[key] = round1(value);
  else delete rel[key];
}

/** What two groups do together (balance curva.bond) or hold against each other. */
export function changeLasting(
  world: World,
  data: GameData,
  a: string,
  b: string,
  delta: { bond?: number; grudge?: number },
): void {
  const rel = getCurvaRelation(world, world.followedClubId, a, b);
  if (!rel) return;
  if (delta.bond) setLasting(rel, 'bond', Math.min(data.balance.curva.bond.max, (rel.bond ?? 0) + delta.bond));
  if (delta.grudge) setLasting(rel, 'grudge', (rel.grudge ?? 0) + delta.grudge);
}

/** First relation between a group and the one born from its split: usually a lasting rivalry. */
export function setSplitRivalry(
  world: World,
  data: GameData,
  rng: Rng,
  clubId: string,
  a: string,
  b: string,
): void {
  const cfg = data.balance.group.curva.relations.afterSplit;
  const bitter = rng.chance(cfg.rivalryChance);
  setCurvaRelation(world, data, clubId, a, b, bitter ? cfg.value : cfg.calmValue);
  const rel = getCurvaRelation(world, clubId, a, b);
  if (rel && bitter && cfg.grudge > 0) rel.grudge = cfg.grudge;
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
  const active = new Set(groups.map((g) => g.id));
  const relations = world.fanbases[clubId]?.groupRelations ?? {};
  for (const key of Object.keys(relations)) if (!pairIds(key).every((id) => active.has(id))) delete relations[key];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i]!;
      const b = groups[j]!;
      const ideology =
        ((cfg.ideology * ideologyDistance(a.ideologyPosition, b.ideologyPosition)) / MAX_DISTANCE) *
        ((a.ideology.intensity * b.ideology.intensity) / 10_000) *
        100;
      const closeness =
        Math.max(0, 1 - Math.abs(a.respect - b.respect) / cfg.closenessRange) * (Math.min(a.respect, b.respect) / 100);
      const before = getCurvaRelation(world, clubId, a.id, b.id);
      const grudge = before?.grudge ?? 0;
      const bond = before?.bond ?? 0;
      const pull = honourPull(data, groupWithHonour(world, clubId, a.id)) + honourPull(data, groupWithHonour(world, clubId, b.id));
      const honour = (data.balance.honour.weights.curvaRelation * pull) / 2;
      const target = cfg.base - ideology - cfg.rivalry * closeness - grudge + bond + honour;
      const cur = before?.value ?? cfg.base;
      setCurvaRelation(world, data, clubId, a.id, b.id, cur + (target - cur) * cfg.rate);
      const after = getCurvaRelation(world, clubId, a.id, b.id);
      if (after && grudge > 0) setLasting(after, 'grudge', round1(grudge - cfg.afterSplit.grudgeDecay));
      if (after && bond > 0) setLasting(after, 'bond', round1(bond - data.balance.curva.bond.decay));
    }
  }
}
