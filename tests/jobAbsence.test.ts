import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { addDays, diffDays } from '@/core/date';
import { initI18n } from '@/i18n';
import { rollAbsence } from '@/sim/career/job';
import { conditionsHold } from '@/sim/events/conditions';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { answerPending, dataWith, realData, testContext } from './helpers';

const WORKER = { protagonist: { occupation: 'worker', age: 30 } };

/** Dates of the boss talks over a year with a low standing that follow no absence (a decision can take him to a match on a working day). */
function groundlessTalks(seed: number): string[] {
  const engine = GameEngine.newGame(seed, realData(), {}, WORKER);
  const me = engine.world.protagonistId;
  (engine.world.members[me] as Protagonist).job.standing = 30;
  const talks = new Map<string, string>();
  const absences = new Set<string>();
  for (let guard = 0; engine.world.date < '2027-07-01' && guard < 900; guard++) {
    answerPending(engine);
    for (const m of engine.continue().snapshot.inbox) {
      if (m.titleKey.startsWith('event.boss-talk-absences.title')) talks.set(m.id, m.date);
      if (m.titleKey === 'inbox.career.absence.title') absences.add(m.date);
    }
  }
  const p = engine.world.members[me] as Protagonist;
  expect(p.job.kind).toBe('worker');
  return [...talks.values()].filter((on) => ![...absences].some((day) => day <= on && diffDays(day, on) <= 21));
}

describe('work and absences (P4)', () => {
  it.each([1, 2, 3])('the boss does not bring up absences that never happened, seed %i', (seed) => {
    expect(groundlessTalks(seed)).toEqual([]);
  });

  it('a salaried worker never misses work for a weekend match', () => {
    const ctx = testContext(realData(), 1, WORKER);
    const p = getProtagonist(ctx.world);
    let clashes = 0;
    for (let i = 0; i < 300; i++) if (rollAbsence(ctx, p, 'weekend', 'Test FC')) clashes += 1;
    expect(clashes).toBe(0);
  });
}, 120_000);

describe('absences the player can read (P4)', () => {
  const forced = () =>
    dataWith((d) => {
      d.balance.career.occupations.worker!.availability = { weekend: 100, midweekEvening: 0, midweekDay: 0 };
    });

  it('a shift worker can still miss a weekend shift', () => {
    const ctx = testContext(realData(), 1, { protagonist: { occupation: 'shift-worker', age: 30 } });
    const p = getProtagonist(ctx.world);
    let clashes = 0;
    for (let i = 0; i < 20; i++) if (rollAbsence(ctx, p, 'weekend', 'Test FC')) clashes += 1;
    expect(clashes).toBeGreaterThan(0);
  });

  it('the message says which match, when, and what is at stake', async () => {
    const i18n = await initI18n('it');
    const ctx = testContext(forced(), 1, WORKER);
    const p = getProtagonist(ctx.world);
    p.personalLife.familyPressure = 0;
    expect(rollAbsence(ctx, p, 'midweekDay', 'Test FC')).toBe(true);
    expect(p.job.lastAbsenceOn).toBe(ctx.world.date);
    const message = ctx.world.inbox.at(-1)!;
    expect(message.params).toMatchObject({ opponent: 'Test FC', warnAt: 45, firedAt: 15 });
    for (const language of ['it', 'en'] as const) {
      const text = i18n.getFixedT(language)(message.bodyKey, message.params) as string;
      expect(text).toContain('Test FC');
      expect(text).not.toMatch(/\{|\}|\$t\(|inbox\./);
    }
  });

  it('the boss talk opens only within three weeks of an absence', () => {
    const ctx = testContext(realData(), 1, WORKER);
    const p = getProtagonist(ctx.world);
    p.job.standing = 30;
    const def = ctx.data.events.find((e) => e.id === 'boss-talk-absences')!;
    const open = () => conditionsHold(ctx, def.conditions, {} as Parameters<typeof conditionsHold>[2]);
    expect(open()).toBe(false);
    p.job.lastAbsenceOn = addDays(ctx.world.date, -21);
    expect(open()).toBe(true);
    p.job.lastAbsenceOn = addDays(ctx.world.date, -22);
    expect(open()).toBe(false);
  });
});
