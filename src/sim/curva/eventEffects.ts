/** Effects of the events on the groups of our curva (data/schemas/events.ts). Groups named by the scope. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Effect } from '@/data/schemas/events';
import type { ScopeGroups } from '@/sim/events/types';
import { clamp, round1 } from '@/sim/football/math';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { followedGroups } from './queries';
import { changeCurvaRelation, changeLasting } from './relations';

type CurvaEffect = Extract<Effect, { type: 'curvaRelation' | 'groupRespect' | 'curvaPeople' }>;

export function applyCurvaEffect(world: World, data: GameData, e: CurvaEffect, scope: ScopeGroups | undefined): void {
  // A group that ended in the meantime is out of the story.
  const find = (id: string | null | undefined): Group | undefined => followedGroups(world).find((g) => g.id === id);
  const own = find(protagonistGroupId(world));
  const other = find(scope?.other);
  const third = find(scope?.third);
  switch (e.type) {
    case 'curvaRelation': {
      const [a, b] = e.between === 'pair' ? [other, third] : [own, other];
      if (!a || !b) return;
      changeCurvaRelation(world, data, world.followedClubId, a.id, b.id, e.delta);
      if (e.bond) changeLasting(world, data, a.id, b.id, { bond: e.bond });
      return;
    }
    case 'groupRespect': {
      const group = e.group === 'other' ? other : e.group === 'third' ? third : own;
      if (group) group.stats.respect = round1(clamp(group.stats.respect + e.delta, 0, 100));
      return;
    }
    case 'curvaPeople': {
      const [from, to] = e.delta > 0 ? [other, own] : [own, other];
      if (!from || !to) return;
      const moved = Math.min(Math.abs(e.delta), from.baseMembers);
      from.baseMembers -= moved;
      to.baseMembers += moved;
      return;
    }
  }
}
