/**
 * Clash outcome (sez. 18.3). Formulas in src/data/schemas/clashesBalance.ts.
 *
 *   policeChance(world, data, context, choice, tip?)   place + escort + group heat + ambush, x questore
 *   winOdds(data, own, opp)                        logistic(slope * ln(own/opp)), no noise (UI hints)
 *   drawOutcome(world, data, context, choice, own, opp, rng)   police first, then the noisy logistic
 *   groupChoiceOutcome(...)                        avoid / withdraw / negotiate: fight or not
 * Every draw uses the Rng passed in (ctx.rng): stronger sides win more often, never surely.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, normal } from '@/sim/football/math';
import { severityFactor } from '@/sim/law/heat';
import { policeTip } from '@/sim/law/informer';
import type { Member } from '@/sim/members/types';
import { getRivalry } from '@/sim/rivals/relations';
import type { ClashContext, ClashGroupChoice, ClashOutcome } from './types';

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

export function drawOutcome(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  own: number,
  opp: number,
  rng: Rng,
): ClashOutcome {
  const cfg = data.balance.clashes.resolution;
  const tip = policeTip(world, data, world.groups[context.groupId], choice === 'ambush');
  if (rng.float() < policeChance(world, data, context, choice, tip)) return 'police';
  const ratio = Math.max(1e-6, own) / Math.max(1e-6, opp);
  const q = logistic(cfg.slope * Math.log(ratio) + normal(rng, 0, cfg.noiseSd));
  return outcomeOfScore(data, q);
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
