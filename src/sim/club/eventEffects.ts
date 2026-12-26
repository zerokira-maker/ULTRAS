/** What the events of the club read and change (conditions and effects of schemas/events.ts). */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import { nextMatch, todaysMatch } from '@/sim/events/context';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { addClubRelation, clubRelation } from '@/sim/support/planBase';
import { agreementsOf, grantAgreement, withdrawAgreement } from './agreements';
import { activeCampaign, pushPressure } from './campaign';
import { attendClosure, chooseClosure } from './closure';
import { answerCampaignVote } from './npc';
import { recentSanctions } from './requests';
import { sectorClosed } from './sector';

type ClubCondition = Extract<Condition, { type: 'clubRelation' | 'clubAffairs' | 'sectorClosed' }>;
type ClubEffect = Extract<
  Effect,
  { type: 'clubRelation' | 'clubPressure' | 'clubAgreement' | 'closureChoice' | 'closureAttend' | 'campaignVote' }
>;

/** The group the protagonist belongs to or frequents. */
const ours = (world: World): Group | null => activeGroup(world, protagonistGroupId(world));

/** Our sector is closed for the next match: today's, before and after it is played. */
function closedNext(world: World, data: GameData): boolean {
  const match = todaysMatch(world, data) ?? nextMatch(world, data);
  return match !== null && sectorClosed(world, { id: match.matchId });
}

/** The coach was already there on the day of the last match: nobody asks the new one about the old defeats. */
function coachPlayed(world: World): boolean {
  const last = getProtagonist(world).career.lastMatch;
  const coach = world.clubs[world.followedClubId]?.coach;
  return !!last && !!coach && coach.appointedOn < last.date;
}

export function clubCondition(world: World, data: GameData, c: ClubCondition): boolean {
  const group = ours(world);
  switch (c.type) {
    case 'sectorClosed':
      return closedNext(world, data) === c.value;
    case 'clubRelation': {
      if (!group) return false;
      const value = clubRelation(world, group.id);
      return (c.min === undefined || value >= c.min) && (c.max === undefined || value <= c.max);
    }
    case 'clubAffairs': {
      const target = activeCampaign(world)?.target ?? 'none';
      const campaign = c.campaign === undefined || (c.campaign === 'any' ? target !== 'none' : c.campaign === target);
      const agreed = agreementsOf(world, group?.id).length > 0;
      return (
        campaign &&
        (c.agreement === undefined || agreed === c.agreement) &&
        (c.finedWithin === undefined || recentSanctions(world, c.finedWithin, 'fine') > 0) &&
        (c.coachPlayed === undefined || coachPlayed(world) === c.coachPlayed)
      );
    }
  }
}

export function applyClubEffect(ctx: SimContext, e: ClubEffect): void {
  const { world, data } = ctx;
  const group = ours(world);
  switch (e.type) {
    case 'clubRelation':
      if (group) addClubRelation(world, group.id, e.delta);
      return;
    case 'clubPressure': {
      const c = activeCampaign(world);
      if (c) pushPressure(c, e.delta);
      return;
    }
    case 'clubAgreement': {
      if (!group) return;
      const last = agreementsOf(world, group.id).findLast((a) => e.kind === undefined || a.kind === e.kind);
      // The event itself says that it was granted.
      if (e.op === 'grant' && e.kind) grantAgreement(world, data, group.id, e.kind);
      else if (e.op === 'withdraw' && last) withdrawAgreement(ctx, last);
      return;
    }
    case 'closureChoice':
      chooseClosure(ctx, e.choice);
      return;
    case 'closureAttend':
      attendClosure(world, e.attend);
      return;
    case 'campaignVote':
      answerCampaignVote(ctx, e.vote);
      return;
  }
}
