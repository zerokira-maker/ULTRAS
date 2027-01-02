/**
 * Curva system (sez. 13). Order: football -> members -> group -> CURVA -> ideology...
 *   init         bus: story of the curva, morale of the groups that win or lose its centre
 *   onDayStart   common decisions of the curva: bond after the match, late ballots, NPC proposals
 *   onDayEnd     the other groups pay the choreography they have shown today
 *   onSeasonEnd  the other groups confirm the protagonist in his curva roles (after the assembly)
 *   onMonthEnd   followed curva: phases, contest, honour (of every group), endings and births, then relations, hegemony,
 *                points of the trend. Other clubs: numbers only (aggregate.ts), then the same.
 */
import { tellBorn, tellMerged } from '@/sim/banners/tell';
import type { SimContext, SimSystem } from '@/core/system';
import { clamp, round1 } from '@/sim/football/math';
import { driftHonour } from '@/sim/group/honour';
import { groupMembers } from '@/sim/group/queries';
import { liveAggregate } from './aggregate';
import { confirmCurvaRoles } from './confirmation';
import { contestHegemony } from './contest';
import { refreshFanbaseAggregate, updateHegemony } from './hegemony';
import { liveCycle } from './lifecycle';
import { livePhases } from './phases';
import { updateCurvaRelations } from './relations';
import { npcChoreographies } from './spending';
import { tellStory } from './state';
import { npcCommon, settleCommon } from './table';
import { recordPoints } from './trend';

function changeMorale(ctx: SimContext, groupId: string, delta: number): void {
  const group = ctx.world.groups[groupId];
  if (!group) return;
  for (const m of groupMembers(ctx.world, group)) m.status.morale = round1(clamp(m.status.morale + delta, 0, 100));
}

export const curvaSystem: SimSystem = {
  id: 'curva',

  init(ctx) {
    const { world, data, bus } = ctx;
    const name = (id: string): string => world.groups[id]?.name ?? '';
    bus.on('curva:hegemonyChanged', ({ clubId, from, to }) => {
      if (clubId !== world.followedClubId || !from || !to) return;
      changeMorale(ctx, to, data.balance.curva.hegemony.gainedMorale);
      changeMorale(ctx, from, data.balance.curva.hegemony.lostMorale);
      tellStory(world, data, { kind: 'hegemony', group: name(to), other: name(from) });
    });
    bus.on('group:founded', ({ groupId, splitFrom }) => {
      if (splitFrom === null) tellStory(world, data, { kind: 'born', group: name(groupId) });
      else tellStory(world, data, { kind: 'split', group: name(splitFrom), other: name(groupId) });
    });
    bus.on('group:dissolved', ({ groupId, mergedInto }) => {
      if (!mergedInto) tellStory(world, data, { kind: 'dissolved', group: name(groupId) });
    });
  },

  onDayStart(ctx) {
    settleCommon(ctx);
    npcCommon(ctx);
  },

  onDayEnd(ctx) {
    npcChoreographies(ctx);
  },

  onMonthEnd(ctx) {
    const { world, data } = ctx;
    livePhases(ctx);
    contestHegemony(world, data);
    driftHonour(world, data);
    liveCycle(ctx);
    for (const clubId of Object.keys(world.fanbases)) {
      const { merged, born } = liveAggregate(world, data, clubId);
      if (merged) tellMerged(ctx, clubId, merged.group, merged.into);
      if (born) tellBorn(ctx, clubId, born);
      updateCurvaRelations(world, data, clubId);
      updateHegemony(ctx, clubId);
      refreshFanbaseAggregate(world, clubId);
    }
    recordPoints(world, data);
  },

  onSeasonEnd(ctx) {
    confirmCurvaRoles(ctx);
  },
};
