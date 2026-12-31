/**
 * Clash outcome (sez. 18.3). Formulas in src/data/schemas/clashesBalance.ts.
 *
 *   policeChance(world, data, context, choice, tip?)   place + escort + group heat + ambush, x questore
 *   winOdds(data, own, opp)                        logistic(slope * ln(own/opp)), no noise (UI hints)
 *   drawFight(world, data, context, choice, edges, rng)   police first, then the phases (phases.ts)
 *   drawOutcome(..., own, opp, rng)                the same from the two powers alone
 *   groupChoiceOutcome(...)                        avoid / withdraw / negotiate: fight or not
 * Every draw uses the Rng passed in (ctx.rng): stronger sides win more often, never surely.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { CLASH_PHASES } from '@/data/schemas/clashesBalance';
import { clamp } from '@/sim/football/math';
import { severityFactor } from '@/sim/law/heat';
import { policeTip } from '@/sim/law/informer';
import type { Member } from '@/sim/members/types';
import { getRivalry } from '@/sim/rivals/relations';
import { playPhases, type FactorEdges } from './phases';
import type { ClashContext, ClashGroupChoice, ClashOutcome, ClashPhaseResult } from './types';

const logistic = (x: number): number => 1 / (1 + Math.exp(-x));

/** `tip`: what an informer adds or takes. Left out in the hints, that must not give him away. */
export function policeChance(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  tip = 0,
): number {
  const cfg = data.balance.clashes;
  const group = world.groups[context.groupId];
  const heat = group?.stats.heat ?? 0;
  const p =
    cfg.places[context.place].police +
    (context.escort ? cfg.police.escort : 0) +
    (heat / 100) * cfg.police.heatWeight +
    (choice === 'ambush' ? cfg.police.ambush : 0) +
    tip;
  return clamp(p * severityFactor(world, data, group), 0, cfg.police.max);
}

/** Chance (0-1) of the logistic score being on our side, before the noise. */
export function winOdds(data: GameData, own: number, opp: number): number {
  const ratio = Math.max(1e-6, own) / Math.max(1e-6, opp);
  return logistic(data.balance.clashes.resolution.slope * Math.log(ratio));
}

/** Maps the noisy logistic value to an outcome band. */
export function outcomeOfScore(data: GameData, q: number): Exclude<ClashOutcome, 'police'> {
  const b = data.balance.clashes.resolution.bands;
  if (q >= b.decisiveWin) return 'decisiveWin';
  if (q >= b.win) return 'win';
  if (q >= b.draw) return 'draw';
  if (q >= b.defeat) return 'defeat';
  return 'flight';
}

export interface FightResult {
  outcome: ClashOutcome;
  phases: ClashPhaseResult[];
}

/** The fight itself: the police or the phases (phases.ts). When they come, they end it in the phase they come in. */
export function drawFight(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  edges: FactorEdges,
  rng: Rng,
): FightResult {
  const tip = policeTip(world, data, world.groups[context.groupId], choice === 'ambush');
  const chance = policeChance(world, data, context, choice, tip);
  const u = rng.float();
  const { score, phases } = playPhases(data, edges, rng);
  // Those who come already tired: not a matter of heart.
  for (const p of phases)
    if (p.reason === 'morale' && p.side === 'opponent' && (context.travel?.morale ?? 0) <= -data.balance.clashes.phases.tired) p.reason = 'tired';
  if (u < chance) {
    const [first, second] = data.balance.clashes.phases.policeAt;
    const at = Math.min(phases.length - 1, u < chance * first ? 0 : u < chance * (first + second) ? 1 : 2);
    const stopped = phases.slice(0, at);
    return { outcome: 'police', phases: [...stopped, { phase: CLASH_PHASES[at]!, side: 'police', value: 0, reason: 'police' }] };
  }
  return { outcome: outcomeOfScore(data, logistic(score)), phases };
}

/** The outcome of a fight known only by its two powers. */
export function drawOutcome(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  own: number,
  opp: number,
  rng: Rng,
): ClashOutcome {
  const ratio = Math.max(1e-6, own) / Math.max(1e-6, opp);
  return drawFight(world, data, context, choice, { numbers: Math.log(ratio) }, rng).outcome;
}

export type ChoiceResult = { fight: true; caughtOff: boolean } | { fight: false; resolution: 'avoided' | 'withdrawn' | 'negotiated' };

/** Chance a negotiation works: negotiator's Negotiation vs difficulty, plus the relation between the fanbases. */
export function negotiateChance(world: World, data: GameData, context: ClashContext, negotiator: Member | null): number {
  const cfg = data.balance.clashes.choices.negotiate;
  const skill = negotiator?.attributes.negotiation ?? 10;
  const rel = getRivalry(world, data, world.followedClubId, context.opponentClubId).value;
  return logistic((skill - cfg.difficulty) * cfg.slope + rel * cfg.rivalryWeight);
}

export function avoidChance(data: GameData, context: ClashContext): number {
  if (context.ambushed) return 0;
  const cfg = data.balance.clashes;
  return clamp(cfg.places[context.place].avoid + (context.escort ? cfg.choices.avoidEscortBonus : 0), 0, 1);
}

/** What a group choice leads to. Draws once for avoid / negotiate. */
export function groupChoiceOutcome(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  negotiator: Member | null,
  rng: Rng,
): ChoiceResult {
  switch (choice) {
    case 'letPass':
      return { fight: false, resolution: 'avoided' };
    case 'withdraw':
      // Caught in an ambush there is no clean way out.
      return context.ambushed ? { fight: true, caughtOff: true } : { fight: false, resolution: 'withdrawn' };
    case 'avoid':
      return rng.float() < avoidChance(data, context) ? { fight: false, resolution: 'avoided' } : { fight: true, caughtOff: true };
    case 'negotiate':
      return rng.float() < negotiateChance(world, data, context, negotiator)
        ? { fight: false, resolution: 'negotiated' }
        : { fight: true, caughtOff: false };
    default:
      return { fight: true, caughtOff: false };
  }
}
