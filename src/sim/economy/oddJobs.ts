/**
 * Odd jobs (sez. 9.3): a few euro for who is short of money. Rules and numbers: ODD JOBS in the header of
 * src/data/schemas/purseBalance.ts. Which ones are going and what they pay are lots: no RNG stream.
 */
import { addDays, diffDays, weekday, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { AttributeKey } from '@/data/schemas/people';
import type { OddJob } from '@/data/schemas/purseBalance';
import { changeSatisfaction } from '@/sim/career/partner';
import { todaysMatch } from '@/sim/events/context';
import { clamp, lot, round1 } from '@/sim/football/math';
import { practice } from '@/sim/members/growth';
import { getProtagonist, isInjured } from '@/sim/members/people';
import { movePurse } from './purse';

export const ODD_JOB_ERRORS = ['notOffered', 'wellOff', 'injured', 'matchToday', 'monthFull', 'resting', 'tooWeak'] as const;
export type OddJobError = (typeof ODD_JOB_ERRORS)[number];
export const oddJobErrorKey = (e: OddJobError): string => `error.purse.${e}`;

const mondayOf = (date: GameDate): GameDate => addDays(date, -((weekday(date) + 6) % 7));

/** The ones of this week, in the order of the balance. */
export function jobsGoing(world: World, data: GameData): OddJob[] {
  const { jobs, offers } = data.balance.purse.oddJobs;
  const week = mondayOf(world.date);
  const drawn = jobs
    .map((job) => ({ job, u: lot(world.seed, week, lotKey('purse', 'offer'), job.id) }))
    .sort((a, b) => a.u - b.u)
    .slice(0, offers)
    .map(({ job }) => job);
  return jobs.filter((job) => drawn.includes(job));
}

export const jobsLeft = (world: World, data: GameData): number => {
  const { job, purse } = getProtagonist(world);
  const month = world.date.slice(0, 7);
  const done = purse.jobs.filter((d) => d.startsWith(month)).length;
  return Math.max(0, (data.balance.purse.oddJobs.perMonth[job.kind] ?? 0) - done);
};

/** First day he can take another one, null = today. */
export function jobRestsUntil(world: World, data: GameData): GameDate | null {
  const last = getProtagonist(world).purse.jobs.at(-1);
  const { restDays } = data.balance.purse.oddJobs;
  return last && diffDays(last, world.date) < restDays ? addDays(last, restDays) : null;
}

export function oddJobBlock(world: World, data: GameData, job: OddJob): OddJobError | null {
  const p = getProtagonist(world);
  if (!jobsGoing(world, data).some((j) => j.id === job.id)) return 'notOffered';
  if (p.personalMoney >= data.balance.purse.oddJobs.below) return 'wellOff';
  if (isInjured(p, world.date)) return 'injured';
  // Whatever he has planned: he could change his mind after the pay.
  if (todaysMatch(world, data)) return 'matchToday';
  if (jobsLeft(world, data) === 0) return 'monthFull';
  if (jobRestsUntil(world, data)) return 'resting';
  return job.needs && p.attributes[job.needs.key] < job.needs.min ? 'tooWeak' : null;
}

/** Call only when oddJobBlock() has nothing to say. Returns the pay. */
export function doOddJob(world: World, data: GameData, job: OddJob): number {
  const p = getProtagonist(world);
  const { min, max } = job.pay;
  const pay = Math.round(min + (max - min) * lot(world.seed, world.date, lotKey('purse', 'pay'), job.id));
  movePurse(world, data, 'oddJobs', pay);
  p.status.morale = round1(clamp(p.status.morale + job.morale, 0, 100));
  changeSatisfaction(p, job.partner);
  if (p.job.monthlySalary > 0) p.job.standing = round1(clamp(p.job.standing + job.standing, 0, 100));
  for (const [key, xp] of Object.entries(job.practice ?? {})) practice(data, p, key as AttributeKey, xp);
  // The month in progress and the rest are all anybody asks about.
  const kept = Math.max(31, data.balance.purse.oddJobs.restDays);
  p.purse.jobs = [...p.purse.jobs.filter((d) => diffDays(d, world.date) <= kept), world.date];
  return pay;
}
