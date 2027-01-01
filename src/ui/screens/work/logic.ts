/** Pure logic of the calendar of the week: what stands where, in hours. */
import type { WorkWeekView } from '@/sim/career/views';

export interface WeekBlock {
  /** Column, 0 = Monday. */
  day: number;
  from: number;
  to: number;
  kind: 'work' | 'way' | 'match';
  /** Index in view.matches; -1 for work. */
  match: number;
  clashes: boolean;
}

/** The calendar opens at 6, or earlier when something begins before. */
const FIRST_HOUR = 6;
const DAY = 24;

/** '20:45', '03:00' also for the night after. */
export function clock(hours: number): string {
  const min = Math.round((((hours % DAY) + DAY) % DAY) * 60);
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Blocks of the week cut at midnight, and the first hour to show. */
export function weekBlocks(view: Pick<WorkWeekView, 'days' | 'matches'>): { blocks: WeekBlock[]; first: number } {
  const blocks: WeekBlock[] = [];
  view.days.forEach(({ work }, day) => {
    if (work) blocks.push({ day, ...work, kind: 'work', match: -1, clashes: false });
  });
  view.matches.forEach(({ date, span, clashes }, match) => {
    const day = view.days.findIndex((d) => d.date === date);
    const add = (kind: 'way' | 'match', from: number, to: number) => {
      for (const shift of [-1, 0, 1]) {
        const a = Math.max(from - shift * DAY, 0);
        const b = Math.min(to - shift * DAY, DAY);
        if (b > a && day + shift >= 0 && day + shift < view.days.length)
          blocks.push({ day: day + shift, from: a, to: b, kind, match, clashes });
      }
    };
    add('way', span.leave, span.kickoff);
    add('match', span.kickoff, span.end);
    add('way', span.end, span.back);
  });
  // The way home in the small hours does not open the whole night.
  const first = Math.min(FIRST_HOUR, ...blocks.filter((b) => b.from > 0).map((b) => Math.floor(b.from)));
  return { blocks: blocks.filter((b) => b.to > first).map((b) => ({ ...b, from: Math.max(b.from, first) })), first };
}
