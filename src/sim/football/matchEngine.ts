/**
 * Result engine (M1): a Poisson model on expected goals.
 *
 *   diff      = (effHome - effAway) / 100
 *   lambdaH   = baseGoals * exp( strengthFactor * diff + homeAdv / 2)
 *   lambdaA   = baseGoals * exp(-strengthFactor * diff - homeAdv / 2)
 *   eff       = strength + (coachQuality - 10) * coachEffectPerPoint + N(0, strengthNoise)
 *   homeAdv   = homeAdvantage(...)  (0 on neutral ground)
 *
 * M4a replaces the followed club's match with the event-based engine and feeds
 * the support index (IT) into homeAdvantage(); other matches keep this model.
 */
import type { Rng } from '@/core/rng';
import type { FootballBalance } from '@/data/schemas/footballBalance';
import { clamp, normal, poisson } from './math';
import type { MatchResult } from './types';

type MatchBalance = FootballBalance['match'];

/** Support index (IT, 0-100) of the two curve for one match (sez. 16.4). */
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

export interface MatchOptions {
  neutral: boolean;
  support: SupportInput | null;
  /** Knockout: a draw goes to extra time and penalties, or to `drawWinner` if set. */
  knockout: boolean;
  /** 'home' | 'away': who goes through on a draw after 90' without extra time (playoff higherSeed rule). */
  drawWinner?: 'home' | 'away';
}

/** Effective strength for one match (form of the day included). */
export function effectiveStrength(cfg: MatchBalance, side: MatchSide, rng: Rng): number {
  return (
    side.strength + (side.coachQuality - 10) * cfg.coachEffectPerPoint + normal(rng, 0, cfg.strengthNoise)
  );
}

/** Expected goals for 90 minutes. Pure, exported for tests and M4a. */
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

/** Shoot-out: `kicks` each, then sudden death. Returns [home, away], never equal. */
export function penaltyShootout(cfg: MatchBalance['penalties'], rng: Rng): [number, number] {
  let h = 0;
  let a = 0;
  for (let i = 0; i < cfg.kicks; i++) {
    if (rng.chance(cfg.scoreProbability)) h += 1;
    if (rng.chance(cfg.scoreProbability)) a += 1;
  }
  // Sudden death (bounded for safety; the probability of reaching the cap is negligible).
  for (let i = 0; h === a && i < 100; i++) {
    if (rng.chance(cfg.scoreProbability)) h += 1;
    if (rng.chance(cfg.scoreProbability)) a += 1;
  }
  if (h === a) h += 1;
  return [h, a];
}

/** Simulates one match. `homeId`/`awayId` only fill winnerId for knockouts. */
export function simulateMatch(
  cfg: MatchBalance,
  rng: Rng,
  home: MatchSide,
  away: MatchSide,
  opts: MatchOptions,
  ids: { home: string; away: string },
): MatchResult {
  const effH = effectiveStrength(cfg, home, rng);
  const effA = effectiveStrength(cfg, away, rng);
  const adv = opts.neutral ? 0 : homeAdvantage(cfg.homeAdvantage, opts.support);
  const xg = expectedGoals(cfg, effH, effA, adv);
  let h = poisson(rng, xg.home, cfg.maxGoals);
  let a = poisson(rng, xg.away, cfg.maxGoals);
  const result: MatchResult = { home: h, away: a, aet: false, pens: null, winnerId: null };
  if (!opts.knockout) return result;

  if (h === a && opts.drawWinner) {
    result.winnerId = opts.drawWinner === 'home' ? ids.home : ids.away;
    return result;
  }
  if (h === a) {
    result.aet = true;
    h += poisson(rng, xg.home * cfg.extraTimeFactor, cfg.maxGoals);
    a += poisson(rng, xg.away * cfg.extraTimeFactor, cfg.maxGoals);
    result.home = h;
    result.away = a;
    if (h === a) result.pens = penaltyShootout(cfg.penalties, rng);
  }
  const homeWins = h > a || (h === a && result.pens !== null && result.pens[0] > result.pens[1]);
  result.winnerId = homeWins ? ids.home : ids.away;
  return result;
}
