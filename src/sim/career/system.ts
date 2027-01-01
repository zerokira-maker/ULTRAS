/**
 * Career system (sez. 9). Runs after football/members/group/curva/ideology/economy
 * and before events (systemOrder.ts).
 *   onDayStart   vote of no confidence he has called; random task assignment; physical condition
 *   onDayEnd     followed-club match (attendance, lastMatch), due tasks
 *   onWeekEnd    role applications (votes for levels 3-5), weekly duty practice, partner
 *   onMonthEnd   respect over the threshold fades; salary and living costs, job standing, availability; partner; misconduct decay,
 *                demotion/expulsion review, expired and new NPC proposals
 *   onSeasonEnd  season counters, aging (+1 year), expired season ticket
 */
import type { SimContext, SimSystem } from '@/core/system';
import { ATTRIBUTE_KEYS, type AttributeKey } from '@/data/schemas/people';
import { ROLE } from '@/data/schemas/content';
import { approach } from '@/sim/group/standing';
import { practice } from '@/sim/members/growth';
import { getProtagonist, isInjured } from '@/sim/members/people';
import { processFollowedMatch } from './attendance';
import { processMonthlyJob } from './job';
import { advanceMotion } from './motion';
import { evaluateApplications, grantProtagonistRole } from './promotion';
import { highestFirst, memberLevel, primaryRole, roleDef } from './roles';
import { cancelTasksOfLeader, maybeAssignTask, resolveDueTasks } from './tasks';
import { decayMisconduct, reviewProtagonist } from './discipline';
import { considerProposals, expireProposals } from './proposals';
import { listenForTrouble, monthForTwo, weekForTwo } from './partner';

/** Weekly xp to the visible key attributes of the primary role (level >= 1). */
function dutyPractice(ctx: SimContext): void {
  const p = getProtagonist(ctx.world);
  const role = primaryRole(p);
  if (!role || memberLevel(ctx.data, p) < 1) return;
  const xp = ctx.data.balance.career.growth.dutyPracticePerWeek;
  for (const key of roleDef(ctx.data, role).keyAttributes) {
    if ((ATTRIBUTE_KEYS as readonly string[]).includes(key)) practice(ctx.data, p, key as AttributeKey, xp);
  }
}

/** What tiring days have taken comes back by itself, a little a day. Not while he is hurt. */
function recoverCondition(ctx: SimContext): void {
  const p = getProtagonist(ctx.world);
  if (p.status.condition >= 100 || isInjured(p, ctx.world.date)) return;
  p.status.condition = Math.min(100, Math.round((p.status.condition + ctx.data.balance.career.conditionPerDay) * 100) / 100);
}

/** Great respect has to be kept up: what is over the threshold fades month by month (balance career.respectDrift). */
function fadeRespect(ctx: SimContext): void {
  const { status } = getProtagonist(ctx.world);
  const { above, rate } = ctx.data.balance.career.respectDrift;
  if (status.respect > above) status.respect = approach(status.respect, above, rate);
}

function seasonRollover(ctx: SimContext): void {
  const { world } = ctx;
  for (const m of Object.values(world.members)) {
    m.age += 1;
    m.attendance.season = { home: 0, away: 0 };
    if (m.groupId) m.yearsInGroup += 1;
  }
  const p = getProtagonist(world);
  p.career.curvaMatchesSeason = 0;
  p.career.hubVisits.season = 0;
  p.job.absences = 0;
  if (p.job.leave) p.job.leave.granted = 0;
  // Season ticket for the new season (world.season + 1) bought in June keeps the role.
  if (p.roles.includes(ROLE.seasonTicketHolder) && p.career.seasonTicketSeason !== world.season + 1) {
    grantProtagonistRole(ctx, ROLE.occasionalFan, 'ladder');
  }
}

export const careerSystem: SimSystem = {
  id: 'career',
  init(ctx) {
    listenForTrouble(ctx);
  },
  onDayStart(ctx) {
    // Games begun when the last office taken came first, whatever its level.
    const me = getProtagonist(ctx.world);
    if (me.roles.length > 1) me.roles = highestFirst(ctx.data, me.roles);
    advanceMotion(ctx);
    cancelTasksOfLeader(ctx);
    maybeAssignTask(ctx);
    recoverCondition(ctx);
  },
  onDayEnd(ctx) {
    processFollowedMatch(ctx);
    resolveDueTasks(ctx);
  },
  onWeekEnd(ctx) {
    evaluateApplications(ctx);
    dutyPractice(ctx);
    weekForTwo(ctx.data, getProtagonist(ctx.world));
  },
  onMonthEnd(ctx) {
    fadeRespect(ctx);
    processMonthlyJob(ctx, getProtagonist(ctx.world));
    monthForTwo(ctx.data, getProtagonist(ctx.world));
    decayMisconduct(ctx);
    reviewProtagonist(ctx);
    expireProposals(ctx);
    considerProposals(ctx);
  },
  onSeasonEnd(ctx) {
    seasonRollover(ctx);
  },
};
