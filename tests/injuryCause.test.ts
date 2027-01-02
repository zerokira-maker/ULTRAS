/** An injury is told in the inbox and remembers how it happened (sim/career/condition.ts). */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { Rng } from '@/core/rng';
import { registerFormatters, resources } from '@/i18n';
import { applyClash, finalizeClash } from '@/sim/clashes/consequences';
import { buildClashContext } from '@/sim/clashes/open';
import { currentInjury } from '@/sim/career/condition';
import { getProtagonistView } from '@/sim/career/views';
import { applyEffects } from '@/sim/events/effects';
import { protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.init({
    resources: structuredClone(resources),
    lng: 'it',
    interpolation: { prefix: '{', suffix: '}', escapeValue: false, skipOnVariables: false },
  });
  registerFormatters(i18n);
});

const scope = { actors: {}, params: {} };
const told = (ctx: TestContext) => ctx.world.inbox.filter((m) => m.bodyKey === 'inbox.career.injury.body');

function lostFight(ctx: TestContext) {
  const opponentClubId = ctx.data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;
  const context = {
    ...buildClashContext(ctx, { place: 'station', opponentClubId }, protagonistGroupId(ctx.world)!),
    protagonistPresent: true,
  };
  return applyClash(
    ctx,
    { id: 'c', context, groupChoice: 'confront', resolution: 'defeat', powers: null, odds: 0.5, stance: 'front' },
    Rng.fromSeed(5),
  ).record;
}

const hurting = (injury: number) =>
  dataWith((d) => void Object.assign(d.balance.clashes.outcomes.defeat, { injury, arrest: 0, stop: 0 }));

describe('an injury of the protagonist', () => {
  it('in a clash: an important message after the result, with opponent and place', () => {
    const ctx = testContext(hurting(1), 3);
    const record = lostFight(ctx);
    const [msg] = told(ctx);
    const until = getProtagonist(ctx.world).status.injuryUntil!;
    expect(record.protagonist!.injuredUntil).toBe(until);
    expect(msg).toMatchObject({ important: true, params: { cause: 'clash', until } });
    expect(ctx.world.inbox.indexOf(msg!)).toBeGreaterThan(ctx.world.inbox.findIndex((m) => m.titleKey.includes('result.defeat')));
    for (const lng of ['it', 'en']) {
      const body = i18n.t(msg!.bodyKey, { ...msg!.params, lng });
      expect(body).not.toMatch(/[{}$]|injuryCause/);
      expect(body).toContain(lng === 'it' ? 'alla stazione' : 'at the station');
    }
  });

  it('a clash that leaves him unhurt says nothing', () => {
    const ctx = testContext(hurting(0), 3);
    lostFight(ctx);
    expect(told(ctx)).toHaveLength(0);
    expect(currentInjury(ctx.world, ctx.data)).toBeNull();
  });

  it('in an event: the cause reaches the profile, and the ids of the engine do not move', () => {
    const ctx = testContext();
    const nextId = structuredClone(ctx.world.nextId);
    applyEffects(ctx, [{ type: 'injury', days: 6, cause: 'floodBack' }], scope);
    expect(ctx.world.nextId).toEqual(nextId);
    expect(getProtagonistView(ctx.world, ctx.data).injury).toEqual({
      on: ctx.world.date,
      until: addDays(ctx.world.date, 6),
      key: 'floodBack',
      params: {},
    });
  });

  it('a shorter one during a longer one leaves date and cause, and both are told', () => {
    const ctx = testContext();
    applyEffects(ctx, [{ type: 'injury', days: 14, cause: 'twinsCall' }], scope);
    applyEffects(ctx, [{ type: 'injury', days: 2, cause: 'fallKnee' }], scope);
    const until = addDays(ctx.world.date, 14);
    expect(currentInjury(ctx.world, ctx.data)).toMatchObject({ key: 'twinsCall', until });
    expect(told(ctx).map((m) => m.params.until)).toEqual([until, until]);
    expect(new Set(told(ctx).map((m) => m.id)).size).toBe(2);
  });

  it('is gone from the profile once it is over', () => {
    const ctx = testContext();
    applyEffects(ctx, [{ type: 'injury', days: 2, cause: 'fallKnee' }], scope);
    ctx.world.date = addDays(ctx.world.date, 3);
    expect(getProtagonistView(ctx.world, ctx.data).injury).toBeNull();
  });

  it('a save without the cause finds it in the clash records, or says it is not known', () => {
    const ctx = testContext(hurting(1), 3);
    finalizeClash(ctx, lostFight(ctx));
    const { status } = getProtagonist(ctx.world);
    const before = currentInjury(ctx.world, ctx.data);
    delete status.injuryCause;
    expect(currentInjury(ctx.world, ctx.data)).toEqual(before);
    ctx.world.clashes.history = [];
    expect(currentInjury(ctx.world, ctx.data)).toMatchObject({ on: null, key: 'unknown' });
  });

  it('every injury of the events has a cause, with its text in both languages', () => {
    const causes: (string | undefined)[] = [];
    const walk = (o: unknown): void => {
      if (!o || typeof o !== 'object') return;
      if ('type' in o && o.type === 'injury') causes.push((o as { cause?: string }).cause);
      Object.values(o).forEach(walk);
    };
    walk(realData().events);
    expect(causes.length).toBeGreaterThanOrEqual(5);
    for (const cause of [...causes, 'clash', 'unknown'])
      for (const lng of ['it', 'en']) expect(i18n.exists(`profile.injuryCause.${cause}`, { lng }), `${lng} ${cause}`).toBe(true);
  });
});
