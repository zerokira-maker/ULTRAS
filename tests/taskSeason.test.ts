import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { assignTask } from '@/sim/career/tasks';
import { conditionsHold } from '@/sim/events/conditions';
import { nextMatch } from '@/sim/events/context';
import { realData, testContext } from './helpers';

const data = realData();

/** Tasks whose text needs a match to play soon. */
const STADIUM = [
  'carry-drum', 'save-the-spot', 'bag-of-flags', 'learn-a-chant', 'print-shop-pickup', 'derby-banner-letters',
  'wave-in-sync', 'hang-the-banners', 'dry-the-banners', 'match-gallery', 'matchday-posters', 'plan-derby-posts',
  'merch-restock', 'cardboard-sheets', 'second-megaphone', 'statement-after-incident',
];
/** Tasks about an away trip. */
const AWAY = [
  'away-ticket-block', 'book-the-coaches', 'order-on-the-trip', 'guard-the-banner', 'loading-rota',
  'cold-night-on-the-road',
];

const SUMMER_DAY = '2026-07-10';

function at(date: string) {
  const ctx = testContext(data);
  ctx.setDate(date);
  return ctx;
}

/** Ids among `ids` whose conditions hold on `date`. */
function open(ids: readonly string[], date: string): string[] {
  const ctx = at(date);
  return data.tasks
    .filter((t) => ids.includes(t.id) && conditionsHold(ctx, t.conditions, { actors: {}, params: {} }))
    .map((t) => t.id);
}

/** First in-season day whose next match is at home (or away) and exactly `daysAway` days later. */
function dayBeforeMatch(home: boolean, daysAway: number): string {
  const ctx = at('2026-09-01');
  for (let date = '2026-09-01'; date < '2027-04-01'; date = addDays(date, 1)) {
    ctx.setDate(date);
    const match = nextMatch(ctx.world, data);
    if (match && match.home === home && match.date === addDays(date, daysAway)) return date;
  }
  throw new Error('no such day');
}

describe('tasks follow the period of the season', () => {
  it('the lists name existing tasks', () => {
    const known = data.tasks.map((t) => t.id);
    expect([...STADIUM, ...AWAY].filter((id) => !known.includes(id))).toEqual([]);
  });

  it('in summer no task asks for a match', () => {
    expect(open([...STADIUM, ...AWAY], SUMMER_DAY)).toEqual([]);
  });

  it('away tasks need the next match to be away', () => {
    expect(open(AWAY, dayBeforeMatch(true, 4))).toEqual([]);
    expect(open(AWAY, dayBeforeMatch(false, 4))).not.toEqual([]);
  });

  it.each([
    ['level 0', 0, ['curva-fan', 'sympathizer']],
    ['level 1', 1, ['card-holder', 'active-member']],
    ['levels 2-3', 2, []],
  ])('summer still offers enough tasks at %s', (_label, level, roles) => {
    const summer = data.tasks.filter(
      (t) =>
        t.minLevel <= level &&
        t.maxLevel >= level &&
        (t.roles.length === 0 || t.roles.some((r) => roles.includes(r))) &&
        !STADIUM.includes(t.id) &&
        !AWAY.includes(t.id),
    );
    expect(open(summer.map((t) => t.id), SUMMER_DAY).length).toBeGreaterThanOrEqual(4);
  });

  it.each([3, 6])('a task for the stadium is due on match day (%i days ahead)', (daysAway) => {
    const date = dayBeforeMatch(true, daysAway);
    const task = assignTask(at(date), 'carry-drum', { force: true });
    expect(task?.dueOn).toBe(addDays(date, daysAway));
  });
});
