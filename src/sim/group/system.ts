/**
 * Group system (sez. 8.2, 11, 12). Order: football -> members -> GROUP -> curva -> ideology...
 *   onDayStart   demands of the factions nobody answered (demands.ts)
 *   onMonthEnd   per active detailed group: drift of the standing (image, club relation,
 *                respect, reputation: standing.ts), factions (monthly, never daily), cohesion,
 *                split check, monthly fill of levels 1-2 (+ leader) vacancies, empty-group
 *                dissolution; July (balance group.recruitment.month): membership campaign;
 *                split offers expire; an NPC leader may help somebody outside the curva (solidarity.ts)
 *   onSeasonEnd  June: departures (retirement, historic figures, abandonments), assembly
 *                (leader confirmation, offices), dissolution of empty groups
 * The group treasury is only stored here (Group.treasury/legalFund): income and
 * expenses are the economy system's job (cassa base, Sonnet).
 */
import { month } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { fillVacancies, hasVacancyFor, releaseSeats } from '@/sim/career/appointments';
import { seasonDepartures } from '@/sim/members/life';
import { holdAssembly } from './assembly';
import { updateCohesion } from './cohesion';
import { registerGroupMessages } from './messages';
import { expireDemands, monthOfFactions, reactToClash } from './demands';
import { recomputeFactions } from './factions';
import { dissolveIfEmpty } from './membership';
import { activeGroups } from './queries';
import { runRecruitment } from './recruitment';
import { solidarityMonth } from './solidarity';
import { checkSplit, expireSplitOffer } from './split';
import { driftStanding, liftFallen } from './standing';

export const groupSystem: SimSystem = {
  id: 'group',
  init(ctx) {
    registerGroupMessages(ctx);
    ctx.bus.on('clash:resolved', ({ clashId }) => reactToClash(ctx, clashId));
  },
  onDayStart(ctx) {
    expireDemands(ctx);
  },
  onDayEnd(ctx) {
    releaseSeats(ctx);
  },
  onMonthEnd(ctx) {
    const { world, data } = ctx;
    const recruiting = month(world.date) === data.balance.group.recruitment.month;
    expireSplitOffer(ctx);
    // Snapshot: groups born from a split this month start their cycle next month.
    for (const group of activeGroups(world)) {
      if (dissolveIfEmpty(ctx, group)) continue;
      driftStanding(world, data, group);
      liftFallen(world, data, group);
      recomputeFactions(world, data, group);
      updateCohesion(world, data, group);
      monthOfFactions(ctx, group);
      checkSplit(ctx, group);
      if (hasVacancyFor(world, data, group, ROLE.groupLeader))
        fillVacancies(ctx, group, { maxFills: 1, minLevel: 5, maxLevel: 5 });
      fillVacancies(ctx, group, { maxFills: data.balance.group.assembly.monthlyFills, maxLevel: 2 });
      if (recruiting) runRecruitment(ctx, group);
      dissolveIfEmpty(ctx, group);
    }
    solidarityMonth(ctx);
  },
  onSeasonEnd(ctx) {
    for (const group of activeGroups(ctx.world)) {
      seasonDepartures(ctx, group);
      if (dissolveIfEmpty(ctx, group)) continue;
      holdAssembly(ctx, group);
    }
  },
};
