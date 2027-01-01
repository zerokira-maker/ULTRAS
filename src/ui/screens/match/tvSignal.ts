/** When the television loses the signal: only a picture on the screen, the match never knows. */
import type { InterfaceConfig } from '@/data/schemas/presentation';
import { lot } from '@/sim/football/math';

/**
 * Minutes of a match at which the signal goes: at least one, more for who is not good with technology (1-20).
 * One in each equal part of the match, so that they never come all together. The same match has always the same.
 */
export function lossMinutes({ losses, between }: InterfaceConfig['tv'], match: string, technology: number): number[] {
  const [few, many] = losses;
  const [from, to] = between;
  const count = few + Math.round(((many - few) * (20 - Math.min(20, Math.max(1, technology)))) / 19);
  const part = (to - from) / count;
  return Array.from({ length: count }, (_, i) => Math.round(from + part * (i + 0.1 + 0.8 * lot(match, 'tv', i))));
}
