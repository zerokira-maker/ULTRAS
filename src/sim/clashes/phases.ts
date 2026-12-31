/**
 * How a clash goes (sez. 18.3): three phases, each one with its own weights.
 *
 *   approach   who gets there ready: organization, surprise, ground, numbers
 *   contact    the first push: physique, courage, material, numbers
 *   hold       who stays there: cohesion, morale, courage
 *
 * Every factor of the power (power.ts) is a log ratio split over the phases: its shares sum to 1,
 * so the three edges together are worth ln(P_own / P_opp) and the odds of the power stay true.
 * Each phase has its own noise and hands a little of its result to the next. A side broken before
 * the last phase does not play it. Weights: balance clashes.phases.
 *
 *   factorEdges(data, powers)         log ratios, own over opponent, one per factor
 *   playPhases(data, edges, rng)      the three phases and the final score (logit)
 */
import type { Rng } from '@/core/rng';
import type { GameData } from '@/data/loader';
import { CLASH_FACTORS, CLASH_PHASES, type ClashFactor } from '@/data/schemas/clashesBalance';
import { normal, round1 } from '@/sim/football/math';
import type { SidePowers } from './power';
import type { ClashPhaseResult } from './types';

export type FactorEdges = Partial<Record<ClashFactor, number>>;

const ln = (own: number, opp: number): number => Math.log(Math.max(1e-6, own) / Math.max(1e-6, opp));

export function factorEdges(data: GameData, p: SidePowers): FactorEdges {
  const cfg = data.balance.clashes.power;
  const { ownProfile: a, opponentProfile: b, ownMods: m, opponentMods: n } = p;
  return {
    numbers: cfg.exponent * ln(a.numbers, b.numbers),
    physique: cfg.weights.physicality * ln(a.physique, b.physique),
    courage: cfg.weights.courage * ln(a.courage, b.courage),
    // Below a tenth cohesion could not get any worse.
    cohesion: cfg.weights.cohesion * ln(Math.max(10, a.cohesion), Math.max(10, b.cohesion)),
    organization: cfg.weights.organization * ln(a.organization, b.organization),
    morale: ln(m.morale, n.morale),
    terrain: ln(m.terrain, n.terrain),
    surprise: ln(m.surprise, n.surprise),
    items: ln(m.items, n.items),
  };
}

export function playPhases(data: GameData, edges: FactorEdges, rng: Rng): { score: number; phases: ClashPhaseResult[] } {
  const cfg = data.balance.clashes;
  const slope = cfg.resolution.slope;
  const phases: ClashPhaseResult[] = [];
  let score = 0;
  for (const phase of CLASH_PHASES) {
    const row = cfg.phases[phase];
    const noise = normal(rng, 0, row.noise);
    let value = noise + score * cfg.phases.carry;
    let good: { key: ClashFactor; v: number } | null = null;
    let bad: { key: ClashFactor; v: number } | null = null;
    for (const key of CLASH_FACTORS) {
      const v = slope * (edges[key] ?? 0) * row.weights[key];
      value += v;
      if (v > (good?.v ?? 0)) good = { key, v };
      if (v < (bad?.v ?? 0)) bad = { key, v };
    }
    score += value;
    const side = value >= cfg.phases.even ? 'own' : value <= -cfg.phases.even ? 'opponent' : 'even';
    const why = side === 'own' ? good : side === 'opponent' ? bad : null;
    // Nothing that was there before explains it: it just went that way.
    const reason = side === 'even' ? 'even' : why && Math.abs(why.v) >= cfg.phases.explains ? why.key : 'chance';
    phases.push({ phase, side, value: round1(value), reason });
    if (phase !== 'hold' && Math.abs(score) >= cfg.phases.broken) break;
  }
  return { score, phases };
}
