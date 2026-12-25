/** Who decides on trials, legal fund and security of our group, and why somebody cannot (error.law.<key>). Pure reads. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { findRoleHolder, groupRunBy } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';

export const LAW_ERRORS = [
  'notMember',
  'role',
  'noTrial',
  'notWorse',
  'tooLate',
  'noMoney',
  'checkOpen',
  'suspectOpen',
  'checkPause',
  'feeding',
] as const;
export type LawError = (typeof LAW_ERRORS)[number];
export const lawErrorKey = (e: LawError): string => `error.law.${e}`;

const JUDGES = [ROLE.legalHead, ROLE.viceLeader];

/** The group the protagonist judges for (lawyers of the members, checks, suspects), or why he does not. */
export const judgedGroup = (world: World, data: GameData): Group | LawError =>
  groupRunBy(world, data, JUDGES);

/** The group whose legal fund he can fill from the treasury, or why he cannot. */
export const fundedGroup = (world: World, data: GameData): Group | LawError =>
  groupRunBy(world, data, [...JUDGES, ROLE.treasurer]);

export function protagonistJudges(world: World, data: GameData, group: Group): boolean {
  const judged = judgedGroup(world, data);
  return typeof judged !== 'string' && judged.id === group.id;
}

/** Who judges for the group: the protagonist when it is up to him, else the first in charge. */
export function judgeOf(world: World, data: GameData, group: Group): string | null {
  return protagonistJudges(world, data, group)
    ? world.protagonistId
    : findRoleHolder(group, [...JUDGES, ROLE.groupLeader]);
}

/** Who keeps the material stored at home, and answers for it. */
export const materialKeeper = (group: Group): string | null =>
  findRoleHolder(group, [ROLE.materialsKeeper, ROLE.groupLeader]);

export const fundBlock = (group: Group, amount: number): LawError | null =>
  group.treasury < amount ? 'noMoney' : null;
