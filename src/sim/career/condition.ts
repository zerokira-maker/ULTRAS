/**
 * Physical condition of the protagonist (0-100, sez. 9.3 "condizione fisica").
 *   - it comes back by itself, a little a day (sim/career/system.ts), not during an injury;
 *   - an injury takes balance career.injuryCondition: perDay for every day out, at least min;
 *   - in a clash every point missing adds clashes.riskPerMissingCondition to his own risks
 *     (hurt, stopped, arrested). His only: the result of the fight and the other members do not change.
 */
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { getProtagonist } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';

/** Puts him out for `days` (never shortens a longer injury) and takes the condition it costs. */
export function injureProtagonist(world: World, data: GameData, days: number): void {
  const { status } = getProtagonist(world);
  const { perDay, min } = data.balance.career.injuryCondition;
  const until = addDays(world.date, days);
  if (status.injuryUntil === null || status.injuryUntil < until) status.injuryUntil = until;
  status.condition = Math.max(0, status.condition - Math.max(min, days * perDay));
}

/** Multiplier of his own risks in a clash: 1 when he is fit. */
export function clashRiskFactor(data: GameData, m: Pick<Member, 'status'>): number {
  return 1 + (100 - m.status.condition) * data.balance.clashes.riskPerMissingCondition;
}
