/**
 * Social graph (sez. 11). Relations are symmetric, -100..100, stored on both
 * members (Member.relations). Always go through these helpers: M3 may change
 * the storage (labels, sparse pair map) without touching callers.
 */
import type { World } from '@/core/world';
import { clamp } from '@/sim/football/math';

export const RELATION_MIN = -100;
export const RELATION_MAX = 100;

export function getRelation(world: World, a: string, b: string): number {
  return world.members[a]?.relations[b] ?? 0;
}

/** Sets the relation on both sides (rounded to 1 decimal, clamped). */
export function setRelation(world: World, a: string, b: string, value: number): void {
  if (a === b) return;
  const ma = world.members[a];
  const mb = world.members[b];
  if (!ma || !mb) return;
  const v = Math.round(clamp(value, RELATION_MIN, RELATION_MAX) * 10) / 10;
  ma.relations[b] = v;
  mb.relations[a] = v;
}

export function changeRelation(world: World, a: string, b: string, delta: number): number {
  setRelation(world, a, b, getRelation(world, a, b) + delta);
  return getRelation(world, a, b);
}
