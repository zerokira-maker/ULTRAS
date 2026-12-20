/**
 * Implicit growth (sez. 10 "dinamica"): doing things gives xp to the attributes
 * involved (singing -> voice, organizing -> organization). When the xp reaches
 * balance career.growth.xpPerPoint (base + perPoint * current value), the
 * attribute gains +1. Age scales the xp (career.growth.ageFactors).
 * M3: applyAging (season end) applies balance members.aging rules (physical
 * decline, late mental growth); NPCs practice their role monthly (members system).
 */
import type { Rng } from '@/core/rng';
import type { GameData } from '@/data/loader';
import type { AnyAttributeKey } from '@/data/schemas/people';
import type { Member } from './types';

export const ATTRIBUTE_MIN = 1;
export const ATTRIBUTE_MAX = 20;

export function ageFactor(data: GameData, age: number): number {
  const factors = data.balance.career.growth.ageFactors;
  return (factors.find((f) => age <= f.maxAge) ?? factors[factors.length - 1])?.factor ?? 1;
}

export function readAttribute(m: Member, key: AnyAttributeKey): number {
  return key in m.attributes
    ? m.attributes[key as keyof Member['attributes']]
    : m.hidden[key as keyof Member['hidden']];
}

export function writeAttribute(m: Member, key: AnyAttributeKey, value: number): void {
  const v = Math.max(ATTRIBUTE_MIN, Math.min(ATTRIBUTE_MAX, Math.round(value)));
  if (key in m.attributes) m.attributes[key as keyof Member['attributes']] = v;
  else m.hidden[key as keyof Member['hidden']] = v;
}

/** Adds xp to an attribute; returns the points gained (0 or more). Deterministic, no RNG. */
export function practice(data: GameData, m: Member, key: AnyAttributeKey, xp: number): number {
  if (xp <= 0) return 0;
  const { base, perPoint } = data.balance.career.growth.xpPerPoint;
  let pool = (m.progress[key] ?? 0) + xp * ageFactor(data, m.age);
  let gained = 0;
  let value = readAttribute(m, key);
  while (value < ATTRIBUTE_MAX) {
    const need = base + perPoint * value;
    if (pool < need) break;
    pool -= need;
    value += 1;
    gained += 1;
  }
  if (value >= ATTRIBUTE_MAX) pool = 0;
  writeAttribute(m, key, value);
  m.progress[key] = Math.round(pool * 100) / 100;
  return gained;
}

export function average(m: Member, keys: readonly AnyAttributeKey[]): number {
  if (keys.length === 0) return 0;
  return keys.reduce((s, k) => s + readAttribute(m, k), 0) / keys.length;
}

/**
 * Season-end aging (balance members.aging.rules): for each rule with
 * fromAge <= age <= toAge and each key, with chance + chancePerYear * (age - fromAge)
 * the attribute changes by delta. Draws one float per (rule, key) in range, in order.
 */
export function applyAging(data: GameData, rng: Rng, m: Member): void {
  for (const rule of data.balance.members.aging.rules) {
    if (m.age < rule.fromAge || m.age > rule.toAge) continue;
    const p = rule.chance + rule.chancePerYear * (m.age - rule.fromAge);
    for (const key of rule.keys) {
      if (rng.chance(p)) writeAttribute(m, key, readAttribute(m, key) + rule.delta);
    }
  }
}
