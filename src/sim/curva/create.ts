/**
 * Fanbase factories (sez. 13-14). Used by createGroup() and by the curva
 * generation (sim/curva/generate.ts, Sonnet):
 *   ensureFanbase(world, clubId)                 empty fanbase for a club (idempotent)
 *   addGroupToFanbase(world, data, clubId, id)   registers a detailed group + neutral relations
 *   createAggregateGroup(world, data, clubId, init)   group without members (non-followed clubs)
 */
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Ideology } from '@/data/schemas/people';
import type { GroupStats } from '@/sim/group/types';
import { axisPosition } from '@/sim/ideology/math';
import { setCurvaRelation } from './relations';
import type { AggregateGroup, Fanbase } from './types';

export function ensureFanbase(world: World, clubId: string): Fanbase {
  let fb = world.fanbases[clubId];
  if (!fb) {
    fb = {
      clubId,
      groupIds: [],
      aggregateGroups: [],
      hegemonGroupId: null,
      groupRelations: {},
      aggregate: {
        numbers: 0,
        respect: 0,
        ideology: { axis: 'apolitical', intensity: 0 },
        ideologyPosition: 0,
      },
    };
    world.fanbases[clubId] = fb;
  }
  return fb;
}

/** Ids of every group of a fanbase (detailed first, then aggregate). */
export function fanbaseGroupIds(fb: Fanbase): string[] {
  return [...fb.groupIds, ...fb.aggregateGroups.map((g) => g.id)];
}

export function addGroupToFanbase(world: World, data: GameData, clubId: string, groupId: string): void {
  const fb = ensureFanbase(world, clubId);
  if (fb.groupIds.includes(groupId)) return;
  for (const other of fanbaseGroupIds(fb))
    setCurvaRelation(world, data, clubId, groupId, other, data.balance.group.curva.relations.base);
  fb.groupIds.push(groupId);
}

export interface NewAggregateGroup {
  name: string;
  founded: number;
  colors: [string, string];
  size: number;
  stats: GroupStats;
  ideology: Ideology;
}

export function createAggregateGroup(
  world: World,
  data: GameData,
  clubId: string,
  init: NewAggregateGroup,
): AggregateGroup {
  const fb = ensureFanbase(world, clubId);
  const group: AggregateGroup = {
    id: newId(world, 'agg'),
    name: init.name,
    founded: init.founded,
    colors: [init.colors[0], init.colors[1]],
    size: init.size,
    stats: { ...init.stats },
    ideology: { ...init.ideology },
    ideologyPosition: axisPosition(init.ideology.axis),
    bannerHeld: true,
  };
  for (const other of fanbaseGroupIds(fb))
    setCurvaRelation(world, data, clubId, group.id, other, data.balance.group.curva.relations.base);
  fb.aggregateGroups.push(group);
  return group;
}
