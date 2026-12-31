/**
 * Our group when the protagonist does not lead it: its leader puts a choreography in the plan of a
 * home match (balance economy.spending). From there on it is a choreography like any other
 * (outcome, support index, cost at kick-off). The model is the protest of sim/club/npc.ts.
 */
import { diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { World } from '@/core/world';
import { ROLE } from '@/data/schemas/content';
import { materialCost, prepDays } from '@/sim/club/agreements';
import { homeSchedule, sectorClosed } from '@/sim/club/sector';
import { pickChoreography, wantsChoreography, type ChoreographyPick } from '@/sim/economy/spending';
import { clubDef } from '@/sim/football/defs';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { groupLeaderId, protagonistLeads } from '@/sim/group/queries';
import { fullName, getProtagonist } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { canEditPart } from './plan';
import { planOf, plannerGroup } from './planBase';

const MSG = ['inbox', 'matchday', 'leaderChoreography'].join('.');

/** A choreography, of anybody's choice, is already planned in the month of this match. */
function monthTaken(world: World, match: Match): boolean {
  const month = match.date.slice(0, 7);
  return Object.values(world.matchdayPlans).some(
    (p) => p.choreographyId && findMatch(world, p.matchId)?.match.date.slice(0, 7) === month,
  );
}

function tell(ctx: SimContext, match: Match, leader: Member, { def, cost }: ChoreographyPick): void {
  const name = fullName(leader);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${canEditPart(ctx, 'choreography', match.id) ? 'bodyOpen' : 'body'}`),
    params: {
      leader: name,
      opponent: clubDef(ctx.data, match.away).name,
      choreography: `$t(choreography.${def.id}.name)`,
      cost,
    },
    people: [{ id: leader.id, name }],
  });
}

/** Day start, after the club: closed sectors and protests of today are known. */
export function leaderChoreography(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = plannerGroup(world);
  const leader = world.members[(group && groupLeaderId(group)) ?? ''];
  if (!group || !leader || protagonistLeads(world, data, group.id)) return;
  // The head of choreographies does it himself.
  if (getProtagonist(world).roles.includes(ROLE.choreoHead)) return;
  for (const match of homeSchedule(world)) {
    if (match.result || match.date < world.date) continue;
    const left = diffDays(world.date, match.date);
    if (left > data.balance.matchday.plan.horizonDays) break;
    if (sectorClosed(world, match) || !wantsChoreography(world, data, match.id, group)) continue;
    const plan = world.matchdayPlans[match.id];
    // Once a match: never over what the protagonist sets, takes away or has been left to see to.
    if (plan && (plan.choreographyId || plan.choreographyBy || plan.asked?.choreography || plan.protest || plan.prematch))
      continue;
    if (monthTaken(world, match)) continue;
    const pick = pickChoreography(
      world,
      data,
      match.id,
      group,
      (def) => Math.round(materialCost(world, data, def.cost)),
      (def) => prepDays(world, data, def.prepDays) <= left,
    );
    if (!pick) continue;
    const target = planOf(world, match.id);
    target.choreographyId = pick.def.id;
    target.choreographySetOn = world.date;
    target.choreographyBy = leader.id;
    tell(ctx, match, leader, pick);
  }
}
