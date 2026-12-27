/** View model of the protagonist's own money (profile screen, sez. 9.3, 26): register, what he can give, odd jobs. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { occupationOf } from '@/sim/career/job';
import { getProtagonist } from '@/sim/members/people';
import { giveBlock, giveErrorKey, leftToGive, ownGroup } from './giving';
import { jobRestsUntil, jobsGoing, jobsLeft, oddJobBlock, oddJobErrorKey } from './oddJobs';
import { PURSE_KINDS, type PurseKind } from './purse';
import { periodBooks, type BookView } from './views';

/** What an odd job takes out of him. Labels: purseUi.cost.<cost>. */
export const JOB_COSTS = ['morale', 'partner', 'standing'] as const;
export type JobCost = (typeof JOB_COSTS)[number];

export interface OddJobView {
  id: string;
  min: number;
  max: number;
  costs: JobCost[];
  blockedKey: string | null;
}

export interface PurseView {
  money: number;
  salary: number;
  /** Living costs, once a month. */
  living: number;
  season: number;
  months: BookView<PurseKind>;
  seasons: BookView<PurseKind>;
  give: { groupName: string | null; monthMax: number; left: number; steps: { amount: number; blockedKey: string | null }[] };
  jobs: { left: number; restsUntil: GameDate | null; going: OddJobView[] };
}

export function getPurse(world: World, data: GameData): PurseView {
  const p = getProtagonist(world);
  const cfg = data.balance.purse;
  const hasPartner = p.personalLife.partner !== 'none';
  const applies: Record<JobCost, boolean> = { morale: true, partner: hasPartner, standing: p.job.monthlySalary > 0 };
  return {
    money: Math.round(p.personalMoney),
    salary: p.job.monthlySalary,
    living: occupationOf(data, p).monthlyExpenses,
    season: world.season,
    ...periodBooks(world, data, PURSE_KINDS, p.purse, p.personalMoney, p.career.startedOn),
    give: {
      groupName: ownGroup(world)?.name ?? null,
      monthMax: cfg.give.monthMax,
      left: leftToGive(world, data),
      steps: cfg.give.steps.map((amount) => {
        const blocked = giveBlock(world, data, amount);
        return { amount, blockedKey: blocked && giveErrorKey(blocked) };
      }),
    },
    jobs: {
      left: jobsLeft(world, data),
      restsUntil: jobRestsUntil(world, data),
      going: jobsGoing(world, data).map((job) => {
        const blocked = oddJobBlock(world, data, job);
        return {
          id: job.id,
          ...job.pay,
          costs: JOB_COSTS.filter((cost) => applies[cost] && job[cost] < 0),
          blockedKey: blocked && oddJobErrorKey(blocked),
        };
      }),
    },
  };
}
