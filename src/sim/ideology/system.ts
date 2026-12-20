/**
 * Ideology system (sez. 14.1). Order: ... group -> curva -> IDEOLOGY -> economy -> career.
 *   onMonthEnd   per active detailed group: derive the group line, decay the leader's
 *                push, friction on morale/attachment, conformity drift; then one pass of
 *                relation drift over the whole graph.
 * Effects depend on distance and intensity only (mirror symmetry, tests/ideology.test.ts).
 */
import type { SimSystem } from '@/core/system';
import { activeGroups } from '@/sim/group/queries';
import { applyConformity, applyFriction, applyRelationDrift } from './effects';
import { decayIdeologyPush, deriveGroupIdeology } from './group';

export const ideologySystem: SimSystem = {
  id: 'ideology',
  onMonthEnd(ctx) {
    const { world, data, rng } = ctx;
    for (const group of activeGroups(world)) {
      deriveGroupIdeology(world, data, group);
      decayIdeologyPush(data, group);
      applyFriction(world, data, group);
      applyConformity(world, data, rng, group);
    }
    applyRelationDrift(world, data);
  },
};
