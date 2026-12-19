/**
 * Coach sacking (sez. 15): probabilistic, driven by the gap between the actual
 * position and the expected one (strength rank in the table) and by the
 * president's patience.
 *
 *   gap = position - expectedRank        (> 0 = underperforming)
 *   p   = min(max, base + perPositionGap * max(0, gap - gapThreshold))
 *         * (top - patience) / (top - patienceNeutral)     top = attributeScale.max + 1
 *
 * M7 hook: fan pressure (protests) will add a term to p.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp } from './math';
import { generateCoach } from './people';
import type { StandingRow } from './standings';
import type { Coach, LeagueTable } from './types';

export interface SackRule {
  base: number;
  perPositionGap: number;
  gapThreshold: number;
  max: number;
}

export interface CoachChange {
  clubId: string;
  oldCoach: Coach;
  newCoach: Coach;
}

/** Expected rank (1 = strongest) of every club of a table by strength. */
export function expectedRanks(world: World, clubIds: readonly string[]): Map<string, number> {
  const sorted = clubIds
    .slice()
    .sort((a, b) => (world.clubs[b]?.strength ?? 0) - (world.clubs[a]?.strength ?? 0) || (a < b ? -1 : 1));
  return new Map(sorted.map((id, i) => [id, i + 1]));
}

export function sackProbability(
  rule: SackRule,
  gap: number,
  patience: number,
  patienceNeutral: number,
  attributeMax: number,
): number {
  const raw = Math.min(rule.max, rule.base + rule.perPositionGap * Math.max(0, gap - rule.gapThreshold));
  // Patience at the top of the scale still leaves a small chance (top = max + 1).
  const top = attributeMax + 1;
  return clamp(raw * ((top - patience) / (top - patienceNeutral)), 0, 1);
}

/** Evaluates every club of a table against `standings`; replaces sacked coaches. */
export function evaluateCoaches(
  world: World,
  data: GameData,
  rng: Rng,
  table: LeagueTable,
  standings: readonly StandingRow[],
  rule: SackRule,
): CoachChange[] {
  const expected = expectedRanks(world, table.clubIds);
  const neutral = data.balance.football.coachSacking.patienceNeutral;
  const attrMax = data.balance.football.attributeScale.max;
  const changes: CoachChange[] = [];
  for (const row of standings) {
    const club = world.clubs[row.clubId];
    if (!club) continue;
    const gap = row.pos - (expected.get(row.clubId) ?? row.pos);
    const p = sackProbability(rule, gap, club.president.character.patience, neutral, attrMax);
    if (!rng.chance(p)) continue;
    const oldCoach = club.coach;
    club.coach = generateCoach(world, data, rng, club.strength, world.date);
    changes.push({ clubId: club.id, oldCoach, newCoach: club.coach });
  }
  return changes;
}
