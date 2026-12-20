/**
 * Monthly effects of ideology inside a group (sez. 14.1), balance ideology.monthly
 * and ideology.conformity. Every effect depends on distance and intensity only.
 *
 *   applyFriction       morale -= monthly.morale * f, attachment -= monthly.attachment * f
 *                       with f = friction(member, group) (sim/ideology/math.ts)
 *   applyRelationDrift  existing relations between groupmates:
 *                       dist >= minDistance: -distancePenalty * dist/4 * Ia*Ib/10^4
 *                       dist == 0:           +affinity * Ia*Ib/10^4
 *   applyConformity     members drift towards the group line:
 *                       drift += driftPerMonth * (groupPos - pos) * Ig/100 (* protagonistFactor)
 *                       intensity += intensityPull * (Ig - Im), stochastic rounding
 * Votes (sim/career/votes.ts), cohesion (sim/group/cohesion.ts) and recruitment
 * (sim/group/membership.ts) read friction directly.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { changeRelation, pairIds } from '@/sim/members/relations';
import { axisPosition, friction, ideologyDistance, MAX_DISTANCE } from './math';
import { shiftIdeology } from './shift';

export function applyFriction(world: World, data: GameData, group: Group): void {
  const cfg = data.balance.ideology.monthly;
  for (const m of groupMembers(world, group)) {
    const f = friction(data, m.ideology, group);
    if (f <= 0) continue;
    m.status.morale = round1(clamp(m.status.morale - cfg.morale * f, 0, 100));
    m.status.attachment = round1(clamp(m.status.attachment - cfg.attachment * f, 0, 100));
  }
}

/** One pass over world.relations for every group (edges between members of the same group). */
export function applyRelationDrift(world: World, data: GameData): void {
  const cfg = data.balance.ideology.monthly;
  for (const key of Object.keys(world.relations)) {
    const [a, b] = pairIds(key);
    const ma = world.members[a];
    const mb = world.members[b];
    if (!ma || !mb || ma.groupId === null || ma.groupId !== mb.groupId) continue;
    const dist = ideologyDistance(ma.ideology, mb.ideology);
    const both = (ma.ideology.intensity * mb.ideology.intensity) / 10_000;
    let delta = 0;
    if (dist >= cfg.minDistance) delta = -cfg.distancePenalty * (dist / MAX_DISTANCE) * both;
    else if (dist === 0) delta = cfg.affinity * both;
    if (delta !== 0) changeRelation(world, a, b, delta);
  }
}

export function applyConformity(world: World, data: GameData, rng: Rng, group: Group): void {
  const cfg = data.balance.ideology.conformity;
  const ig = group.ideology.intensity;
  for (const m of groupMembers(world, group)) {
    const factor = m.id === world.protagonistId ? cfg.protagonistFactor : 1;
    const gap = group.ideologyPosition - axisPosition(m.ideology.axis);
    const drift = cfg.driftPerMonth * gap * (ig / 100) * factor;
    const pull = cfg.intensityPull * (ig - m.ideology.intensity) * factor;
    const whole = Math.floor(pull);
    const intensity = whole + (rng.chance(pull - whole) ? 1 : 0);
    if (drift !== 0 || intensity !== 0) shiftIdeology(data, m, drift, intensity);
  }
}
