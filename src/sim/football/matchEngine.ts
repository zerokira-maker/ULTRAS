/**
 * Match formulas shared by the event engine (liveEngine.ts):
 *
 *   diff      = (effHome - effAway) / 100
 *   goals90H  = baseGoals * exp( strengthFactor * diff + homeAdv / 2)
 *   goals90A  = baseGoals * exp(-strengthFactor * diff - homeAdv / 2)
 *   eff       = strength + (coachQuality - 10) * coachEffectPerPoint + N(0, strengthNoise)
 *   homeAdv   = homeAdvantage(live barometers)  (0 on neutral ground)
 *
 * M1's Poisson draw was replaced in M4a by the minute-by-minute engine, which
 * spreads these expected goals over the match.
 */
import type { Rng } from '@/core/rng';
import type { FootballBalance } from '@/data/schemas/footballBalance';
import { clamp, normal } from './math';

type MatchBalance = FootballBalance['match'];

/** Support index (IT, 0-100) or live barometer of the two curve (sez. 16.4). */
export interface SupportInput {
  home: number;
  away: number;
}

/**
 * Home advantage in log-goals.
 * Without support data (M1) it is the base value. With IT (M4a, sez. 16.4):
 *   base * (0.5 + IT_home / 100) - supportReduction * IT_away / 100, clamped to [0, cap].
 */
export function homeAdvantage(cfg: MatchBalance['homeAdvantage'], support: SupportInput | null): number {
  if (!support) return cfg.base;
  const v = cfg.base * (0.5 + support.home / 100) - cfg.supportReduction * (support.away / 100);
  return clamp(v, 0, cfg.cap);
}

export interface MatchSide {
  strength: number;
  coachQuality: number;
}

/** Effective strength for one match (form of the day included). */
export function effectiveStrength(cfg: MatchBalance, side: MatchSide, rng: Rng): number {
  return (
    side.strength + (side.coachQuality - 10) * cfg.coachEffectPerPoint + normal(rng, 0, cfg.strengthNoise)
  );
}

/** Expected goals for 90 minutes at the given home advantage. Pure. */
export function expectedGoals(
  cfg: MatchBalance,
  effHome: number,
  effAway: number,
  homeAdv: number,
): { home: number; away: number } {
  const diff = (effHome - effAway) / 100;
  return {
    home: cfg.baseGoals * Math.exp(cfg.strengthFactor * diff + homeAdv / 2),
    away: cfg.baseGoals * Math.exp(-cfg.strengthFactor * diff - homeAdv / 2),
  };
}

export interface ShootoutTally {
  taken: [number, number];
  score: [number, number];
  next: 'home' | 'away';
}

export function newShootout(): ShootoutTally {
  return { taken: [0, 0], score: [0, 0], next: 'home' };
}


/**
 * One shoot-out kick with uniform `u`: `kicks` each (stops as soon as one side
 * cannot be caught), then sudden death in pairs. Mutates the tally.
 */
export function shootoutKick(
  cfg: MatchBalance['penalties'],
  so: ShootoutTally,
  u: number,
): { scored: boolean; decided: boolean } {
  const i = so.next === 'home' ? 0 : 1;
  const scored = u < cfg.scoreProbability;
  so.taken[i] += 1;
  if (scored) so.score[i] += 1;
  so.next = so.next === 'home' ? 'away' : 'home';
  const [th, ta] = so.taken;
  const [h, a] = so.score;
  let decided: boolean;
  if (th <= cfg.kicks && ta <= cfg.kicks) {
    decided =
      h + (cfg.kicks - th) < a ||
      a + (cfg.kicks - ta) < h ||
      (th === cfg.kicks && ta === cfg.kicks && h !== a);
  } else {
    decided = th === ta && h !== a;
    if (!decided && th === ta && th >= cfg.kicks + cfg.suddenDeathCap) {
      so.score[0] += 1;
      decided = true;
    }
  }
  return { scored, decided };
}

