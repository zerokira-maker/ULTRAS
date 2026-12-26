/** M8, block 3: what the weather and the hour do to a curva, one effect at a time (sez. 22.1). */
import { describe, expect, it } from 'vitest';
import { addDays, weekday } from '@/core/date';
import type { GameData } from '@/data/loader';
import type { WeatherBalance } from '@/data/schemas/weatherBalance';
import { liveSetupFor } from '@/sim/football/day';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { baseSupportTerms, computeSupportIndex, supportTermsFor } from '@/sim/support';
import { choreographyDef, choreographyOdds, resolveOutcome } from '@/sim/support/choreography';
import { panelSetupFor } from '@/sim/support/matchday';
import { plannerGroup, planOf } from '@/sim/support/planBase';
import { getMatchdayPlanView } from '@/sim/support/views';
import { effectsAt, weatherEnergy, weatherFlags, weatherImpact, weatherPresence, weatherSeverity, weatherSupport } from '@/sim/weather/effects';
import { dataWith, realData, testContext, type TestContext } from './helpers';

type Kind = 'rain' | 'heavyRain' | 'cold' | 'heat' | 'wind';
const KINDS: Kind[] = ['rain', 'heavyRain', 'cold', 'heat', 'wind'];
const real = realData().balance.weather.effects;

/** The game with the same weather every day, everywhere: mild and calm but for the kinds asked. */
function always(...kinds: Kind[]): GameData {
  return dataWith((d) => {
    const w: WeatherBalance = d.balance.weather;
    const has = (k: Kind) => kinds.includes(k);
    w.tempDeviation = 0;
    w.windDeviation = 0;
    w.rainCooling = 0;
    w.hours = [{ from: '00:00', temp: 0 }];
    w.heavyShare = has('heavyRain') ? 1 : 0;
    for (const c of Object.values(w.climate)) {
      c.rain = c.rain.map(() => (has('rain') || has('heavyRain') ? 1 : 0));
      c.temp = c.temp.map(() => (has('cold') ? 3 : has('heat') ? 32 : 18));
      c.wind = has('wind') ? 45 : 5;
    }
  });
}

/** An afternoon weekend match of our club in October, on the day it is played. */
function matchDay(data: GameData, home = true): { ctx: TestContext; match: Match } {
  const ctx = testContext(data, 3);
  const { world } = ctx;
  const match = world.agenda
    .flatMap((a) => (a.kind === 'match' && a.date >= '2026-10-01' && a.refId ? [findMatch(world, a.refId)!.match] : []))
    .find((m) => (m.home === world.followedClubId) === home && !m.neutral)!;
  match.kickoff = '15:00';
  while (![0, 6].includes(weekday(match.date))) match.date = addDays(match.date, 1);
  world.date = match.date;
  return { ctx, match };
}
const calm = always();

describe('attendance', () => {
  it.each(KINDS)('%s keeps people at home, and half as many of those who travel', (kind) => {
    const data = always(kind);
    for (const [ours, side] of [[true, 'home'], [false, 'away']] as const) {
      const a = matchDay(calm, ours);
      const b = matchDay(data, ours);
      const share = side === 'home' ? real[kind].presence : 1 - (1 - real[kind].presence) * real.awayShare;
      const before = baseSupportTerms(a.ctx.world, calm, a.match, side);
      const after = baseSupportTerms(b.ctx.world, data, b.match, side);
      expect(share).toBeLessThan(1);
      expect(Math.abs(after.present - before.present * share)).toBeLessThanOrEqual(1);
      expect(after.presence).toBeLessThan(before.presence);
      expect(after.vocal).toBeCloseTo(before.vocal);
    }
  });

  it('a winter evening and a weekday lose people even in fine weather, the first only in winter', () => {
    const { ctx, match } = matchDay(calm);
    const share = (date: string, kickoff: string) => {
      ctx.world.date = date;
      return weatherPresence(ctx.world, calm, { home: match.home, date, kickoff }, 'home');
    };
    expect(share('2026-10-10', '15:00')).toBe(1);
    expect(share('2026-10-10', '20:45')).toBe(1);
    expect(share('2027-01-16', '15:00')).toBe(1);
    expect(share('2027-01-16', '20:45')).toBe(real.winterEvening.presence);
    expect(share('2026-10-14', '15:00')).toBe(real.midweek.presence);
    expect(share('2027-01-13', '20:45')).toBeCloseTo(real.winterEvening.presence * real.midweek.presence);
  });
});

it.each(KINDS)('support index: %s costs its points to both curve', (kind) => {
  const data = always(kind);
  const { ctx, match } = matchDay(data);
  for (const side of ['home', 'away'] as const) {
    const terms = supportTermsFor(ctx.world, data, match, side);
    expect(terms.weather).toBe(real[kind].support);
    const without = computeSupportIndex(data.balance.support, { ...terms, weather: 0 });
    expect(computeSupportIndex(data.balance.support, terms)).toBeCloseTo(without + real[kind].support, 5);
  }
  const fine = matchDay(calm);
  expect(supportTermsFor(fine.ctx.world, calm, fine.match, 'home').weather).toBe(0);
});

it.each(KINDS)('energy: with %s both curve start with less', (kind) => {
  const data = always(kind);
  const { ctx, match } = matchDay(data);
  const setup = liveSetupFor(ctx.world, data, findMatch(ctx.world, match.id)!, true);
  const start = data.balance.support.live.energy.start;
  expect(setup.home.energy).toBe(start + real[kind].energy);
  expect(setup.away.energy).toBe(start + real[kind].energy);
});

it.each(KINDS)('flags: %s changes the skill of the flag wavers', (kind) => {
  const skill = (data: GameData) => {
    const { ctx, match } = matchDay(data);
    const plan = planOf(ctx.world, match.id);
    plan.assignments.flagWavers = plannerGroup(ctx.world)!.memberIds.slice(0, 4);
    liveSetupFor(ctx.world, data, findMatch(ctx.world, match.id)!, true);
    return panelSetupFor(ctx.world, data, match)!.flagSkill;
  };
  const before = skill(calm);
  expect(before).toBeGreaterThan(0);
  expect(skill(always(kind))).toBeCloseTo(before * real[kind].flags);
});

describe('choreographies', () => {
  const odds = (data: GameData, id: string) => {
    const { ctx, match } = matchDay(data);
    plannerGroup(ctx.world)!.treasury = 50_000;
    return choreographyOdds(ctx.world, data, match, planOf(ctx.world, match.id), choreographyDef(data, id)!, 1000);
  };

  it('rain ruins paper, heavy rain more, scarves hardly notice', () => {
    const [fine, rain, heavy] = [calm, always('rain'), always('heavyRain')].map((d) => odds(d, 'card-mosaic').pBase) as [number, number, number];
    expect(rain).toBeLessThan(fine - 0.1);
    expect(heavy).toBeLessThan(rain - 0.1);
    expect(odds(always('heavyRain'), 'scarf-wall').pBase).toBeGreaterThan(odds(calm, 'scarf-wall').pBase - 0.1);
  });

  it('wind ruins flags; cold and heat ruin nothing', () => {
    expect(odds(always('wind'), 'big-flags').pBase).toBeLessThan(odds(calm, 'big-flags').pBase - 0.1);
    for (const kind of ['cold', 'heat'] as const) expect(odds(always(kind), 'big-flags').pBase).toBe(odds(calm, 'big-flags').pBase);
  });

  it('one that fails in the rain says so', () => {
    const data = always('heavyRain', 'wind');
    const causes = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const { ctx, match } = matchDay(data);
      ctx.world.seed += i;
      plannerGroup(ctx.world)!.treasury = 50_000;
      const plan = planOf(ctx.world, match.id);
      plan.choreographyId = 'card-mosaic';
      const out = resolveOutcome(ctx.world, data, match, plan, choreographyDef(data, 'card-mosaic')!, 1000);
      if (out.result === 'failed') causes.add(out.cause);
    }
    expect(causes).toContain('weather');
  });
});

describe('known before the match', () => {
  it('the plan shows the forecast effects, and which choreographies are at risk', () => {
    const data = always('heavyRain');
    const { ctx, match } = matchDay(data);
    ctx.setDate(addDays(match.date, -1));
    const view = getMatchdayPlanView(ctx.world, data, match.id);
    expect(view.match!.impact).toEqual({ presence: Math.round((real.heavyRain.presence - 1) * 100), energy: real.heavyRain.energy, flags: Math.round((real.heavyRain.flags - 1) * 100) });
    const risk = (id: string) => view.choreographies.find((c) => c.id === id)!.weatherRisk;
    expect(risk('card-mosaic')).toBe('high');
    expect(risk('scarf-wall')).toBeNull();
    const fine = matchDay(calm);
    const dry = getMatchdayPlanView(fine.ctx.world, calm, fine.match.id);
    expect(dry.match!.impact).toEqual({ presence: 0, energy: 0, flags: 0 });
    expect(dry.choreographies.every((c) => c.weatherRisk === null)).toBe(true);
  });

  it('no forecast yet, no effect of the weather', () => {
    const data = always('heavyRain');
    const { ctx, match } = matchDay(data);
    ctx.world.date = addDays(match.date, -6);
    expect(effectsAt(ctx.world, data, match)).toEqual([]);
    expect(weatherSeverity(ctx.world, data, match)).toEqual({ wind: 0, rain: 0 });
    expect(weatherImpact(ctx.world, data, match, 'home')).toEqual({ presence: 0, energy: 0, flags: 0 });
  });
});

it('the worst day stays within the floors, and heavy rain is not counted twice', () => {
  const data = always('heavyRain', 'cold', 'wind');
  const { world } = testContext(data, 3);
  world.date = '2027-01-13';
  const m = { home: world.followedClubId, date: '2027-01-13', kickoff: '20:45' };
  expect(effectsAt(world, data, m)).toHaveLength(5);
  expect(weatherPresence(world, data, m, 'home')).toBeGreaterThanOrEqual(real.minPresence);
  expect(weatherSupport(world, data, m)).toBe(real.minSupport);
  expect(weatherEnergy(world, data, m)).toBeGreaterThanOrEqual(real.minEnergy);
  expect(weatherFlags(world, data, m)).toBeGreaterThanOrEqual(real.minFlags);
});
