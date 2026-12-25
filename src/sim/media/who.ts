/** Who runs the page of our group and who speaks for it, and why somebody cannot (error.media.<key>). Pure reads. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { findRoleHolder, groupRunBy } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';

export const MEDIA_ERRORS = [
  'notMember',
  'role',
  'postPause',
  'topicPause',
  'topicClosed',
  'statementPause',
  'noOccasion',
  'answered',
  'clubPause',
  'noCrisis',
] as const;
export type MediaError = (typeof MEDIA_ERRORS)[number];
export const mediaErrorKey = (e: MediaError): string => `error.media.${e}`;

const SPEAKERS = [ROLE.communicationsHead, ROLE.viceLeader];
const MANAGERS = [ROLE.socialMediaManager, ...SPEAKERS];

/** The group whose page the protagonist can post on, or why he cannot. */
export const managedGroup = (world: World, data: GameData): Group | MediaError =>
  groupRunBy(world, data, MANAGERS);

/** The group he issues statements for, or why he does not. */
export const spokenGroup = (world: World, data: GameData): Group | MediaError =>
  groupRunBy(world, data, SPEAKERS);

const isFor = (who: Group | MediaError, group: Group): boolean =>
  typeof who !== 'string' && who.id === group.id;
export const protagonistManages = (world: World, data: GameData, group: Group): boolean =>
  isFor(managedGroup(world, data), group);
export const protagonistSpeaks = (world: World, data: GameData, group: Group): boolean =>
  isFor(spokenGroup(world, data), group);

/** First in charge of the page: who posts when nobody tells him to. */
export function pageRunner(group: Group): string | null {
  return findRoleHolder(group, [ROLE.socialMediaManager, ROLE.communicationsHead, ROLE.groupLeader]);
}

/** Whose words the media report: the protagonist when he can speak, else the head of communication or the leader. */
export function voiceOf(world: World, data: GameData, group: Group): string | null {
  if (protagonistSpeaks(world, data, group)) return world.protagonistId;
  return findRoleHolder(group, [ROLE.communicationsHead, ROLE.groupLeader]);
}

/** Neutral value and top of an attribute. */
export const AVERAGE = 10;
export const TOP = 20;

/** How much better than the average somebody communicates: -0.9..1, 0 for the average and for nobody. */
export function eloquence(world: World, memberId: string | null): number {
  const a = world.members[memberId ?? '']?.attributes;
  return a ? (a.communication - AVERAGE) / AVERAGE : 0;
}
