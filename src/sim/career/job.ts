/**
 * Job / study (sez. 9.3; the hours and the leave: work.ts): availability per match slot, monthly salary and
 * expenses, absences and dismissal. Numbers in balance/career.json occupations.
 */
import { weekday, type GameDate } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { GameData } from '@/data/loader';
import type { Occupation } from '@/data/schemas/balance';
import type { MatchSlot } from '@/data/schemas/people';
import { movePurse } from '@/sim/economy/purse';
import { clamp } from '@/sim/football/math';
import type { Protagonist } from '@/sim/members/types';
import { strainCouple } from './partner';

export function occupationOf(data: GameData, p: Protagonist): Occupation {
  const o = data.balance.career.occupations[p.job.kind];
  if (!o) throw new Error(`Unknown occupation ${p.job.kind}`);
  return o;
}

/** Weekend (Sat/Sun), midweek evening (kickoff >= football calendar eveningFrom) or midweek day. */
export function matchSlot(data: GameData, date: GameDate, kickoff: string): MatchSlot {
  const wd = weekday(date);
  if (wd === 0 || wd === 6) return 'weekend';
  return kickoff >= data.balance.football.calendar.kickoffs.eveningFrom ? 'midweekEvening' : 'midweekDay';
}

/** % chance of being free for a match in `slot`. */
export function slotAvailability(data: GameData, p: Protagonist, slot: MatchSlot): number {
  const base = occupationOf(data, p).availability[slot];
  return clamp(
    base - p.personalLife.familyPressure * data.balance.career.familyPressureAvailabilityFactor,
    0,
    100,
  );
}

/** General availability (status.availability): mean over the slots. */
export function generalAvailability(data: GameData, p: Protagonist): number {
  const slots: MatchSlot[] = ['weekend', 'midweekEvening', 'midweekDay'];
  return Math.round(slots.reduce((s, slot) => s + slotAvailability(data, p, slot), 0) / slots.length);
}

/** Standing at which the boss asks about the absences (read from that event's condition). */
export function bossWarningAt(data: GameData): number {
  const conditions = data.events.find((e) => e.id === 'boss-talk-absences')?.conditions ?? [];
  for (const c of conditions) if (c.type === 'stat' && c.key === 'jobStanding') return c.max ?? 0;
  return 0;
}

const ABSENCE_TEXT: Record<string, string> = {
  student: 'study',
  'shift-worker': 'shift',
};

/**
 * He was at the match against `opponent` in hours of work or study with no leave (career/work.ts): an absence,
 * standing lost, possible dismissal. After a no it weighs more.
 */
export function countAbsence(ctx: SimContext, p: Protagonist, slot: MatchSlot, opponent: string, denied: boolean): void {
  const occupation = occupationOf(ctx.data, p);
  const penalty = occupation.absencePenalty * (denied ? ctx.data.balance.career.work.leave.deniedFactor : 1);
  p.job.absences += 1;
  p.job.lastAbsenceOn = ctx.world.date;
  p.job.standing = clamp(p.job.standing - penalty, 0, 100);
  if (occupation.firedBelow > 0 && p.job.standing < occupation.firedBelow) return loseJob(ctx, p);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: 'inbox.career.absence.title',
    bodyKey: `inbox.career.absence.match.${denied ? 'denied' : (ABSENCE_TEXT[p.job.kind] ?? 'work')}`,
    params: {
      opponent,
      when: `$t(inbox.career.absence.when.${slot})`,
      standing: Math.round(p.job.standing),
      warnAt: bossWarningAt(ctx.data),
      firedAt: occupation.firedBelow,
    },
  });
}

export function loseJob(ctx: SimContext, p: Protagonist): void {
  const next = occupationOf(ctx.data, p).afterFired;
  if (next === null) return;
  const nextOcc = ctx.data.balance.career.occupations[next];
  if (!nextOcc) return;
  p.job = { kind: next, monthlySalary: nextOcc.salary.min, standing: nextOcc.startingStanding, absences: 0 };
  p.status.availability = generalAvailability(ctx.data, p);
  strainCouple(ctx.data, p, 'jobLost');
  pushMessage(ctx, {
    kind: 'info',
    titleKey: 'inbox.career.fired.title',
    bodyKey: 'inbox.career.fired.body',
    params: {},
    important: true,
  });
}

/** Month end: salary minus living costs, standing recovery, availability refresh. */
export function processMonthlyJob(ctx: SimContext, p: Protagonist): void {
  const occupation = occupationOf(ctx.data, p);
  movePurse(ctx.world, ctx.data, 'salary', p.job.monthlySalary);
  movePurse(ctx.world, ctx.data, 'living', -occupation.monthlyExpenses);
  p.job.standing = clamp(p.job.standing + occupation.standingRecoveryPerMonth, 0, 100);
  p.status.availability = generalAvailability(ctx.data, p);
}
