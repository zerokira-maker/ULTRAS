/** The protagonist's partner (sez. 9.3): how a couple starts, holds, ends or gets married (M7, block 8). */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { addDays, weekday } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { as } from './clubHelpers';
import { daysBeforeMeeting, getSnapshotDecision, partnerIn, playMatchDay, together } from './partnerHelpers';
import { initI18n } from '@/i18n';
import { validateProtagonistSetup } from '@/sim/career/setup';
import { listenForTrouble, matchDayForTwo, meetPerson, monthForTwo, weekForTwo } from '@/sim/career/partner';
import { loseJob } from '@/sim/career/job';
import { eventDef, isExhausted, prepareEvent, resolveDecision, runScheduled, triggerEvent } from '@/sim/events/engine';
import { assignDaspo, arrestMember } from '@/sim/law/justice';
import { openTrial } from '@/sim/law/trials';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { answerPending, dataWith, realData, testContext, type TestContext } from './helpers';
import { withReasons } from './pastHelpers';

const data = realData();
const cfg = data.balance.career.partner;
/** Every attribute check goes well / badly. */
const lucky = dataWith((d) => Object.assign(d.balance.events.check, { minChance: 1, maxChance: 1 }));
const unlucky = dataWith((d) => Object.assign(d.balance.events.check, { minChance: 0, maxChance: 0 }));

const nextMatchDay = (ctx: TestContext, days = [0, 1, 2, 3, 4, 5, 6]): string =>
  ctx.world.agenda.find((a) => a.kind === 'match' && days.includes(weekday(a.date)))!.date;
const satisfaction = (value: number) => (ctx: TestContext) => {
  getProtagonist(ctx.world).personalLife.partnerSatisfaction = value;
};

/** Puts the world in a state where every condition of the event but the couple holds. */
const SETUPS: Record<string, (ctx: TestContext) => void> = {
  'partner-sunday': (ctx) => ctx.setDate(nextMatchDay(ctx, [0, 6])),
  'partner-meets-curva': (ctx) => {
    const p = getProtagonist(ctx.world);
    p.roles = ['sympathizer'];
    p.career.hubVisits.lastOn = ctx.world.date;
  },
  'partner-crisis': satisfaction(20),
  'partner-leaves': (ctx) => {
    satisfaction(10)(ctx);
    ctx.world.events.history['partner-crisis'] = { count: 1, lastFired: addDays(ctx.world.date, -20) };
    ctx.rng.chance = () => true;
  },
  'partner-weekend': () => undefined,
  'pa-anniversary-derby': (ctx) => {
    as(ctx, 'board-member');
    const def = eventDef(data, 'pa-anniversary-derby')!;
    withReasons(ctx, { ...def, conditions: def.conditions.filter((c) => c.type !== 'partner') });
    getProtagonist(ctx.world).personalLife.since = addDays(ctx.world.date, -700);
  },
  'partner-daspo': (ctx) => {
    ctx.setDate(nextMatchDay(ctx));
    getProtagonist(ctx.world).status.daspo = { from: ctx.world.date, until: '2027-06-01', reporting: false };
  },
  'partner-trial': (ctx) => void openTrial(ctx, ctx.world.protagonistId, 'arrest'),
  'partner-trial-truth': (ctx) => {
    openTrial(ctx, ctx.world.protagonistId, 'arrest');
    ctx.rng.chance = () => true;
  },
};
/** Events that also ask whether they are married. */
const ONLY: Record<string, { state: 'partner' | 'married'; setup: (ctx: TestContext) => void }> = {
  'partner-break': { state: 'partner', setup: () => undefined },
  'partner-separation': { state: 'married', setup: () => undefined },
  'partner-wedding': {
    state: 'partner',
    setup: (ctx) => {
      const p = getProtagonist(ctx.world);
      p.age = 27;
      p.personalLife.since = addDays(ctx.world.date, -600);
      satisfaction(70)(ctx);
    },
  },
  'partner-wedding-big': { state: 'partner', setup: () => undefined },
  'partner-wedding-small': { state: 'partner', setup: () => undefined },
};

function eligible(id: string, state: Protagonist['personalLife']['partner'], setup: (ctx: TestContext) => void): boolean {
  const ctx = testContext(data, 3);
  if (state !== 'none') together(ctx, state);
  setup(ctx);
  return prepareEvent(ctx, eventDef(data, id)!) !== null;
}

/** Fires the event and answers it. */
function answer(ctx: TestContext, id: string, choice: string): void {
  expect(triggerEvent(ctx, id, { force: true }), id).toBe(true);
  expect(resolveDecision(ctx, getSnapshotDecision(ctx, id), choice), `${id} ${choice}`).toEqual({ ok: true });
}
const inbox = (ctx: TestContext) => ctx.world.inbox.map((m) => m.titleKey.replace(/\.title$/, ''));

describe('partner events', () => {
  it('cover every event about the couple', () => {
    const ids = data.events
      .filter((e) => e.conditions.some((c) => c.type === 'partner' && c.value) || /"partnerSatisfaction"/.test(JSON.stringify(e.effects)))
      .map((e) => e.id);
    expect(ids.sort()).toEqual([...Object.keys(SETUPS), ...Object.keys(ONLY)].sort());
    const touching = data.events.filter((e) => JSON.stringify(e).includes('partnerSatisfaction')).map((e) => e.id);
    expect(touching.filter((id) => !ids.includes(id))).toEqual([]);
  });

  it.each(Object.entries(SETUPS))('%s: with a partner or married, never single', (id, setup) => {
    expect(eligible(id, 'partner', setup)).toBe(true);
    expect(eligible(id, 'married', setup)).toBe(true);
    expect(eligible(id, 'none', setup)).toBe(false);
  });

  it.each(Object.entries(ONLY))('%s: only in its own situation', (id, { state, setup }) => {
    for (const s of ['none', 'partner', 'married'] as const) expect(eligible(id, s, setup), s).toBe(s === state);
  });
});

describe('starting a career', () => {
  it('is single by default, and a partner changes nothing else of the world', () => {
    const single = testContext(data, 5).world;
    expect(getProtagonist(single).personalLife).toMatchObject({ partner: 'none', person: null, since: null });
    const couple = testContext(data, 5, { protagonist: { partner: { gender: 'f' } } }).world;
    const life = getProtagonist(couple).personalLife;
    expect(life).toMatchObject({ partner: 'partner', person: { gender: 'f' }, since: addDays(couple.date, -cfg.togetherDays) });
    expect(life.person!.firstName).not.toBe('');
    getProtagonist(couple).personalLife = getProtagonist(single).personalLife;
    expect(couple).toEqual(single);
  });

  it('asks for an adult', () => {
    const at = (age: number) => validateProtagonistSetup(data, { age, occupation: 'student', partner: { gender: 'm' } });
    expect(at(cfg.minAge - 1)).toBe('error.career.partnerAge');
    expect(at(cfg.minAge)).toBeNull();
    const meet = eventDef(data, 'partner-meet')!.conditions.find((c) => c.type === 'stat' && c.key === 'age');
    expect(meet).toMatchObject({ min: cfg.minAge });
  });
});

describe('meeting somebody', () => {
  const ready = (d = lucky): TestContext => {
    const ctx = testContext(d, 7);
    ctx.setDate(addDays(ctx.world.date, daysBeforeMeeting(data)));
    return ctx;
  };

  it.each([
    ['writeHer', 'f'],
    ['writeHim', 'm'],
  ] as const)('%s: three weeks later they are together, with the person of the message', (choice, gender) => {
    const ctx = ready();
    const p = getProtagonist(ctx.world);
    const met = meetPerson(ctx.world, ctx.data, gender);
    answer(ctx, 'partner-meet', choice);
    expect(ctx.world.inbox.some((m) => m.params[gender === 'f' ? 'woman' : 'man'] === met.firstName)).toBe(true);
    ctx.setDate(addDays(ctx.world.date, 20));
    runScheduled(ctx);
    expect(p.personalLife.partner).toBe('none');
    ctx.setDate(addDays(ctx.world.date, 1));
    runScheduled(ctx);
    expect(p.personalLife).toMatchObject({ partner: 'partner', person: met, since: ctx.world.date, partnerSatisfaction: cfg.newSatisfaction });
    expect(prepareEvent(ctx, eventDef(ctx.data, 'partner-meet')!)).toBeNull();
  });

  it('nothing starts without a reply, or without writing', () => {
    for (const [d, choice] of [[unlucky, 'writeHer'], [lucky, 'later']] as const) {
      const ctx = ready(d);
      answer(ctx, 'partner-meet', choice);
      expect(ctx.world.events.scheduled).toEqual([]);
      expect(isExhausted(ctx, eventDef(ctx.data, 'partner-meet')!)).toBe(true);
    }
  });

  it('not in the first weeks, not while under age, and not right after a breakup', () => {
    const def = eventDef(data, 'partner-meet')!;
    const ctx = ready(data);
    const p = getProtagonist(ctx.world);
    ctx.setDate(addDays(ctx.world.date, -1));
    expect(prepareEvent(ctx, def)).toBeNull();
    ctx.setDate(addDays(ctx.world.date, 1));
    expect(prepareEvent(ctx, def)).not.toBeNull();
    p.age = 17;
    expect(prepareEvent(ctx, def)).toBeNull();
    p.age = 30;
    together(ctx, 'partner');
    triggerEvent(ctx, 'partner-break', { force: true });
    expect(prepareEvent(ctx, def)).toBeNull();
    ctx.setDate(addDays(ctx.world.date, 90));
    expect(prepareEvent(ctx, def)).not.toBeNull();
  });
});

describe('crisis, breakup, wedding', () => {
  it('skipping the next match keeps him away from it', () => {
    const ctx = testContext(data, 3);
    const p = together(ctx, 'partner', 25);
    const date = nextMatchDay(ctx);
    ctx.setDate(addDays(date, -3));
    p.career.seasonTicketSeason = ctx.world.season;
    answer(ctx, 'partner-crisis', 'skip');
    expect(p.personalLife.partnerSatisfaction).toBe(39);
    const matchId = ctx.world.agenda.find((a) => a.kind === 'match' && a.date === date)!.refId!;
    expect(p.career.matchPlan[matchId]).toBe(false);
  });

  it.each([
    ['partner', 'partner-break', 0],
    ['married', 'partner-separation', 1000],
  ] as const)('ending it when %s goes through %s only', (state, id, cost) => {
    const ctx = testContext(data, 3);
    const p = together(ctx, state, 25);
    p.personalMoney = 5000;
    answer(ctx, 'partner-crisis', 'end');
    expect(p.personalLife).toMatchObject({ partner: 'none', person: null, since: ctx.world.date });
    expect(p.personalMoney).toBe(5000 - cost);
    expect(inbox(ctx).filter((k) => /break|separation/.test(k)).map((k) => k.split('.')[1])).toEqual([id]);
    expect(ctx.world.inbox.find((m) => m.titleKey.includes(id))!.params.partner).toBe('Giulia');
  });

  it('nobody leaves without having said so first', () => {
    const ctx = testContext(data, 3);
    together(ctx, 'partner', 5);
    ctx.rng.chance = () => true;
    const def = eventDef(data, 'partner-leaves')!;
    expect(prepareEvent(ctx, def)).toBeNull();
    answer(ctx, 'partner-crisis', 'curva');
    expect(prepareEvent(ctx, def)).toBeNull();
    ctx.setDate(addDays(ctx.world.date, 10));
    expect(prepareEvent(ctx, def)).not.toBeNull();
    satisfaction(40)(ctx);
    expect(prepareEvent(ctx, def)).toBeNull();
  });

  it.each(['big', 'small'])('a %s wedding comes seventy days later, unless they split up before', (choice) => {
    for (const split of [false, true]) {
      const ctx = testContext(data, 3);
      const p = together(ctx, 'partner', 70);
      Object.assign(p, { age: 27, personalMoney: 3000 });
      p.personalLife.since = addDays(ctx.world.date, -600);
      answer(ctx, 'partner-wedding', choice);
      expect(p.personalMoney).toBeLessThan(3000);
      if (split) triggerEvent(ctx, 'partner-break', { force: true });
      ctx.setDate(addDays(ctx.world.date, 70));
      runScheduled(ctx);
      if (split) expect(p.personalLife.partner).toBe('none');
      else expect(p.personalLife).toMatchObject({ partner: 'married', since: ctx.world.date, person: { firstName: 'Giulia' } });
      expect(inbox(ctx).some((k) => k.startsWith(`event.partner-wedding-${choice}`))).toBe(!split);
    }
  });
});

describe('how the couple holds', () => {
  const moved = (act: (ctx: TestContext, p: Protagonist) => void, state: 'partner' | 'none' = 'partner'): number => {
    const ctx = testContext(data, 3);
    const p = getProtagonist(ctx.world);
    if (state === 'partner') together(ctx, 'partner', 50);
    else p.personalLife.partnerSatisfaction = 50;
    listenForTrouble(ctx);
    act(ctx, p);
    return Math.round((p.personalLife.partnerSatisfaction - 50) * 10) / 10;
  };

  it('an arrest, a DASPO and a lost job are felt at home; those of others are not', () => {
    const { strain } = cfg;
    const other = (ctx: TestContext) => Object.keys(ctx.world.members).find((id) => id !== ctx.world.protagonistId)!;
    expect(moved((ctx, p) => arrestMember(ctx, p.id, () => 0.999))).toBe(strain.arrest);
    expect(moved((ctx, p) => assignDaspo(ctx, p.id, { gravity: 0.5 }, () => 0.5))).toBe(strain.daspo);
    expect(moved((ctx, p) => ctx.bus.emit('law:verdict', { memberId: p.id, outcome: 'acquitted', charge: 'arrest' }))).toBe(strain.acquitted);
    expect(
      moved((ctx, p) => {
        p.job.kind = 'worker';
        loseJob(ctx, p);
      }),
    ).toBe(strain.jobLost);
    expect(moved((ctx) => arrestMember(ctx, other(ctx), () => 0))).toBe(0);
    expect(moved((ctx, p) => arrestMember(ctx, p.id, () => 0.999), 'none')).toBe(0);
  });

  it('matches wear it out, a day off mends it, unless it goes in signatures', () => {
    const day = (kind: 'home' | 'away' | 'free', reporting?: boolean) =>
      moved((ctx, p) => {
        if (reporting !== undefined) p.status.daspo = { from: ctx.world.date, until: '2027-06-01', reporting };
        matchDayForTwo(ctx.world, data, p, kind);
      });
    expect([day('home'), day('away'), day('free')]).toEqual([cfg.match.home, cfg.match.away, cfg.match.free]);
    expect([day('free', false), day('free', true)]).toEqual([cfg.match.free, 0]);
  });

  it('a week pulls it towards normal; the month is felt in his morale', () => {
    expect(moved((_, p) => weekForTwo(data, p))).toBeCloseTo((cfg.normal - 50) * cfg.weeklyReturn, 0);
    const morale = (value: number, from: number, state: 'partner' | 'none' = 'partner') => {
      const ctx = testContext(data, 3);
      const p = getProtagonist(ctx.world);
      if (state === 'partner') together(ctx, state, value);
      p.status.morale = from;
      monthForTwo(data, p);
      return p.status.morale;
    };
    expect(morale(80, 50)).toBe(50 + cfg.support.morale);
    expect(morale(80, 90)).toBe(90);
    expect(morale(20, 50)).toBe(50 + cfg.burden.morale);
    expect(morale(20, 50, 'none')).toBe(50);
  });
});

describe('in a real career', () => {
  it('staying home on a match day is really staying home', () => {
    const go = playMatchDay('match');
    const stay = playMatchDay('stay');
    expect([go.attended, stay.attended]).toEqual([true, false]);
  }, 60_000);

  it('same seed and choices, same couple; person and state always agree', () => {
    const run = () => {
      const e = GameEngine.newGame(31, data, {}, { protagonist: { age: 24, partner: { gender: 'm' } } });
      for (let i = 0; i < 200; i++) {
        while (answerPending(e)) void 0;
        e.advanceOneDay();
        const { partner, person } = partnerIn(e.world);
        expect(person === null).toBe(partner === 'none');
      }
      return e.exportWorld();
    };
    expect(run()).toEqual(run());
  }, 60_000);
});

describe('texts', () => {
  beforeAll(() => initI18n('it'));

  it('agree with who the partner is', () => {
    const bring = (gender: 'm' | 'f') => i18next.t('event.partner-meets-curva.choice.bring', { partner: 'X', partner_g: gender });
    expect([bring('m'), bring('f')]).toEqual(['Portalo alla cena', 'Portala alla cena']);
    const married = (context: string) => i18next.t('profile.partnerState.married', { name: 'Marta Neri', context });
    expect([married('m'), married('f')]).toEqual(['Sposato con Marta Neri', 'Sposata con Marta Neri']);
  });

  it('never say "il partner"', () => {
    const it_ = i18next.getResourceBundle('it', 'translation') as { event: Record<string, unknown>; profile: unknown };
    const about = Object.entries(it_.event).filter(([id]) => id.startsWith('partner-'));
    expect(JSON.stringify([about, it_.profile])).not.toMatch(/\b(il|tuo|del) partner\b/i);
  });
});
