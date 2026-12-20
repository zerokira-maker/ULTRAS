/**
 * Live barometer of one curva during a match (sez. 16.2, 16.4). Plain JSON,
 * part of LiveMatchState. Updated every simulated minute by liveEngine.ts;
 * its level feeds homeAdvantage() (capped: the crowd never decides alone).
 *
 *   target = base IT + moment(score, minute) - fatigueWeight * (100 - energy)
 *   level += (target - level) * relaxPerMinute         (+ instant jumps on goals)
 *   energy -= decayPerMinute * (0.5 + level / 200) - regenPerMinute
 *
 * M4b (curva panel): actions call nudgeCurva() (level boost for energy). Weather,
 * cold, bad results reduce `energy` at kickoff (initCurva start parameter).
 */
import type { SupportBalance } from '@/data/schemas/supportBalance';
import { clamp, round1 } from '@/sim/football/math';

type LiveCfg = SupportBalance['live'];

export interface CurvaLive {
  /** Pre-match IT. */
  base: number;
  /** Current barometer, 0-100. */
  level: number;
  /** Energy of the curva, 0-100 (sez. 16.2). */
  energy: number;
  /** Level at the last crowd event (chronicle). */
  lastCrowd: number;
}

export function initCurva(cfg: LiveCfg, base: number, energy: number = cfg.energy.start): CurvaLive {
  return { base, level: base, energy, lastCrowd: base };
}

/** Moment modifier (IT points) for a side `goalDiff` up (negative = down) at `minute`. */
export function momentModifier(cfg: LiveCfg, goalDiff: number, minute: number): number {
  const score = goalDiff > 0 ? cfg.perGoalLead * goalDiff : goalDiff < 0 ? cfg.perGoalDeficit * -goalDiff : 0;
  const late = minute >= cfg.lateMinute && Math.abs(goalDiff) <= 1 ? cfg.lateCloseBoost : 0;
  return clamp(score, -cfg.momentCap, cfg.momentCap) + late;
}

/** One minute of crowd dynamics. */
export function curvaMinute(cfg: LiveCfg, c: CurvaLive, goalDiff: number, minute: number): void {
  const e = cfg.energy;
  c.energy = clamp(c.energy - e.decayPerMinute * (0.5 + c.level / 200) + e.regenPerMinute, 0, 100);
  const target = c.base + momentModifier(cfg, goalDiff, minute) - e.fatigueWeight * (100 - c.energy);
  c.level = round1(clamp(c.level + (target - c.level) * cfg.relaxPerMinute, 0, 100));
}

export function curvaGoal(cfg: LiveCfg, c: CurvaLive, scored: boolean): void {
  c.level = round1(clamp(c.level + (scored ? cfg.goalFor : cfg.goalAgainst), 0, 100));
}

/**
 * M4b hook: a curva action (chant, choreography, flags...) raises the level by
 * `delta` for `energyCost`. Returns false (no effect) without enough energy.
 */
export function nudgeCurva(c: CurvaLive, delta: number, energyCost: number): boolean {
  if (c.energy < energyCost) return false;
  c.energy = clamp(c.energy - energyCost, 0, 100);
  c.level = round1(clamp(c.level + delta, 0, 100));
  return true;
}

/** Signed change since the last crowd event if it reaches the threshold (then resets), else 0. */
export function crowdShift(cfg: LiveCfg, c: CurvaLive): number {
  const d = c.level - c.lastCrowd;
  if (Math.abs(d) < cfg.crowdEventDelta) return 0;
  c.lastCrowd = c.level;
  return d;
}
