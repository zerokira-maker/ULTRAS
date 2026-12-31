/**
 * The character of a trip (sez. 17): how one travels is not only a matter of money.
 *
 *   travelMark(data, kind, km)    how tired one gets there and how much together one arrives
 *   wayOut / wayBack              keys of the lines that tell the journey (trips.way.*)
 *   settleWay                     what the way leaves to the group once back home
 *
 * Numbers: balance trips.transports[kind].{tiring, bond, together} and trips.journey.mood.
 * No draws: means, distance, relations and result decide.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';
import type { Group } from '@/sim/group/types';
import type { Transport, TripPlan } from './types';

export type Tiredness = 'fresh' | 'worn' | 'spent';
export type Reach = 'near' | 'mid' | 'far';

export interface TravelMark {
  /** Points of morale and cohesion on arrival (they weigh in a clash). */
  morale: number;
  cohesion: number;
  tiredness: Tiredness;
}

export function reachOf(data: GameData, km: number): Reach {
  const { near, far } = data.balance.trips.journey.mood;
  return km < near ? 'near' : km < far ? 'mid' : 'far';
}

export function travelMark(data: GameData, kind: Transport, km: number): TravelMark {
  const t = data.balance.trips.transports[kind];
  const cfg = data.balance.trips.journey.mood;
  const tired = Math.min(cfg.maxTired, (t.tiring * km) / 100);
  return {
    morale: -round1(tired),
    cohesion: t.bond,
    tiredness: tired >= cfg.spent ? 'spent' : tired >= cfg.worn ? 'worn' : 'fresh',
  };
}

export function wayOut(data: GameData, kind: Transport, km: number): string {
  return `$t(trips.way.out.${kind}.${reachOf(data, km)})`;
}

const resultOf = (world: World, match: Match): 'won' | 'drawn' | 'lost' => {
  const r = match.result;
  if (!r || r.home === r.away) return 'drawn';
  return r.home > r.away === (match.home === world.followedClubId) ? 'won' : 'lost';
};

export function wayBack(world: World, data: GameData, match: Match, km: number): string {
  return `$t(trips.way.back.${resultOf(world, match)}.${reachOf(data, km)})`;
}

/** Hours together, and the result on the way home: a win far away is worth more, so is a defeat. */
export function settleWay(world: World, data: GameData, group: Group, travel: TripPlan, match: Match): void {
  if (!travel.transport) return;
  const cfg = data.balance.trips.journey.mood;
  const far = clamp(travel.km / cfg.far, 0, cfg.maxReach);
  const { bond } = data.balance.trips.transports[travel.transport];
  group.stats.cohesion = round1(clamp(group.stats.cohesion + bond * cfg.bondHome * far, 0, 100));
  const delta = cfg[resultOf(world, match)] * far;
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m) m.status.morale = round1(clamp(m.status.morale + delta, 0, 100));
  }
}
