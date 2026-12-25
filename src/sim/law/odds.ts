/** Chances of a trial. Formulas: TRIALS in the header of src/data/schemas/justiceBalance.ts. Pure reads. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Lawyer, TrialCharge, TrialOutcome } from '@/data/schemas/justiceBalance';
import { clamp } from '@/sim/football/math';
import { getProtagonist, isProtagonist } from '@/sim/members/people';
import { severityFactor } from './heat';
import type { Trial } from './types';

export const gravityOf = (data: GameData, charge: TrialCharge): number =>
  data.balance.justice.trials.gravity[charge];

const isGuilty = (outcome: TrialOutcome | null | undefined): boolean =>
  outcome === 'fined' || outcome === 'convicted';

/** Earlier fines and convictions: the protagonist's record keeps his for good, the others' last as their trials. */
export function priorsOf(world: World, memberId: string): number {
  return isProtagonist(world, memberId)
    ? getProtagonist(world).legalRecord.filter((c) => isGuilty(c.outcome)).length
    : world.law.trials.filter((t) => t.memberId === memberId && isGuilty(t.outcome)).length;
}

const defence = (data: GameData, trial: Trial, lawyer: Lawyer): number =>
  data.balance.justice.lawyers[lawyer].skill + trial.odds;

/** What the questore, the image of his group and his past add against him. */
function against(world: World, data: GameData, trial: Trial): number {
  const { climate, prior, maxPriors } = data.balance.justice.trials;
  const group = world.groups[world.members[trial.memberId]?.groupId ?? ''];
  return (
    climate * (severityFactor(world, data, group) - 1) +
    prior * Math.min(maxPriors, priorsOf(world, trial.memberId))
  );
}

export function dismissalChance(world: World, data: GameData, trial: Trial): number {
  const { dismissal, min, max } = data.balance.justice.trials;
  return clamp(
    dismissal[trial.charge] + defence(data, trial, trial.lawyer) - against(world, data, trial),
    min,
    max,
  );
}

/** `lawyer`: as if he had that one. */
export function guiltyChance(world: World, data: GameData, trial: Trial, lawyer = trial.lawyer): number {
  const { guilt, min, max } = data.balance.justice.trials;
  return clamp(
    guilt.base +
      guilt.perGravity * gravityOf(data, trial.charge) -
      defence(data, trial, lawyer) +
      against(world, data, trial),
    min,
    max,
  );
}

/** Once guilty: a conviction rather than a fine. */
export function convictionChance(data: GameData, trial: Trial): number {
  const { base, perGravity } = data.balance.justice.trials.conviction;
  return base + perGravity * gravityOf(data, trial.charge);
}
