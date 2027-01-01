import { describe, expect, it } from 'vitest';
import { addDays, weekday } from '@/core/date';
import { initI18n } from '@/i18n';
import { CAREER_COMMAND_HANDLERS } from '@/sim/career/commands';
import { getWorkWeek } from '@/sim/career/views';
import { clashHours, commitmentOf, leaveChance, matchSpan, settleWork, workOn } from '@/sim/career/work';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { getProtagonist } from '@/sim/members/people';
import { weekBlocks } from '@/ui/screens/work/logic';
import { dataWith, realData, testContext } from './helpers';

type Work = ReturnType<typeof realData>['balance']['career']['work'];
const as = (occupation: string, change?: (work: Work) => void) =>
  testContext(change ? dataWith((d) => change(d.balance.career.work)) : realData(), 1, { protagonist: { occupation, age: 25 } });
type Ctx = ReturnType<typeof as>;

/** His club at home or away on `date`, put in the calendar in place of its first match. */
function matchOn(ctx: Ctx, date: string, kickoff: string, home = true): Match {
  const { world } = ctx;
  const club = world.followedClubId;
  for (const { match: m } of allMatches(world))
    if ((home ? m.home : m.away) === club && m.result === null) return Object.assign(m, { date, kickoff });
  throw new Error('no match');
}
/** First such weekday (0 = Sunday) in October. */
const day = (wd: number) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays('2026-10-05', i)).find((d) => weekday(d) === wd)!;
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe('the hours of each job', () => {
  it('a worker has 8-17 from Monday to Friday, a student the mornings but not in summer, the unemployed nothing', () => {
    const worker = as('worker');
    const on = (ctx: Ctx, date: string) => workOn(ctx.world, ctx.data, getProtagonist(ctx.world), date);
    for (const wd of [1, 2, 3, 4, 5]) expect(on(worker, day(wd))).toEqual({ from: 8, to: 17 });
    for (const wd of [0, 6]) expect(on(worker, day(wd))).toBeNull();
    const student = as('student');
    expect(on(student, day(3))).toEqual({ from: 8, to: 14 });
    expect(on(student, '2026-07-15')).toBeNull();
    const none = as('unemployed');
    expect(days('2026-10-01', 31).every((d) => on(none, d) === null)).toBe(true);
  });

  it('shifts keep days and hours for a month, then change', () => {
    const ctx = as('shift-worker');
    const p = getProtagonist(ctx.world);
    const month = (key: string) =>
      [...new Set(days(`${key}-01`, 28).map((d) => `${weekday(d)}:${JSON.stringify(workOn(ctx.world, ctx.data, p, d))}`))].sort();
    const months = ['2026-09', '2026-10', '2026-11', '2026-12'].map(month);
    for (const m of months) {
      expect(m).toHaveLength(7);
      expect(m.filter((x) => !x.endsWith('null'))).toHaveLength(5);
    }
    expect(new Set(months.map(String)).size).toBeGreaterThan(1);
  });

  it('the self-employed work fewer hours, scattered, and some Sundays', () => {
    const ctx = as('self-employed');
    const p = getProtagonist(ctx.world);
    const year = days('2026-07-01', 364).map((d) => ({ wd: weekday(d), work: workOn(ctx.world, ctx.data, p, d) }));
    const hours = year.reduce((s, { work }) => s + (work ? work.to - work.from : 0), 0) / 52;
    expect(hours).toBeGreaterThan(10);
    expect(hours).toBeLessThan(25);
    const sundays = year.filter((x) => x.wd === 0 && x.work).length;
    expect(sundays).toBeGreaterThan(3);
    expect(sundays).toBeLessThan(20);
  });
});

describe('a match against the work', () => {
  it('counts the journey: a midweek evening at home is free, far away it is not', () => {
    // So slow that every away match is as far as it gets.
    const ctx = as('worker', (w) => (w.match.speedKmh = 1));
    const p = getProtagonist(ctx.world);
    const home = matchOn(ctx, day(3), '20:45');
    expect(clashHours(ctx.world, ctx.data, p, home)).toBe(0);
    expect(commitmentOf(ctx.world, ctx.data, p, home).kind).toBe('free');
    const away = matchOn(ctx, day(3), '20:45', false);
    const span = matchSpan(ctx.world, ctx.data, away);
    expect(span.leave).toBe(11);
    expect(span.back).toBe(29);
    expect(clashHours(ctx.world, ctx.data, p, away)).toBe(6);
    expect(commitmentOf(ctx.world, ctx.data, p, away).kind).toBe('ask');
    // The night after belongs to the next day.
    const week = getWorkWeek(ctx.world, ctx.data, away.date);
    const blocks = weekBlocks({ ...week, matches: week.matches.filter((x) => x.matchId === away.id) });
    const on = (d: number) => blocks.filter((b) => b.match >= 0 && b.day === d).map((b) => [b.kind, b.from, b.to]);
    expect(on(2)).toEqual([['way', 11, 20], ['match', 20, 23], ['way', 23, 24]]);
    expect(on(3)).toEqual([['way', 0, 5]]);
  });

  it('takes whole hours, from three before kick-off, at home too: 12:30 is busy from 9', () => {
    const ctx = as('worker');
    const span = (kickoff: string) => matchSpan(ctx.world, ctx.data, matchOn(ctx, day(0), kickoff));
    expect(span('12:30')).toEqual({ leave: 9, kickoff: 12, end: 15, back: 15 });
    expect(span('15:00')).toEqual({ leave: 12, kickoff: 15, end: 17, back: 17 });
  });

  it('one answer, kept; a yes costs nothing, no leave an absence, a no more than that', () => {
    const outcome = (force: boolean | null) => {
      const ctx = as('worker', (w) => {
        if (force !== null) w.leave.min = w.leave.max = force ? 1 : 0;
      });
      const p = getProtagonist(ctx.world);
      const m = matchOn(ctx, day(3), '15:00');
      ctx.world.date = addDays(m.date, -3);
      p.job.standing = 60;
      const ask = () => CAREER_COMMAND_HANDLERS.askLeave(ctx, { type: 'askLeave', matchId: m.id });
      if (force !== null) {
        expect(ask()).toEqual({ ok: true });
        expect(p.job.leave).toEqual({ asked: { [m.id]: force }, granted: force ? 1 : 0 });
        expect(p.career.matchPlan[m.id]).toBe(force || undefined);
        expect(ask()).toMatchObject({ ok: false, errorKey: 'error.career.noLeave' });
      }
      settleWork(ctx, p, m, 'Test FC');
      return { standing: p.job.standing, absences: p.job.absences, text: ctx.world.inbox.at(-1)?.bodyKey };
    };
    expect(outcome(true)).toMatchObject({ standing: 60, absences: 0 });
    expect(outcome(null)).toMatchObject({ standing: 48, absences: 1, text: 'inbox.career.absence.match.work' });
    expect(outcome(false)).toMatchObject({ standing: 42, absences: 1, text: 'inbox.career.absence.match.denied' });
  });

  it('cannot be asked too early, and every yes makes the next one harder', () => {
    const ctx = as('worker');
    const p = getProtagonist(ctx.world);
    const m = matchOn(ctx, day(3), '15:00');
    ctx.world.date = addDays(m.date, -31);
    expect(CAREER_COMMAND_HANDLERS.askLeave(ctx, { type: 'askLeave', matchId: m.id })).toMatchObject({ errorKey: 'error.career.leaveEarly' });
    const before = leaveChance(ctx.data, p);
    p.job.leave = { asked: {}, granted: 4 };
    expect(leaveChance(ctx.data, p)).toBeLessThan(before);
  });

  it('the self-employed and the student ask nobody: one loses the earnings, the other a little standing', async () => {
    const i18n = await initI18n('it');
    const own = as('self-employed');
    const p = getProtagonist(own.world);
    const date = days('2026-10-01', 31).find((d) => (workOn(own.world, own.data, p, d)?.to ?? 0) > 15)!;
    const m = matchOn(own, date, '15:00');
    own.world.date = addDays(date, -1);
    expect(CAREER_COMMAND_HANDLERS.askLeave(own, { type: 'askLeave', matchId: m.id })).toMatchObject({ ok: false });
    const money = p.personalMoney;
    settleWork(own, p, m, 'Test FC');
    expect(p.personalMoney).toBeLessThan(money);
    expect(p.job.absences).toBe(0);
    const message = own.world.inbox.at(-1)!;
    for (const language of ['it', 'en'] as const)
      expect(i18n.getFixedT(language)(message.bodyKey, message.params) as string).not.toMatch(/\{|inbox\./);

    const student = as('student');
    const s = getProtagonist(student.world);
    settleWork(student, s, matchOn(student, day(3), '15:00'), 'Test FC');
    expect(s.job).toMatchObject({ standing: 66, absences: 1 });
  });
});
