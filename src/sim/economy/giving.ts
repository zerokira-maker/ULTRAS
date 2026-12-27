/**
 * What the protagonist gives to his group out of his pocket (sez. 9.3, 21): to the cash or to the legal fund. Numbers
 * and limits: balance purse.json `give`. Used by the command (purseCommands.ts) and by events (effect `give`).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { GiveTo } from '@/data/schemas/purseBalance';
import { clamp, round1 } from '@/sim/football/math';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { moveCash, moveLegalFund } from './ledger';
import { movedThisMonth, movePurse } from './purse';

export const GIVE_ERRORS = ['notMember', 'noMoney', 'monthMax', 'badAmount'] as const;
export type GiveError = (typeof GIVE_ERRORS)[number];
export const giveErrorKey = (e: GiveError): string => `error.purse.${e}`;

/** Of which he is a member: who only frequents one gives in its collections. */
export const ownGroup = (world: World): Group | null => world.groups[getProtagonist(world).groupId ?? ''] ?? null;

/** What he can still give this month. */
export const leftToGive = (world: World, data: GameData): number =>
  Math.max(0, round1(data.balance.purse.give.monthMax + movedThisMonth(world, 'given')));

export function giveBlock(world: World, data: GameData, amount: number): GiveError | null {
  if (!ownGroup(world)) return 'notMember';
  if (leftToGive(world, data) < amount) return 'monthMax';
  return getProtagonist(world).personalMoney < amount ? 'noMoney' : null;
}

/** At most what he has: returns what the group got. The gain is the same whoever asked him, and however small the pieces. */
export function give(world: World, data: GameData, to: GiveTo, amount: number): number {
  const group = ownGroup(world);
  if (!group) return 0;
  const before = -movedThisMonth(world, 'given');
  const given = -movePurse(world, data, 'given', -amount);
  // From the total of the month: rounding every piece would make small ones worth more.
  const worth = (per100: number): number => round1((per100 * (before + given)) / 100) - round1((per100 * before) / 100);
  if (to === 'treasury') moveCash(world, data, group, 'given', given);
  else moveLegalFund(world, data, group, 'given', given);
  const p = getProtagonist(world);
  const { respect, leader } = data.balance.purse.give.per100;
  p.status.respect = round1(clamp(p.status.respect + worth(respect), 0, 100));
  const leaderId = groupLeaderId(group);
  if (leaderId && leaderId !== p.id && given > 0) changeRelation(world, p.id, leaderId, worth(leader));
  return given;
}
