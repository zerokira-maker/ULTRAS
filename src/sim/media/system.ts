/**
 * Media system (sez. 23). Order: ... law -> economy -> MEDIA -> career -> events: clashes, sanctions
 * and prescriptions of the day are known, the events of the day read the page as it is now.
 *   onDayStart   pages of new and dead groups, a crisis that dies down, first day in charge, NPC statements
 *   onWeekEnd    NPC post, wear of a crisis, followers
 *   onMonthEnd   history of the followers
 * News get outlet and tone where they are written (news.ts), whatever the system.
 */
import type { SimContext, SimSystem } from '@/core/system';
import { settleCrisis, wearCrisis } from './crisis';
import { tellMember } from './messages';
import { npcPost, npcStatement } from './npc';
import { keepHistory, moveFollowers } from './social';
import { syncPages } from './state';
import { pageRunner, spokenGroup } from './who';
import { activeGroup } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';

/** Told once in a career. */
const VOICE_FLAG = 'media.voice';
const PAGE_FLAG = 'media.page';

function tellInCharge(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = activeGroup(world, getProtagonist(world).groupId);
  if (!group) return;
  const once = (flag: string, name: string, holds: boolean): void => {
    if (!holds || world.flags[flag] !== undefined) return;
    world.flags[flag] = 1;
    tellMember(ctx, group, name);
  };
  once(VOICE_FLAG, 'voice', typeof spokenGroup(world, data) !== 'string');
  once(PAGE_FLAG, 'page', pageRunner(group) === world.protagonistId);
}

export const mediaSystem: SimSystem = {
  id: 'media',

  onDayStart(ctx) {
    syncPages(ctx.world, ctx.data);
    settleCrisis(ctx);
    tellInCharge(ctx);
    npcStatement(ctx);
  },

  onWeekEnd(ctx) {
    npcPost(ctx);
    wearCrisis(ctx.world, ctx.data);
    moveFollowers(ctx);
  },

  onMonthEnd(ctx) {
    keepHistory(ctx.world, ctx.data);
  },
};
