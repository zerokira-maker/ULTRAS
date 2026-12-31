/**
 * What the protagonist is good for in the group (sez. 9, balance powers.json). Three degrees, never by level alone:
 *
 *   in person   deedsOf()     what he does himself during the match
 *   directs     'direct'      done as he says; the board (boardLevel) directs every part of the match
 *   proposes    'ask'         whoever is in charge says yes or no (askChance)
 *
 *   rightOf(data, roles, power)            the rule for any set of roles (also used to explain them)
 *   partRight(world, data, part, matchId)  a part of the preparation of a match, with what he has already been told
 *   panelRight(world, data, action)        a command of the curva during the match
 *   ownerOf(world, power)                  who is in charge in his group, when it is not him
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { PanelAction } from '@/data/schemas/matchdayBalance';
import { DEEDS, type Deed, type MatchPart, type Power } from '@/data/schemas/powersBalance';
import { clamp } from '@/sim/football/math';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { memberLevel, roleHolders } from './roles';

export type Right = 'direct' | 'ask' | 'none';
/** granted: they left it to him for this match. refused: not this time. */
export type PartRight = Right | 'granted' | 'refused';

type Holder = Pick<Member, 'roles'>;

export function rightOf(data: GameData, who: Holder, power: Power): Right {
  const { boardLevel, askFromLevel } = data.balance.powers;
  const level = memberLevel(data, who);
  if (level >= boardLevel || who.roles.some((r) => power.direct.includes(r))) return 'direct';
  return level >= (power.askLevel ?? askFromLevel) || who.roles.some((r) => power.ask.includes(r))
    ? 'ask'
    : 'none';
}

export function partRight(world: World, data: GameData, part: MatchPart, matchId: string): PartRight {
  const right = rightOf(data, getProtagonist(world), data.balance.powers.match[part]);
  if (right !== 'ask') return right;
  const answer = world.matchdayPlans[matchId]?.asked?.[part];
  return answer === undefined ? 'ask' : answer ? 'granted' : 'refused';
}

export const canEdit = (right: PartRight): boolean => right === 'direct' || right === 'granted';

export const panelRight = (world: World, data: GameData, action: PanelAction): Right =>
  rightOf(data, getProtagonist(world), data.balance.powers.panel[action]);

export function deedsOf(data: GameData, who: Holder): Deed[] {
  const level = memberLevel(data, who);
  const { deeds } = data.balance.powers;
  return DEEDS.filter(
    (d) => level >= (deeds[d].level ?? Infinity) || who.roles.some((r) => deeds[d].roles.includes(r)),
  );
}

/** Who says yes or no to him: the first in charge, else the vice leader or the leader. */
export function ownerOf(world: World, power: Power): { id: string; roleId: string } | null {
  const group = activeGroup(world, protagonistGroupId(world));
  if (!group) return null;
  for (const roleId of [...power.direct, ROLE.groupLeader, ROLE.viceLeader]) {
    const id = roleHolders(group, roleId).find((x) => x !== world.protagonistId);
    if (id) return { id, roleId };
  }
  return null;
}

export function askChance(world: World, data: GameData, power: Power): number {
  const { base, relation, respect, min, max } = data.balance.powers.ask;
  const owner = ownerOf(world, power);
  const trust = owner ? getRelation(world, owner.id, world.protagonistId) / 100 : 0;
  return clamp(base + relation * trust + respect * (getProtagonist(world).status.respect / 100), min, max);
}
