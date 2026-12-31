/**
 * Job / study (sez. 9.3): availability per match slot, monthly salary and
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

/** What could keep him away from a match in a slot. */
export type Commitment = 'free' | 'work' | 'study';

/** With the chance, 0-100, that it happens. */
export function commitmentIn(data: GameData, p: Protagonist, slot: MatchSlot): { kind: Commitment; risk: number } {
  const risk = Math.round(absenceRisk(data, p, slot));
  return { kind: risk <= 0 ? 'free' : p.job?.kind === 'student' ? 'study' : 'work', risk };
}

/** % chance that going to a match in `slot` costs an absence from work/study. */
export function absenceRisk(data: GameData, p: Protagonist, slot: MatchSlot): number {
  const occupation = occupationOf(data, p);
  if (occupation.absencePenalty <= 0 || !occupation.absenceSlots.includes(slot)) return 0;
  return 100 - slotAvailability(data, p, slot);
}

/** Standing at which the boss asks about the absences (read from that event's condition). */
function bossWarningAt(data: GameData): number {
  const conditions = data.events.find((e) => e.id === 'boss-talk-absences')?.conditions ?? [];
  for (const c of conditions) if (c.type === 'stat' && c.key === 'jobStanding') return c.max ?? 0;
  return 0;
}

const ABSENCE_TEXT: Record<string, string> = {
  student: 'study',
  'shift-worker': 'shift',
  'self-employed': 'self',
};

/**
 * Going to a match in `slot` against `opponent`: with probability absenceRisk it clashes
 * with work/study -> absence, standing loss, possible dismissal. Returns true on a clash.
 */
export function rollAbsence(ctx: SimContext, p: Protagonist, slot: MatchSlot, opponent: string): boolean {
  const occupation = occupationOf(ctx.data, p);
  const risk = absenceRisk(ctx.data, p, slot);
  if (risk <= 0 || !ctx.rng.chance(risk / 100)) return false;
  p.job.absences += 1;
  p.job.lastAbsenceOn = ctx.world.date;
  p.job.standing = clamp(p.job.standing - occupation.absencePenalty, 0, 100);
  if (occupation.firedBelow > 0 && p.job.standing < occupation.firedBelow) loseJob(ctx, p);
  else
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.career.absence.title',
      bodyKey: `inbox.career.absence.match.${ABSENCE_TEXT[p.job.kind] ?? 'work'}`,
      params: {
        opponent,
        when: `$t(inbox.career.absence.when.${slot})`,
        standing: Math.round(p.job.standing),
        warnAt: bossWarningAt(ctx.data),
        firedAt: occupation.firedBelow,
      },
    });
  return true;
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
