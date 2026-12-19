/**
 * Attribute checks shared by events and tasks:
 *   p = 1 / (1 + exp(-slope * (average + modifier - difficulty))), clamped to [minChance, maxChance]
 * (balance events.check). Every attribute involved gets check.practiceXp (implicit growth).
 */
import type { SimContext } from '@/core/system';
import type { GameData } from '@/data/loader';
import type { AttributeCheck } from '@/data/schemas/events';
import { ATTRIBUTE_KEYS, type AttributeKey } from '@/data/schemas/people';
import { clamp } from '@/sim/football/math';
import { average, practice } from '@/sim/members/growth';
import type { Member } from '@/sim/members/types';

export function checkChance(data: GameData, m: Member, check: AttributeCheck): number {
  const cfg = data.balance.events.check;
  const score = average(m, check.attributes) + (check.modifier ?? 0);
  const p = 1 / (1 + Math.exp(-cfg.slope * (score - check.difficulty)));
  return clamp(p, cfg.minChance, cfg.maxChance);
}

/** Rolls a check (one RNG draw) and practices the visible attributes involved. */
export function rollCheck(
  ctx: SimContext,
  m: Member,
  check: AttributeCheck,
): { success: boolean; chance: number } {
  const chance = checkChance(ctx.data, m, check);
  const success = ctx.rng.chance(chance);
  const xp = ctx.data.balance.events.check.practiceXp;
  for (const key of check.attributes) {
    if ((ATTRIBUTE_KEYS as readonly string[]).includes(key)) practice(ctx.data, m, key as AttributeKey, xp);
  }
  return { success, chance };
}

/** Qualitative success chance for the UI (FM style, no numbers). */
export function chanceHint(data: GameData, chance: number): 'low' | 'medium' | 'high' {
  const t = data.balance.events.check.hintThresholds;
  return chance >= t.high ? 'high' : chance >= t.medium ? 'medium' : 'low';
}
