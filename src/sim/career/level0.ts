/**
 * Level 0 (sez. 9.1): the protagonist controls only himself. Actions (commands):
 * season ticket, where to stand, which matches to attend, visits to the hub.
 * The level 0 ladder is automatic (refreshLadder), never by candidacy:
 *   occasional-fan -> season-ticket-holder (valid season ticket)
 *   -> curva-fan (career.level0.curvaFanMinCurvaMatches matches in curva this season)
 *   -> sympathizer (curva-fan + sympathizerMinHubVisits hub visits + relation with
 *      the best contact >= sympathizerMinContactRelation)
 * The ladder only raises the role (except an expired season ticket, at season end).
 * From sympathizer the protagonist applies for card-holder (promotion.ts).
 */
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { movePurse } from '@/sim/economy/purse';
import { goalPeople } from '@/sim/goals/people';
import { affiliatedGroup } from '@/sim/events/context';
import { findMatch, tierOfClub } from '@/sim/football/state';
import { bestContact } from '@/sim/group/queries';
import { practice } from '@/sim/members/growth';
import { canPay, getProtagonist } from '@/sim/members/people';
import { changeRelation, getRelation } from '@/sim/members/relations';
import type { AttributeKey } from '@/data/schemas/people';
import { followedCurvaGroupIds } from '@/sim/curva/queries';
import { EXPELLED_FLAG_PREFIX, grantProtagonistRole } from './promotion';
import { memberLevel } from './roles';

const LADDER = [ROLE.occasionalFan, ROLE.seasonTicketHolder, ROLE.curvaFan, ROLE.sympathizer] as const;

function ladderRank(roles: string[]): number {
  return roles.reduce((max, r) => Math.max(max, LADDER.indexOf(r as (typeof LADDER)[number])), 0);
}

/** Highest level 0 role the protagonist currently qualifies for. */
export function ladderTarget(world: World, data: GameData): string {
  const p = getProtagonist(world);
  const cfg = data.balance.career.level0;
  const curva = p.career.curvaMatchesSeason >= cfg.curvaFanMinCurvaMatches;
  if (curva) {
    const group = affiliatedGroup(world);
    const contact = group ? bestContact(world, group, p.id) : null;
    const rel = contact ? getRelation(world, p.id, contact) : -100;
    if (p.career.hubVisits.career >= cfg.sympathizerMinHubVisits && rel >= cfg.sympathizerMinContactRelation)
      return ROLE.sympathizer;
    return ROLE.curvaFan;
  }
  return p.career.seasonTicketSeason === world.season ? ROLE.seasonTicketHolder : ROLE.occasionalFan;
}

/** Raises the level 0 role when earned. Returns true if it changed. */
export function refreshLadder(ctx: SimContext): boolean {
  const p = getProtagonist(ctx.world);
  if (memberLevel(ctx.data, p) >= 1) return false;
  const target = ladderTarget(ctx.world, ctx.data);
  if (LADDER.indexOf(target as (typeof LADDER)[number]) <= ladderRank(p.roles)) return false;
  return grantProtagonistRole(ctx, target, 'ladder');
}

/* ---------------------------------------------------------------- actions */

/** Season covered by a ticket bought today: months before the season start buy the next one. */
export function seasonTicketTarget(world: World, data: GameData): number {
  const { seasonStart } = data.balance.time;
  return Number(world.date.slice(5, 7)) < seasonStart.month ? world.season + 1 : world.season;
}

export function seasonTicketPrice(world: World, data: GameData): number {
  const prices = data.balance.career.seasonTicket.priceByTier;
  const tier = tierOfClub(world, data, world.followedClubId);
  return prices[tier - 1] ?? prices[prices.length - 1] ?? 0;
}

export function buySeasonTicket(ctx: SimContext): CommandResult {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const cfg = data.balance.career.seasonTicket;
  if (!cfg.months.includes(Number(world.date.slice(5, 7))))
    return { ok: false, errorKey: 'error.career.seasonTicketClosed' };
  const target = seasonTicketTarget(world, data);
  if (p.career.seasonTicketSeason === target)
    return { ok: false, errorKey: 'error.career.seasonTicketOwned' };
  const price = seasonTicketPrice(world, data);
  if (p.personalMoney < price) return { ok: false, errorKey: 'error.career.money' };
  movePurse(world, data, 'seasonTicket', -price);
  p.career.seasonTicketSeason = target;
  refreshLadder(ctx);
  return { ok: true };
}

export function setStandPosition(ctx: SimContext, position: string): CommandResult {
  if (!(position in ctx.data.balance.career.standPositions))
    return { ok: false, errorKey: 'error.career.unknownPosition' };
  getProtagonist(ctx.world).career.standPosition = position;
  return { ok: true };
}

export function planMatch(ctx: SimContext, matchId: string, attend: boolean): CommandResult {
  const { world } = ctx;
  const loc = findMatch(world, matchId);
  const m = loc?.match;
  if (!m || (m.home !== world.followedClubId && m.away !== world.followedClubId))
    return { ok: false, errorKey: 'error.career.unknownMatch' };
  if (m.result !== null || m.date < world.date) return { ok: false, errorKey: 'error.career.matchPlayed' };
  getProtagonist(world).career.matchPlan[matchId] = attend;
  return { ok: true };
}

/** One visit per day: relation with 1-3 members met, sociability practice. */
export function visitHub(ctx: SimContext): CommandResult {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const cfg = data.balance.career.hub;
  const group = affiliatedGroup(world);
  if (!group || !group.hq) return { ok: false, errorKey: 'error.career.noHub' };
  if (p.career.hubVisits.lastOn === world.date) return { ok: false, errorKey: 'error.career.hubVisited' };
  if (!canPay(p, cfg.cost)) return { ok: false, errorKey: 'error.career.money' };
  movePurse(world, data, 'hub', -cfg.cost);
  p.career.hubVisits.season += 1;
  p.career.hubVisits.career += 1;
  p.career.hubVisits.lastOn = world.date;
  const others = group.memberIds.filter((id) => id !== p.id);
  const drawn = ctx.rng.shuffle(others).slice(0, ctx.rng.int(cfg.membersMet.min, cfg.membersMet.max));
  // Who one of his goals is about, he goes and looks for: in the place of the last ones he would have met.
  const sought = goalPeople(world).filter((id) => others.includes(id));
  const met = [...sought, ...drawn.filter((id) => !sought.includes(id))].slice(0, Math.max(drawn.length, sought.length));
  for (const id of met)
    changeRelation(world, p.id, id, ctx.rng.range(cfg.relationGain.min, cfg.relationGain.max));
  for (const [key, xp] of Object.entries(cfg.practice)) practice(data, p, key as AttributeKey, xp ?? 0);
  refreshLadder(ctx);
  return { ok: true };
}

/**
 * Decision B (M3): until he is a card-holder (level 0) the protagonist frequents
 * one group of the followed curva (career.affiliatedGroupId, the hegemon at the
 * start) and can move to another one. A sympathizer goes back to curva-fan and
 * starts his hub visits again: the new group does not know him yet.
 * Errors: error.career.alreadyMember, error.career.unknownGroup, error.career.sameGroup, error.career.expelled.
 */
export function switchAffiliatedGroup(ctx: SimContext, groupId: string): CommandResult {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  if (memberLevel(data, p) >= 1 || p.groupId !== null)
    return { ok: false, errorKey: 'error.career.alreadyMember' };
  if (!followedCurvaGroupIds(world).includes(groupId))
    return { ok: false, errorKey: 'error.career.unknownGroup' };
  if (p.career.affiliatedGroupId === groupId) return { ok: false, errorKey: 'error.career.sameGroup' };
  if (world.flags[EXPELLED_FLAG_PREFIX + groupId] !== undefined)
    return { ok: false, errorKey: 'error.career.expelled' };
  p.career.affiliatedGroupId = groupId;
  p.career.hubVisits.career = 0;
  p.career.hubVisits.season = 0;
  p.career.applications = [];
  if (p.roles.includes(ROLE.sympathizer)) grantProtagonistRole(ctx, ROLE.curvaFan, 'ladder');
  return { ok: true };
}
