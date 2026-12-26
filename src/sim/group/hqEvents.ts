/** What events see and do about the place of the protagonist's group (condition hq, effect hqMove, text params). */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, HqOffer } from '@/data/schemas/events';
import type { EffectScope } from '@/sim/events/types';
import { biggerPlace, cheaperPlace, hqBlock, moveCost, placeKey, rentOf, type Place } from './hq';
import { placeName } from './hqMessages';
import { moveHq } from './hqMoves';
import type { Group } from './types';

type HqCondition = Extract<Condition, { type: 'hq' }>;
type Offered = EffectScope['place'];

const toPlace = (offered: NonNullable<Offered>): Place => (offered === 'none' ? null : offered);

/** The place a sensible leader would take now, undefined = none better than today's. */
export function hqOffer(world: World, data: GameData, group: Group | null, offer: HqOffer): Offered {
  if (!group) return undefined;
  if (offer === 'bigger') return biggerPlace(world, data, group) ?? undefined;
  const cheaper = cheaperPlace(data, group);
  return cheaper === undefined ? undefined : placeKey(cheaper);
}

const canTake = (world: World, data: GameData, group: Group, offered: Offered): boolean =>
  offered !== undefined && hqBlock(world, data, group, toPlace(offered), true) === null;

export function hqCondition(world: World, data: GameData, group: Group | null, c: HqCondition, offered: Offered): boolean {
  if (!group || (c.value !== undefined && (group.hq !== null) !== c.value)) return false;
  if (c.levels && !(group.hq && c.levels.includes(group.hq.level))) return false;
  if (c.owed !== undefined && (group.hq?.owed ?? 0) > 0 !== c.owed) return false;
  if (c.movedWithin !== undefined && !(group.hqChangedOn && diffDays(group.hqChangedOn, world.date) <= c.movedWithin)) return false;
  return !c.offer || canTake(world, data, group, offered);
}

/** The answer can come days later: nothing happens if the place cannot be taken any more. */
export function takeOffer(ctx: SimContext, group: Group, offered: Offered): void {
  if (offered !== undefined && canTake(ctx.world, ctx.data, group, offered)) moveHq(ctx, group, toPlace(offered));
}

export function hqParams(data: GameData, group: Group, offered: Offered): TextParams {
  const { hq } = group;
  const params: TextParams = {};
  if (hq) params.rent = rentOf(data, hq.level);
  if (hq && hq.owed > 0) params.owed = Math.round(hq.owed);
  if (offered === undefined) return params;
  const place = toPlace(offered);
  const cost = Math.round(moveCost(data, group, place));
  return { ...params, newPlace: placeName(place), newRent: rentOf(data, place), newCost: cost };
}
