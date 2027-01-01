/**
 * His working week against the matches (sez. 9.3): when he works, which matches fall on it, and the leave.
 * Nothing of the schedule is stored: fixed hours, shifts drawn once a month, jobs drawn once a week, all by
 * lot (core/lots.ts). Numbers: balance/career.json `work` and `occupations.<id>.{hours,clash}`.
 *
 *   commitmentOf   what a match costs him at work: nothing, a leave to ask, lost earnings, lessons
 *   askLeave       command: one answer per match, kept in job.leave
 *   settleWork     he went: the absence, or the money, with no dice
 */
import { addDays, month, weekday, type GameDate } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { movePurse } from '@/sim/economy/purse';
import { clamp, lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { clubDistanceKm, isHomeMatch } from './attendance';
import { countAbsence, matchSlot, occupationOf } from './job';

/** Hours of a day, 0-24. */
export interface Hours {
  from: number;
  to: number;
}

export function workOn(world: World, data: GameData, p: Protagonist, date: GameDate): Hours | null {
  const { hours } = occupationOf(data, p);
  if (!hours) return null;
  const day = weekday(date);
  const u = (...parts: (string | number)[]) => lot(world.seed, lotKey('work', 'hours'), p.job.kind, ...parts);
  if (hours.kind === 'fixed')
    return hours.days.includes(day) && (hours.months?.includes(month(date)) ?? true) ? { from: hours.from, to: hours.to } : null;
  if (hours.kind === 'monthly') {
    const key = date.slice(0, 7);
    const days = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => u(key, 'day', a) - u(key, 'day', b)).slice(0, hours.daysPerWeek);
    const shift = hours.shifts[Math.floor(u(key, 'shift') * hours.shifts.length)];
    return days.includes(day) && shift ? { ...shift } : null;
  }
  if (u(date, 'any') >= (hours.chance[day] ?? 0)) return null;
  const pick = (range: { min: number; max: number }, what: string) =>
    range.min + Math.floor(u(date, what) * (range.max - range.min + 1));
  const from = pick(hours.start, 'start');
  return { from, to: from + pick(hours.length, 'length') };
}

/**
 * From leaving home to being back, in hours from the midnight the day of the match begins with: below 0 and over 24 too.
 * Whole hours: one that the match only touches is taken all (12:30 takes the hour of 12).
 */
export interface MatchSpan {
  leave: number;
  kickoff: number;
  end: number;
  back: number;
}

export function matchSpan(world: World, data: GameData, m: Match): MatchSpan {
  const { arriveBefore, lasts, speedKmh, maxJourney } = data.balance.career.work.match;
  const other = m.home === world.followedClubId ? m.away : m.home;
  const way = isHomeMatch(world, m) ? 0 : Math.min(maxJourney, clubDistanceKm(data, world.followedClubId, other) / speedKmh);
  const [h = 0, min = 0] = m.kickoff.split(':').map(Number);
  const journey = Math.ceil(way);
  const end = Math.ceil(h + min / 60 + lasts);
  return { leave: h - arriveBefore - journey, kickoff: h, end, back: end + journey };
}

/** Hours of work the match takes. */
export function clashHours(world: World, data: GameData, p: Protagonist, m: Match): number {
  const span = matchSpan(world, data, m);
  let sum = 0;
  for (const d of [-1, 0, 1]) {
    const work = workOn(world, data, p, addDays(m.date, d));
    if (work) sum += Math.max(0, Math.min(span.back, work.to + 24 * d) - Math.max(span.leave, work.from + 24 * d));
  }
  return sum;
}

/** ask, granted, denied: a leave is needed, and how it stands. pay: he loses the earnings. study: he skips lessons. */
export type CommitmentKind = 'free' | 'ask' | 'granted' | 'denied' | 'pay' | 'study';

export interface Commitment {
  kind: CommitmentKind;
  /** Euro, for 'pay'. */
  lost: number;
}

export function commitmentOf(world: World, data: GameData, p: Protagonist, m: Match): Commitment {
  const { clash } = occupationOf(data, p);
  const hours = clash ? clashHours(world, data, p, m) : 0;
  if (!clash || hours <= 0) return { kind: 'free', lost: 0 };
  if (clash.kind === 'pay') return { kind: 'pay', lost: Math.round((p.job.monthlySalary / clash.monthlyHours) * hours) };
  if (clash.kind === 'study') return { kind: 'study', lost: 0 };
  const answer = p.job.leave?.asked[m.id];
  return { kind: answer === undefined ? 'ask' : answer ? 'granted' : 'denied', lost: 0 };
}

/** First day he can ask for that match. */
export const leaveOpensOn = (data: GameData, m: Match): GameDate => addDays(m.date, -data.balance.career.work.leave.aheadDays);

export function leaveChance(data: GameData, p: Protagonist): number {
  const { base, standing, perGranted, min, max } = data.balance.career.work.leave;
  return clamp(base + standing * (p.job.standing / 100) - perGranted * (p.job.leave?.granted ?? 0), min, max);
}

export function askLeave(ctx: SimContext, matchId: string): CommandResult {
  const { world, data } = ctx;
  const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.career.${key}` });
  const m = findMatch(world, matchId)?.match;
  if (!m || (m.home !== world.followedClubId && m.away !== world.followedClubId)) return fail('unknownMatch');
  if (m.result !== null || m.date < world.date) return fail('matchPlayed');
  const p = getProtagonist(world);
  if (commitmentOf(world, data, p, m).kind !== 'ask') return fail('noLeave');
  if (world.date < leaveOpensOn(data, m)) return fail('leaveEarly');
  const yes = lot(world.seed, matchId, lotKey('work', 'leave')) < leaveChance(data, p);
  const leave = (p.job.leave ??= { asked: {}, granted: 0 });
  leave.asked[matchId] = yes;
  if (yes) {
    leave.granted += 1;
    // He asked in order to go.
    p.career.matchPlan[matchId] = true;
  }
  return { ok: true };
}

/** He went to the match: what it costs him at work. */
export function settleWork(ctx: SimContext, p: Protagonist, m: Match, opponent: string): void {
  const { world, data } = ctx;
  const { kind, lost } = commitmentOf(world, data, p, m);
  if (kind === 'free' || kind === 'granted') return;
  if (kind === 'pay') {
    const paid = -movePurse(world, data, 'salary', -lost);
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.career.lostWork.title',
      bodyKey: 'inbox.career.lostWork.body',
      params: { opponent, lost: Math.round(paid) },
    });
    return;
  }
  countAbsence(ctx, p, matchSlot(data, m.date, m.kickoff), opponent, kind === 'denied');
}

/** Monday of the week of `date`. */
export const mondayOf = (date: GameDate): GameDate => addDays(date, -((weekday(date) + 6) % 7));
