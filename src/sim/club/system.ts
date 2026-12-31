/**
 * Club system (sez. 15). Order: football -> support -> CLUB -> members...: the results and the
 * settlement of the matchday come first, the other systems read what the club has decided.
 *   init         bus: the coach of our club was sacked
 *   onDayStart   answer of the club, campaign left alone, closed sector, NPC leader (protest, choreography)
 *   onWeekEnd    pressure fades, the NPC leader may stop (the coach is judged by football)
 *   onMonthEnd   price of a campaign, president under pressure, NPC leader, the club with the other groups
 *   onSeasonEnd  agreements end, presidents and SLO change, then the campaign ends, old sanctions are forgotten
 */
import type { SimSystem } from '@/core/system';
import { clubState } from '@/sim/football/state';
import { leaderChoreography } from '@/sim/support/leaderPlan';
import { othersPrepare } from '@/sim/support/othersPlan';
import { endAgreements, seasonStart } from './agreements';
import { closeCampaign, decayPressure, payCampaign, settleCampaign } from './campaign';
import { settleClosure } from './closure';
import { npcDay, npcMonth, npcWeek } from './npc';
import { driftOthers } from './others';
import { ourCoachGone, pressPresident, seasonTurnover } from './people';
import { settleRequest } from './requests';
import { clubAffairs } from './state';

export const clubSystem: SimSystem = {
  id: 'club',

  init(ctx) {
    ctx.bus.on('football:coachSacked', ({ clubId, oldName }) => {
      if (clubId === ctx.world.followedClubId) ourCoachGone(ctx, oldName);
    });
  },

  onDayStart(ctx) {
    clubAffairs(ctx.world, ctx.data);
    settleRequest(ctx);
    settleCampaign(ctx);
    settleClosure(ctx);
    npcDay(ctx);
    leaderChoreography(ctx);
    othersPrepare(ctx);
  },

  onWeekEnd(ctx) {
    decayPressure(ctx.world, ctx.data);
    npcWeek(ctx);
  },

  onMonthEnd(ctx) {
    payCampaign(ctx.world, ctx.data);
    pressPresident(ctx);
    npcMonth(ctx);
    driftOthers(ctx.world, ctx.data);
  },

  onSeasonEnd(ctx) {
    const { world, data } = ctx;
    endAgreements(world);
    // Football has judged the coaches: with the presidents, the last chances of a campaign.
    seasonTurnover(ctx);
    closeCampaign(ctx);
    const oldest = seasonStart(world, data, world.season + 1 - data.balance.club.keep.sanctionSeasons);
    const club = clubState(world, world.followedClubId);
    club.sanctions = club.sanctions.filter((s) => s.date >= oldest);
  },
};
