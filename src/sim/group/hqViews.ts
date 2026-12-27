/**
 * View model of the place of our group (sez. 12): what it has, what every other place would give and
 * cost, and whether the protagonist can take it or only ask for it. Read-only, rules in hq.ts.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { HQ_LEVELS, type HqLevel } from '@/data/schemas/hqBalance';
import { groupSize } from '@/sim/economy/groupFinance';
import {
  capacityOf,
  hqAuthority,
  hqBlock,
  hqErrorKey,
  moveCost,
  owedLimit,
  placeKey,
  placeOf,
  proposalOdds,
  rentOf,
  steadyBalance,
  type Place,
} from './hq';
import { boxesAt } from '@/sim/economy/merch';
import { unitsInHq } from './inventory';
import type { Group } from './types';

const PLACES: readonly Place[] = [...[...HQ_LEVELS].reverse(), null];

export type HqChance = 'likely' | 'uncertain' | 'unlikely';

export interface HqPlaceView {
  place: HqLevel | 'none';
  current: boolean;
  rent: number;
  /** Units of material. */
  capacity: number;
  /** Percent of the days of a choreography it saves. */
  daysSaved: number;
  /** Points on the cohesion the group tends to. */
  meetingRoom: number;
  /** Mean euro a month: from the bar, and of all the fixed lines with this place. */
  bar: number;
  balance: number;
  /** Euro to move there. */
  cost: number;
  /** Only for who has to ask: how likely the leader is to agree. */
  chance: HqChance | null;
  blockedKey: string | null;
}

export interface HqView {
  place: HqLevel | 'none';
  rent: number;
  owed: number;
  /** Owed rent at which the place is lost. */
  limit: number;
  used: number;
  /** Boxes of merchandise among them, and those kept at the members' homes: they give way to the material. */
  boxes: number;
  boxesHome: number;
  capacity: number;
  /** He decides (leader), asks (manager) or watches (null). */
  access: 'leader' | 'manager' | null;
  /** From the biggest to none. */
  places: HqPlaceView[];
}

function chanceOf(world: World, data: GameData, group: Group, place: Place): HqChance {
  const { likely, unlikely } = data.balance.hq.proposal;
  const p = proposalOdds(world, data, group, place);
  return p >= likely ? 'likely' : p < unlikely ? 'unlikely' : 'uncertain';
}

export function getHqView(world: World, data: GameData, group: Group): HqView {
  const { hq: cfg, economy } = data.balance;
  const authority = hqAuthority(world, data);
  const access = typeof authority === 'string' ? null : authority.alone ? 'leader' : 'manager';
  const today = placeOf(group);
  const placeView = (place: Place): HqPlaceView => {
    const key = placeKey(place);
    const current = place === today;
    const blocked = access && !current ? hqBlock(world, data, group, place, access === 'leader') : null;
    return {
      place: key,
      current,
      rent: rentOf(data, place),
      capacity: capacityOf(data, place),
      daysSaved: Math.round((1 - cfg.workshop[key]) * 100),
      meetingRoom: cfg.meetingRoom[key],
      bar: Math.round(economy.group.bar[key] * groupSize(group)),
      balance: Math.round(steadyBalance(data, group, place)),
      cost: Math.round(moveCost(data, group, place)),
      chance: access === 'manager' && !current && !blocked ? chanceOf(world, data, group, place) : null,
      blockedKey: blocked && hqErrorKey(blocked),
    };
  };
  const boxes = boxesAt(data, group);
  return {
    place: placeKey(today),
    rent: rentOf(data, today),
    owed: Math.round(group.hq?.owed ?? 0),
    limit: owedLimit(data, today),
    used: unitsInHq(group) + boxes.hq,
    boxes: boxes.hq,
    boxesHome: boxes.home,
    capacity: capacityOf(data, today),
    access,
    places: PLACES.map(placeView),
  };
}
