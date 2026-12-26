/**
 * Lawyers of the open trials. Rules: LAWYERS in the header of src/data/schemas/justiceBalance.ts.
 *
 *   lawyerBill(world, data, trial, lawyer)   what is left to pay and who pays it
 *   hireBlock(world, data, trial, lawyer)    why he cannot be hired today
 *   hireLawyer(ctx, trial, lawyer)           pays and hires
 *   npcLawyers(ctx)                          day start: who judges for the group, when it is not the protagonist
 */
import { addDays, diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { LAWYERS, type Lawyer } from '@/data/schemas/justiceBalance';
import { clubGroup } from '@/sim/club/who';
import { moveCash, moveLegalFund } from '@/sim/economy/ledger';
import { round1 } from '@/sim/football/math';
import { activeGroup } from '@/sim/group/queries';
import { getProtagonist, isProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { tellGroup } from './messages';
import { gravityOf } from './odds';
import { openTrials } from './trials';
import type { Trial } from './types';
import { judgeOf, protagonistJudges, type LawError } from './who';

export interface LawyerBill {
  /** His price less what has been spent on this trial. */
  cost: number;
  fromFund: number;
  /** From the protagonist's pocket (own trial) or the treasury. */
  fromRest: number;
  enough: boolean;
}

const accusedGroup = (world: World, trial: Trial) =>
  activeGroup(world, world.members[trial.memberId]?.groupId);

export function lawyerBill(world: World, data: GameData, trial: Trial, lawyer: Lawyer): LawyerBill {
  const { lawyers } = data.balance.justice;
  const own = isProtagonist(world, trial.memberId);
  const group = accusedGroup(world, trial);
  const cost = Math.max(0, lawyers[lawyer].cost - trial.paid);
  const fund = Math.max(0, group?.legalFund ?? 0);
  const fromFund = Math.min(cost, own ? Math.min(fund, Math.max(0, lawyers.ownFundCap - trial.paidByFund)) : fund);
  const rest = own
    ? getProtagonist(world).personalMoney
    : Math.max(0, group?.treasury ?? 0) * data.balance.law.maxTreasuryShare;
  const fromRest = round1(cost - fromFund);
  return { cost, fromFund, fromRest, enough: fromRest <= Math.max(0, rest) };
}

export function hireBlock(world: World, data: GameData, trial: Trial, lawyer: Lawyer): LawError | null {
  if (LAWYERS.indexOf(lawyer) <= LAWYERS.indexOf(trial.lawyer)) return 'notWorse';
  if (diffDays(world.date, trial.nextOn) < data.balance.justice.lawyers.prepareDays) return 'tooLate';
  return lawyerBill(world, data, trial, lawyer).enough ? null : 'noMoney';
}

/** Call only when hireBlock() has nothing to say. */
export function hireLawyer(ctx: SimContext, trial: Trial, lawyer: Lawyer): void {
  const { world, data } = ctx;
  const { cost, fromFund, fromRest } = lawyerBill(world, data, trial, lawyer);
  const group = accusedGroup(world, trial);
  if (group) moveLegalFund(world, data, group, 'lawyers', -fromFund);
  if (isProtagonist(world, trial.memberId)) {
    const p = getProtagonist(world);
    p.personalMoney = round1(p.personalMoney - fromRest);
  } else if (group) {
    moveCash(world, data, group, 'legal', -fromRest);
    const judge = judgeOf(world, data, group);
    if (judge && lawyer === 'renowned')
      changeRelation(world, judge, trial.memberId, data.balance.justice.lawyers.care.renowned);
  }
  trial.lawyer = lawyer;
  trial.paid += cost;
  trial.paidByFund = round1(trial.paidByFund + fromFund);
}

export function npcLawyers(ctx: SimContext): void {
  const { world, data } = ctx;
  const { npc } = data.balance.justice.lawyers;
  const group = clubGroup(world);
  if (!group || protagonistJudges(world, data, group)) return;
  for (const trial of openTrials(world)) {
    if (isProtagonist(world, trial.memberId) || addDays(trial.openedOn, npc.days) !== world.date) continue;
    const can = (lawyer: Lawyer): boolean => hireBlock(world, data, trial, lawyer) === null;
    const best =
      gravityOf(data, trial.charge) >= npc.gravity &&
      can('renowned') &&
      lawyerBill(world, data, trial, 'renowned').fromRest === 0;
    const lawyer = best ? 'renowned' : can('trusted') ? 'trusted' : null;
    if (!lawyer) continue;
    hireLawyer(ctx, trial, lawyer);
    const params = { lawyer: `$t(lawMsg.lawyer.${lawyer})` };
    tellGroup(ctx, group, 'lawyerPaid', { member: world.members[trial.memberId], params });
  }
}
