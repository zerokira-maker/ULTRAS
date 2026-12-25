/** Who deals with the club for our curva, and why somebody cannot (error.club.<key>). Pure reads. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { activeGroup, protagonistLeads } from '@/sim/rivals/ties';

export const CLUB_ERRORS = [
  'notMember',
  'role',
  'waiting',
  'active',
  'pause',
  'rest',
  'presidentCampaign',
  'notNeeded',
  'talkPause',
  'leaderOnly',
  'campaignOn',
  'campaignPause',
  'tooEarly',
  'noCampaign',
  'picketPause',
  'matchToday',
  'noClosure',
  'closureLate',
] as const;
export type ClubError = (typeof CLUB_ERRORS)[number];
export const clubErrorKey = (e: ClubError): string => `error.club.${e}`;

/** Our group: the protagonist's (member or frequented), else the one that leads the curva. */
export function clubGroup(world: World): Group | null {
  return (
    activeGroup(world, protagonistGroupId(world)) ??
    activeGroup(world, world.fanbases[world.followedClubId]?.hegemonGroupId)
  );
}

/** The group he speaks for with the SLO, or why he does not. */
export function speakerOf(world: World, data: GameData): Group | ClubError {
  const p = getProtagonist(world);
  const group = activeGroup(world, p.groupId);
  if (!group) return 'notMember';
  const speaks =
    protagonistLeads(world, data, group.id) ||
    p.roles.includes(ROLE.viceLeader) ||
    p.roles.includes(ROLE.institutionalRelationsHead);
  return speaks ? group : 'role';
}

/** The group he decides for (campaign, picket, closed sector), or why he does not. */
export function leaderOf(world: World, data: GameData): Group | ClubError {
  const group = activeGroup(world, getProtagonist(world).groupId);
  if (!group) return 'notMember';
  return protagonistLeads(world, data, group.id) ? group : 'leaderOnly';
}
