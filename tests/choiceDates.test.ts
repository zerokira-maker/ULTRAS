/**
 * A choice, the day it is answered and what follows from it share one date.
 * Tasks are left out: they are assigned days before they are due.
 */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { Protagonist } from '@/sim/members/types';
import { answerPending, realData } from './helpers';

describe('dates of a choice and its consequences', () => {
  it('the scenario and the news that follows carry the date of the answer', () => {
    const wrong: string[] = [];
    let answered = 0;
    for (const seed of [11, 4242]) {
      const engine = GameEngine.newGame(seed, realData());
      for (let guard = 0; engine.world.date < '2028-07-01' && guard < 800; guard++) {
        const { blockedBy, inbox } = engine.getSnapshot();
        const message = inbox.find((m) => m.id === blockedBy);
        const protagonist = engine.world.members[engine.world.protagonistId] as Protagonist;
        const isTask = protagonist.career.tasks.some((t) => t.messageId === blockedBy);
        if (message && !isTask) {
          const today = engine.world.date;
          const before = new Set([...inbox.map((m) => m.id), ...engine.world.news.map((n) => n.id)]);
          answerPending(engine);
          answered += 1;
          if (message.date !== today) wrong.push(`${message.titleKey}: dated ${message.date}, answered ${today}`);
          for (const item of [...engine.getSnapshot().inbox, ...engine.world.news])
            if (!before.has(item.id)) expect(item.date, item.titleKey).toBe(today);
        } else {
          answerPending(engine);
        }
        engine.continue();
      }
    }
    expect(answered).toBeGreaterThan(20);
    expect(wrong).toEqual([]);
  }, 300_000);
});
