/**
 * The place of a group changes, here only (its debt: economy/groupFinance.ts; a group that ends just loses
 * it). Rules in hq.ts, numbers in balance/hq.json, the same for every group of the curva. Draws are lots:
 * no engine RNG.
 *
 *   moveHq(ctx, group, place)      pays, takes or gives up the place, carries the material along
 *   proposeHq(ctx, group, place)   the protagonist asks his leader, who answers at once
 *   reviewHq(ctx, group)           what a leader who is not the protagonist does by himself, once a month
 *   checkRent(ctx, group)          month end, after the finances: a warning, or the place is lost
 */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { shift, shiftMorale } from '@/sim/club/stats';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { moveCash } from '@/sim/economy/ledger';
import { withdrawPlaceOffers } from '@/sim/events/engine';
import { clamp, lot } from '@/sim/football/math';
import { searchAtTheDoor } from '@/sim/law/homeSearch';
import { ATTRIBUTE_MAX } from '@/sim/members/growth';
import { fullName } from '@/sim/members/people';
import { followStock } from '@/sim/support/carried';
import { biggerPlace, cheaperPlace, moveCost, owedLimit, placeKey, placeOf, placeRank, proposalOdds, rentOf, type Place } from './hq';
import { hqNews, placeName, tellHq, thePlaceName } from './hqMessages';
import { fitStock, moveIntoHq } from './inventory';
import { groupLeaderId, protagonistGroupId } from './queries';
import { newHq, type Group } from './types';

/**
 * Changes the place and carries the material along: up to a bigger one also what was in the homes, as much
 * as fits. Returns the units that had to go home, and whether a search at the door kept the rest there.
 */
function settle(ctx: SimContext, group: Group, place: Place): { sentHome: number; stuck: boolean } {
  const { world, data } = ctx;
  const up = placeRank(place) > placeRank(placeOf(group));
  const ours = protagonistGroupId(world) === group.id;
  group.hq = place && newHq(place);
  group.hqChangedOn = world.date;
  group.hqRefusedOn = null;
  // The police are at the door of who keeps it: nothing leaves the homes now.
  const stuck = ours && searchAtTheDoor(world);
  if (up && !stuck) moveIntoHq(data, group);
  const sentHome = fitStock(data, group);
  if (ours) {
    followStock(world, data, group);
    withdrawPlaceOffers(world, data);
  }
  return { sentHome, stuck };
}

/** The caller has checked hqBlock() and tells the cash that moved (withCashNotice), as event choices already do. */
export function moveHq(ctx: SimContext, group: Group, place: Place): void {
  const { world, data } = ctx;
  const from = placeOf(group);
  const cost = moveCost(data, group, place);
  moveCash(world, data, group, 'rent', -cost);
  const { sentHome, stuck } = settle(ctx, group, place);
  const what = !place ? 'left' : from ? 'changed' : 'taken';
  const body = what === 'changed' && sentHome > 0 ? 'bodyHome' : what === 'taken' && stuck ? 'bodySearch' : 'body';
  const params = { place: placeName(place), old: thePlaceName(from), rent: rentOf(data, place) };
  tellHq(ctx, group, what, { ...params, cost: Math.round(cost) }, { body });
  hqNews(ctx, group, what, params);
}

export function proposeHq(ctx: SimContext, group: Group, place: Place): void {
  const { world, data } = ctx;
  const luck = lot(world.seed, world.date, lotKey('hq', 'proposal'), group.id, placeKey(place));
  if (luck < proposalOdds(world, data, group, place)) return moveHq(ctx, group, place);
  group.hqRefusedOn = world.date;
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (!leader) return;
  const from = placeOf(group);
  const params = { place: placeName(place), old: thePlaceName(from), leader: fullName(leader) };
  const body = place && placeRank(place) < placeRank(from) ? 'bodySmaller' : 'body';
  tellHq(ctx, group, place ? 'refused' : 'refusedNone', params, { body, people: [leader] });
}

/** Where a leader who is not the protagonist moves this month, undefined = he stays. */
function leaderMove({ world, data }: SimContext, group: Group): Place | undefined {
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (!leader || leader.id === world.protagonistId) return undefined;
  const luck = lot(world.seed, world.date, lotKey('hq', 'review'), group.id);
  const down = cheaperPlace(data, group);
  if (down !== undefined) return luck < leader.attributes.organization / ATTRIBUTE_MAX ? down : undefined;
  // A bigger place is for the hq-manager to ask for: when he is the protagonist, his leader waits.
  if (group.roles[ROLE.hqManager]?.includes(world.protagonistId) || luck >= data.balance.hq.npc.growChance) return undefined;
  return biggerPlace(world, data, group) ?? undefined;
}

export function reviewHq(ctx: SimContext, group: Group): void {
  const place = leaderMove(ctx, group);
  if (place !== undefined) withCashNotice(ctx, null, () => moveHq(ctx, group, place));
}

function evict(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { respect, cohesion, morale, leaderRespect } = data.balance.hq.evicted;
  const params = { old: thePlaceName(placeOf(group)), owed: Math.round(group.hq?.owed ?? 0) };
  settle(ctx, group, null);
  shift(group, { respect, cohesion });
  shiftMorale(world, group, morale);
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (leader) leader.status.respect = clamp(leader.status.respect + leaderRespect, 0, 100);
  tellHq(ctx, group, 'evicted', params, { important: true });
  hqNews(ctx, group, 'evicted', params);
}

export function checkRent(ctx: SimContext, group: Group): void {
  const { data } = ctx;
  if (!group.hq || group.hq.owed <= 0) return;
  const limit = owedLimit(data, group.hq.level);
  if (group.hq.owed >= limit) return evict(ctx, group);
  const params = { old: thePlaceName(group.hq.level), owed: Math.round(group.hq.owed), limit, rent: rentOf(data, group.hq.level) };
  tellHq(ctx, group, 'late', params, { important: true });
}
