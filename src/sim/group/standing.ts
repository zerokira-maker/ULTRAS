/**
 * Standing of a group: monthly drift back to normality (balance group.drift). Without it
 * episodes only add points and the values end up stuck at 0 or 100. Pure, no RNG.
 *   publicImage, clubRelation   value += (target - value) * rate, from both sides; the target of the
 *                               club relation follows the public image (clubTarget)
 *   respect, reputation         only above the threshold: value -= (value - above) * rate
 *                               (below it, driftStanding leaves them where they are)
 * A group that fell very low does not stay there for ever: under `respectFloor.below` its respect goes slowly
 * back up to it (liftFallen). The reputation has no such floor.
 * Values keep one decimal: a step is at least that decimal (and never passes the target),
 * otherwise rounding would stop a slow drift points away from its target.
 * The respect of the groups that live on their own (isNpcGroup) follows their phases: sim/curva/phases.ts.
 * The group heat has its own weekly decay (sim/law/heat.ts).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { isNpcGroup } from '@/sim/curva/queries';
import { clamp, round1 } from '@/sim/football/math';
import type { Group } from './types';

/** Smallest change that survives round1. */
const ROUNDING_STEP = 0.1;

export function approach(value: number, target: number, rate: number): number {
  const gap = target - value;
  if (rate === 0 || gap === 0) return value;
  const step = Math.min(Math.abs(gap), Math.max(Math.abs(gap) * rate, ROUNDING_STEP));
  return round1(value + Math.sign(gap) * step);
}

/** What the club thinks of a group in the long run: people's opinion counts. -100..100. */
export function clubTarget(data: GameData, group: Group): number {
  const { target, perImage } = data.balance.group.drift.clubRelation;
  return clamp(target + (group.stats.publicImage - data.balance.media.neutralImage) * perImage, -100, 100);
}

export function driftStanding(world: World, data: GameData, group: Group): void {
  const cfg = data.balance.group.drift;
  const s = group.stats;
  s.publicImage = clamp(approach(s.publicImage, cfg.publicImage.target, cfg.publicImage.rate), 0, 100);
  for (const key of ['respect', 'reputation'] as const) {
    if (key === 'respect' && isNpcGroup(world, group)) continue;
    const { above, rate } = cfg[key];
    if (s[key] > above) s[key] = clamp(approach(s[key], above, rate), 0, 100);
  }
  const relations = world.clubs[group.clubId]?.relationWithGroups;
  const relation = relations?.[group.id];
  if (relations && relation !== undefined)
    relations[group.id] = clamp(approach(relation, clubTarget(data, group), cfg.clubRelation.rate), -100, 100);
}

/** A group that is still in the curva every Sunday is not nobody: from the bottom the respect climbs back, slowly. */
export function liftFallen(world: World, data: GameData, group: Group): void {
  if (isNpcGroup(world, group)) return;
  const { below, rate } = data.balance.group.drift.respectFloor;
  if (group.stats.respect < below) group.stats.respect = clamp(approach(group.stats.respect, below, rate), 0, 100);
}
