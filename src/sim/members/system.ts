/**
 * Members system (sez. 10-11). Order: football -> MEMBERS -> group -> curva -> ideology...
 *   onWeekEnd    relation decay towards 0 (whole graph, no RNG), NPC morale recovery
 *   onMonthEnd   per active group: social contact, NPC role practice, life events /
 *                availability / attachment departures; then relation labels and the
 *                protagonist's knowledge of hidden attributes
 *   onSeasonEnd  aging decline/growth of every active member (before career's +1 year),
 *                purge of old former members
 * Nothing runs daily (sez. 5: a day in < 200 ms).
 */
import type { SimContext, SimSystem } from '@/core/system';
import { ATTRIBUTE_KEYS, type AttributeKey } from '@/data/schemas/people';
import { memberLevel, primaryRole, roleDef } from '@/sim/career/roles';
import { round1 } from '@/sim/football/math';
import { purgeFormerMembers } from '@/sim/group/membership';
import { activeGroups, groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { applyAging, practice } from './growth';
import { updateKnowledge } from './knowledge';
import { monthlyLife } from './life';
import { decayRelations, groupInteractions, refreshRelationLabels } from './relations';

const VISIBLE = new Set<string>(ATTRIBUTE_KEYS);

/** NPCs practice the visible key attributes of their primary role (implicit growth, sez. 10). */
function npcPractice(ctx: SimContext, group: Group): void {
  const xp = ctx.data.balance.members.npcPracticePerMonth;
  if (xp <= 0) return;
  for (const m of groupMembers(ctx.world, group)) {
    if (m.id === ctx.world.protagonistId) continue;
    const role = primaryRole(m);
    if (!role || memberLevel(ctx.data, m) < 1) continue;
    for (const key of roleDef(ctx.data, role).keyAttributes)
      if (VISIBLE.has(key)) practice(ctx.data, m, key as AttributeKey, xp);
  }
}

/** Low NPC morale drifts back towards the baseline; the protagonist's is left to what happens to them. */
function recoverMorale(ctx: SimContext, group: Group): void {
  const { baseline, weeklyRecovery } = ctx.data.balance.members.morale;
  for (const m of groupMembers(ctx.world, group)) {
    if (m.id === ctx.world.protagonistId || m.status.morale >= baseline) continue;
    m.status.morale = round1(m.status.morale + (baseline - m.status.morale) * weeklyRecovery);
  }
}

export const membersSystem: SimSystem = {
  id: 'members',
  onWeekEnd(ctx) {
    decayRelations(ctx.world, ctx.data);
    for (const group of activeGroups(ctx.world)) recoverMorale(ctx, group);
  },
  onMonthEnd(ctx) {
    const { world, data, rng } = ctx;
    for (const group of activeGroups(world)) {
      groupInteractions(world, data, rng, group.memberIds);
      npcPractice(ctx, group);
      monthlyLife(ctx, group);
    }
    refreshRelationLabels(world, data);
    updateKnowledge(world, data);
  },
  onSeasonEnd(ctx) {
    for (const m of Object.values(ctx.world.members)) {
      if (m.groupId !== null || m.id === ctx.world.protagonistId) applyAging(ctx.data, ctx.rng, m);
    }
    purgeFormerMembers(ctx);
  },
};
