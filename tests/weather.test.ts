/** M8, block 2: one weather for a match, and every text that speaks of it agrees with it (sez. 22.1). */
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import enTexts from '@/i18n/en.json';
import { addDays, diffDays } from '@/core/date';
import type { Condition, EventDef } from '@/data/schemas/events';
import type { WeatherTrait } from '@/data/schemas/weatherBalance';
import { conditionsHold } from '@/sim/events/conditions';
import { clubDef } from '@/sim/football/defs';
import { chronicleWeather } from '@/sim/football/chronicleView';
import { isEveningKickoff } from '@/sim/football/fixtures';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { hasTrait, matchWeather, realWeather, weatherAt, type Weather } from '@/sim/weather/weather';
import { matchWeatherView, todaysWeatherView } from '@/sim/weather/views';
import { realData, testContext, type TestContext } from './helpers';

const data = realData();

const own = (ctx: TestContext): Match[] =>
  ctx.world.agenda.flatMap((a) => {
    const m = a.kind === 'match' && a.refId ? findMatch(ctx.world, a.refId)?.match : undefined;
    return m && (m.home === ctx.world.followedClubId || m.away === ctx.world.followedClubId) ? [m] : [];
  });

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe('weather of a city', () => {
  const club = (area: string) => data.world.clubs.clubs.find((c) => c.area === area)!.id;

  it('same seed, same weather; another seed, another weather; no RNG used', () => {
    const { world } = testContext(data, 5);
    const rng = JSON.stringify(world.rngState);
    const all = (seed: number) => days('2026-08-01', 60).map((d) => weatherAt({ seed }, data, world.followedClubId!, d));
    expect(all(5)).toEqual(all(5));
    expect(all(5)).not.toEqual(all(6));
    expect(JSON.stringify(world.rngState)).toBe(rng);
  });

  it('rains as often as the table says, and is warmer in the south', () => {
    const cfg = data.balance.weather;
    for (const area of Object.keys(cfg.climate) as (keyof typeof cfg.climate)[]) {
      const all: Weather[] = [];
      for (let seed = 0; seed < 60; seed++) for (const d of days('2027-01-01', 31)) all.push(weatherAt({ seed }, data, club(area), d));
      const wet = all.filter((w) => hasTrait(data, w, 'rain'));
      expect(Math.abs(wet.length / all.length - (cfg.climate[area].rain[0] as number))).toBeLessThan(0.05);
      expect(wet.every((w) => w.temp >= cfg.minTempWithRain)).toBe(true);
    }
    const mean = (area: string) => days('2027-01-01', 60).reduce((s, d) => s + weatherAt({ seed: 3 }, data, club(area), d).temp, 0) / 60;
    expect(mean('Sud')).toBeGreaterThan(mean('Nord') + 2);
  });

  it('the hour moves the temperature only', () => {
    const at = (t: string) => weatherAt({ seed: 9 }, data, club('Nord'), '2026-10-10', t);
    expect(at('20:45').temp).toBeLessThan(at('15:00').temp);
    expect({ ...at('20:45'), temp: 0 }).toEqual({ ...at('15:00'), temp: 0 });
  });
});

describe('weather of a match', () => {
  it('is the one of the host city, also away', () => {
    const ctx = testContext(data, 5);
    for (const m of own(ctx)) {
      ctx.world.date = m.date;
      const host = weatherAt(ctx.world, data, m.home, m.date, m.kickoff);
      expect(realWeather(ctx.world, data, m)).toEqual(host);
      expect(matchWeatherView(ctx.world, data, m)?.city).toBe(clubDef(data, m.home).city);
    }
  });

  it('forecast: none before 5 days, uncertain at 5-3, exact in the last 2', () => {
    const wrong = [0, 0, 0, 0, 0, 0];
    let n = 0;
    for (const seed of [1, 2, 3, 4]) {
      const ctx = testContext(data, seed);
      for (const m of own(ctx)) {
        const real = realWeather(ctx.world, data, m);
        n++;
        for (let ahead = 0; ahead <= 7; ahead++) {
          ctx.world.date = addDays(m.date, -ahead);
          expect(diffDays(ctx.world.date, m.date)).toBe(ahead);
          const w = matchWeather(ctx.world, data, m);
          if (ahead > 5) expect(w).toBeNull();
          else {
            expect(w!.certain).toBe(ahead <= 2);
            if (ahead <= 2) expect(w).toEqual({ ...real, certain: true });
            else if (hasTrait(data, w!, 'rain') !== hasTrait(data, real, 'rain')) wrong[ahead]!++;
          }
        }
      }
    }
    expect(wrong[3]).toBeGreaterThan(0);
    expect(wrong[5]!).toBeGreaterThan(wrong[3]!);
    expect(wrong[5]! / n).toBeLessThan(0.5);
  });

  it("home shows our city's weather of today", () => {
    const { world } = testContext(data, 5);
    expect(todaysWeatherView(world, data)?.city).toBe(clubDef(data, world.followedClubId!).city);
  });
});

describe('texts and weather agree', () => {
  /** Events, news, messages: the weather their text describes. */
  const SAYS: Record<string, { at: string; is: WeatherTrait[]; evening?: boolean }> = {
    'heavy-rain': { at: 'match', is: ['rain'] },
    'freezing-midweek': { at: 'match', is: ['cold'], evening: true },
    'heat-faint': { at: 'match', is: ['heat'] },
    'matchday-cold-queue': { at: 'match', is: ['cold'] },
    'wind-banner': { at: 'match', is: ['wind'] },
    'sunny-terrace': { at: 'match', is: ['clear'], evening: false },
    'away-open-sector': { at: 'match', is: ['rain'] },
    'forecast-material': { at: 'next', is: ['heavyRain', 'wind'] },
    'msg-weather-alert': { at: 'next', is: ['heavyRain', 'wind'] },
    'msg-cold-weather-tip': { at: 'next', is: ['cold'] },
    'msg-weather-paper': { at: 'next', is: ['rain'] },
    'msg-weather-cloths': { at: 'next', is: ['wind'] },
    'msg-weather-hot-curva': { at: 'next', is: ['heat'] },
    'msg-weather-flags-cold': { at: 'next', is: ['cold'] },
    'msg-weather-half-empty': { at: 'match', is: ['rain'] },
    'news-weather-rain': { at: 'next', is: ['rain'] },
    'news-weather-heat': { at: 'next', is: ['heat'] },
    'news-weather-cold': { at: 'next', is: ['cold'] },
    'news-weather-material': { at: 'match', is: ['wind', 'rain'] },
    'news-weather-wind': { at: 'next', is: ['wind'] },
    'news-weather-sun': { at: 'next', is: ['clear'] },
    'news-weather-storm': { at: 'next', is: ['heavyRain'] },
    'news-weather-played-rain': { at: 'match', is: ['rain'] },
    'news-weather-played-heat': { at: 'match', is: ['heat'] },
    'news-weather-away-cold': { at: 'match', is: ['cold'] },
    'news-stadium-floodlights': { at: 'match', is: ['cold'], evening: true },
  };
  const weatherOf = (cs: Condition[]) => cs.find((c): c is Extract<Condition, { type: 'weather' }> => c.type === 'weather');

  it('every one of them asks for that weather', () => {
    for (const [id, want] of Object.entries(SAYS)) {
      const def = data.events.find((e) => e.id === id)!;
      const c = weatherOf(def.conditions);
      expect({ at: c?.at, is: c?.is }, id).toEqual({ at: want.at, is: want.is });
      if (want.evening !== undefined)
        expect(def.conditions.some((x) => x.type === 'matchday' && x.evening === want.evening), id).toBe(true);
    }
  });

  it('no other event or task speaks of the weather without asking for it', () => {
    const SPEAKS = /(?<!\p{L})(piogg\p{L}*|piov\p{L}*|temporal[ei]|maltempo|nevic\p{L}*|neve|infreddolit\p{L}|sole|afa|ombrell\p{L}*|fa (molto )?(freddo|caldo)|raffic\p{L}*|vento)(?!\p{L})/iu;
    const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
    // Figures of speech, places indoors, or snow in another town (sl-van-camera, only in winter).
    const FINE = new Set(['en-away-sector-tension', 'loose-talk', 'unofficial-scarves', 'sunday-fan-rumour', 'pa-lawyer', 'bg-microphone', 'sl-van-camera']);
    const texts = itTexts as unknown as { event: Record<string, unknown>; task: Record<string, unknown> };
    const conds = (id: string): Condition[] =>
      (data.events.find((e: EventDef) => e.id === id) ?? data.tasks.find((t) => t.id === id))?.conditions ?? [];
    const loose = [...Object.entries(texts.event), ...Object.entries(texts.task)]
      .filter(([id, t]) => strings(t).some((s) => SPEAKS.test(s)) && !FINE.has(id) && !weatherOf(conds(id)))
      .map(([id]) => id);
    expect(loose).toEqual([]);
  });

  /** Puts the world on the day of the match m, before it is played. */
  const holdsOn = (ctx: TestContext, id: string, m: Match) => {
    ctx.world.date = m.date;
    const cs = data.events.find((e) => e.id === id)!.conditions.filter((c) => c.type === 'weather' || c.type === 'matchday');
    return conditionsHold(ctx, cs, { bindings: {}, params: {} } as never);
  };

  it('news-stadium-floodlights comes out only after a cold evening match at home', () => {
    let yes = 0;
    let coldByDay = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const ctx = testContext(data, seed);
      for (const m of own(ctx)) {
        const evening = isEveningKickoff(data, m.kickoff);
        const cold = hasTrait(data, realWeather(ctx.world, data, m), 'cold');
        const holds = holdsOn(ctx, 'news-stadium-floodlights', m);
        expect(holds).toBe(evening && cold && m.home === ctx.world.followedClubId);
        yes += Number(holds);
        coldByDay += Number(cold && !evening);
      }
    }
    expect(yes).toBeGreaterThan(0);
    expect(coldByDay).toBeGreaterThan(0);
  });

  it('advice for a winter evening match comes out before it', () => {
    const def = data.events.find((e) => e.id === 'news-weather-winter-evening')!;
    expect(def.phase).toBe('morning');
    expect(def.conditions).toContainEqual({ type: 'matchday', value: true, home: true, evening: true });
  });

  it('with the sector closed no news of the evening speaks of a curva that was not there', () => {
    for (const id of ['news-stadium-floodlights', 'news-weather-played-rain', 'news-weather-played-heat'])
      expect(data.events.find((e) => e.id === id)!.conditions, id).toContainEqual({ type: 'sectorClosed', value: false });
  });

  it('an away match uses the weather of the host, not ours', () => {
    let differ = 0;
    const ctx = testContext(data, 4);
    for (const m of own(ctx).filter((x) => x.away === ctx.world.followedClubId)) {
      const there = hasTrait(data, realWeather(ctx.world, data, m), 'rain');
      const here = hasTrait(data, weatherAt(ctx.world, data, ctx.world.followedClubId!, m.date), 'rain');
      expect(holdsOn(ctx, 'away-open-sector', m)).toBe(there);
      differ += Number(there !== here);
    }
    expect(differ).toBeGreaterThan(0);
  });

  it('the chronicle tells the weather of the match', () => {
    const w = (sky: Weather['sky'], temp: number, wind: number) => chronicleWeather(data, { sky, temp, wind });
    expect(w('heavyRain', 10, 10)).toEqual({ opening: 'heavyRain', rain: true, cold: false, heat: false, wind: false });
    expect(w('clear', 2, 10)).toMatchObject({ opening: 'cold', cold: true, rain: false });
    expect(w('cloudy', 32, 10)).toMatchObject({ opening: 'heat', heat: true });
    expect(w('clear', 18, 45)).toMatchObject({ opening: 'wind', wind: true });
    expect(w('clear', 18, 5)).toMatchObject({ opening: 'clear', wind: false });
    for (const texts of [itTexts, enTexts]) {
      const lines = texts.chronicle.weather as Record<string, object>;
      for (const o of ['clear', 'cloudy', 'rain', 'heavyRain', 'cold', 'heat', 'wind']) expect(Object.keys(lines[o]!).length).toBe(4);
    }
  });
});

