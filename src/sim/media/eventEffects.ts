/** What events and tasks read and change of media and social (conditions and effects of schemas/events.ts). */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { endCrisis, startCrisis } from './crisis';
import { crisisOf, growFollowers, nudge, reachOf } from './state';
import { protagonistManages, protagonistSpeaks } from './who';

type MediaCondition = Extract<Condition, { type: 'media' }>;
type MediaEffect = Extract<Effect, { type: 'groupImage' | 'followers' | 'mediaCrisis' }>;

/** The group the protagonist belongs to or frequents. */
const ours = (world: World): Group | null => activeGroup(world, protagonistGroupId(world));

export function mediaCondition(world: World, data: GameData, c: MediaCondition): boolean {
  const group = ours(world);
  if (!group) return false;
  const is = (wanted: boolean | undefined, now: () => boolean): boolean =>
    wanted === undefined || now() === wanted;
  const { publicImage } = group.stats;
  const reach = reachOf(world, data, group);
  return (
    is(c.crisis, () => crisisOf(world, group.id) !== null) &&
    is(c.speaks, () => protagonistSpeaks(world, data, group)) &&
    is(c.manages, () => protagonistManages(world, data, group)) &&
    publicImage >= (c.minImage ?? publicImage) &&
    publicImage <= (c.maxImage ?? publicImage) &&
    reach >= (c.minReach ?? reach) &&
    reach <= (c.maxReach ?? reach)
  );
}

export function applyMediaEffect(ctx: SimContext, e: MediaEffect): void {
  const { world, data } = ctx;
  const group = ours(world);
  if (!group) return;
  switch (e.type) {
    case 'groupImage':
      nudge(group, { publicImage: e.delta });
      return;
    case 'followers':
      growFollowers(world, data, group, e.share);
      return;
    case 'mediaCrisis':
      if (e.op === 'start') startCrisis(ctx, group, null);
      else if (crisisOf(world, group.id)) endCrisis(ctx);
      return;
  }
}
