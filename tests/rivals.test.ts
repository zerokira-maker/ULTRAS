/**
 * Relations between fanbases that evolve on their own (M7, block 2): change of type in the
 * history, minor episodes, rare turns, news, read model. Numbers come from the balance file.
 */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { clubDef } from '@/sim/football/defs';
import { allTables } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { pairKey } from '@/sim/members/relations';
import { evolveRivalries, turnsOfMonth } from '@/sim/rivals/evolution';
import { changeRivalry, driftRivalries, getRivalry, rivalryType, setRivalry } from '@/sim/rivals/relations';
import { rivalsSystem } from '@/sim/rivals/system';
import { RIVALRY_TYPES, type Rivalry, type RivalryType } from '@/sim/rivals/types';
import { getFanbases } from '@/sim/rivals/views';
import { answerPending, dataWith, realData, testContext, type TestContext } from './helpers';

const real = realData();
const cfg = real.balance.rivals.evolution;
const US = 'bolognia';
const NO_RESULT = null;
const RESULT = { home: 1, away: 0, aet: false, pens: null, winnerId: null };

/** Last days of the months of season `s`, September to May. */
const monthEnds = (s: number): string[] => [
  `${s}-09-30`, `${s}-10-31`, `${s}-11-30`, `${s}-12-31`,
  `${s + 1}-01-31`, `${s + 1}-02-28`, `${s + 1}-03-31`, `${s + 1}-04-30`, `${s + 1}-05-31`,
];

function setup(data: GameData = real, seed = 7): TestContext {
  return testContext(data, seed, { followedClubId: US });
}

function goTo(world: World, date: string): void {
  world.date = date;
  world.season = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0);
}

const rivalry = (world: World, a: string, b: string): Rivalry => world.rivalries[pairKey(a, b)]!;
const others = (world: World): Rivalry[] => Object.values(world.rivalries).filter((r) => r.a !== US && r.b !== US);
const changesOf = (list: Rivalry[]) => list.flatMap((r) => r.history.flatMap((h) => (h.change ? [{ r, h, ...h.change }] : [])));

/** Replaces the league calendar with these matches (played unless told otherwise). */
function onlyMatches(world: World, pairs: [string, string][], date: string, played = true): void {
  for (const t of allTables(world)) t.rounds = [];
  const matches: Match[] = pairs.map(([home, away], i) => ({
    id: `t-${date}-${i}`, date, kickoff: '15:00', home, away, neutral: false, result: played ? { ...RESULT } : NO_RESULT,
  }));
  allTables(world)[0]!.rounds = [{ n: 1, date, matches }];
}

/** The whole calendar of the season as if already played, moved to season `s`. */
function playSeason(world: World, s: number): void {
  for (const t of allTables(world))
    for (const round of t.rounds)
      for (const m of round.matches) {
        m.date = `${Number(m.date.slice(5, 7)) < 7 ? s + 1 : s}${m.date.slice(4)}`;
        m.result = { ...RESULT };
      }
}

function evolveSeasons(world: World, data: GameData, from: number, seasons: number): void {
  for (let s = from; s < from + seasons; s++) {
    playSeason(world, s);
    for (const date of monthEnds(s)) {
      goTo(world, date);
      driftRivalries(world, data);
      evolveRivalries(world, data);
    }
  }
}

/** One turn a season, always in September, of this kind only; no minor episodes. */
function oneTurn(from: RivalryType, to: RivalryType): GameData {
  return dataWith((d) => {
    const e = d.balance.rivals.evolution;
    e.turns = e.turns.filter((t) => t.from === from && t.to === to);
    e.months = [9];
    e.changesPerSeason = { min: 1, max: 1 };
    e.episodeChance = { hatred: 0, rival: 0, friendly: 0, twinned: 0 };
  });
}

/** Only minor episodes, every time two fanbases meet. */
const onlyEpisodes = dataWith((d) => {
  const e = d.balance.rivals.evolution;
  e.changesPerSeason = { min: 0, max: 0 };
  e.episodeChance = { hatred: 1, rival: 1, friendly: 1, twinned: 1 };
});

describe('change of type in the history', () => {
  it('is written when the type changes, and only then', () => {
    const { world } = setup();
    setRivalry(world, real, 'atalanda', US, 0);
    changeRivalry(world, real, US, 'atalanda', 'insult');
    expect(rivalry(world, US, 'atalanda').history.at(-1)).not.toHaveProperty('change');
    changeRivalry(world, real, US, 'atalanda', 'bannerStolen');
    expect(rivalry(world, US, 'atalanda').history.at(-1)!.change).toEqual({ from: 'neutral', to: 'rival' });
  });

  it('is not repeated when the value drifted back in silence', () => {
    const { world } = setup();
    setRivalry(world, real, US, 'atalanda', -65);
    changeRivalry(world, real, US, 'atalanda', 'clashWon');
    const r = rivalry(world, US, 'atalanda');
    expect(r.history.at(-1)!.change).toEqual({ from: 'rival', to: 'hatred' });
    while (r.type === 'hatred') driftRivalries(world, real);
    expect(r.history).toHaveLength(1);
    changeRivalry(world, real, US, 'atalanda', 'clashWon');
    expect(r.type).toBe('hatred');
    expect(r.history).toHaveLength(2);
    expect(r.history.at(-1)).not.toHaveProperty('change');
    // Another type in between: from then on hatred is news again.
    changeRivalry(world, real, US, 'atalanda', 'solidarity');
    expect(r.history.at(-1)!.change).toEqual({ from: 'hatred', to: 'rival' });
    changeRivalry(world, real, US, 'atalanda', 'bannerStolen');
    expect(r.history.at(-1)!.change).toEqual({ from: 'rival', to: 'hatred' });
  });
});

describe('minor episodes', () => {
  it('happen only between fanbases that met this month and are not neutral', () => {
    const { world } = setup(onlyEpisodes);
    const date = '2026-09-13';
    goTo(world, '2026-09-30');
    const neutral: [string, string] = ['barri', 'comasca'];
    expect(getRivalry(world, real, ...neutral).type).toBe('neutral');
    onlyMatches(world, [['lazium', 'romula'], ['genuense', 'atalanda'], ['triestinia', 'lazium'], neutral], date);
    evolveRivalries(world, onlyEpisodes);
    expect(rivalry(world, 'lazium', 'romula').history).toEqual([
      { date: world.date, kind: 'incident', delta: real.balance.rivals.events.incident.value },
    ]);
    for (const [x, y] of [['genuense', 'atalanda'], ['triestinia', 'lazium']] as const)
      expect(rivalry(world, x, y).history).toEqual([
        { date: world.date, kind: 'visit', delta: real.balance.rivals.events.visit.value },
      ]);
    expect(rivalry(world, ...neutral)).toBeUndefined();
    expect(others(world).filter((r) => r.history.length > 0)).toHaveLength(3);
  });

  it('not for a match of another month or still to be played', () => {
    const { world } = setup(onlyEpisodes);
    goTo(world, '2026-09-30');
    onlyMatches(world, [['lazium', 'romula']], '2026-08-30');
    evolveRivalries(world, onlyEpisodes);
    onlyMatches(world, [['lazium', 'romula']], '2026-09-20', false);
    evolveRivalries(world, onlyEpisodes);
    expect(others(world).every((r) => r.history.length === 0)).toBe(true);
  });

  it('never push the value, or the base, out of the current type', () => {
    const heavy = structuredClone(onlyEpisodes);
    heavy.balance.rivals.events.incident = { value: -200, base: -200 };
    heavy.balance.rivals.events.visit = { value: 200, base: 200 };
    for (const data of [onlyEpisodes, heavy]) {
      const { world } = setup(data);
      const pairs: [string, string][] = [['lazium', 'romula'], ['carrarina', 'spetia'], ['lazium', 'triestinia']];
      const before = pairs.map((p) => rivalry(world, ...p).type);
      expect(before).toEqual(['hatred', 'rival', 'friendly']);
      onlyMatches(world, pairs, '2026-09-13');
      goTo(world, '2026-09-30');
      for (let i = 0; i < 30; i++) evolveRivalries(world, data);
      pairs.forEach((p, i) => {
        const r = rivalry(world, ...p);
        expect([r.type, rivalryType(data, r.value), rivalryType(data, r.base)]).toEqual([before[i], before[i], before[i]]);
      });
      expect(changesOf(others(world))).toEqual([]);
    }
  });
});

describe('turns: the calendar', () => {
  it('between min and max a season, only in the months of the balance, always the same', () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 20; seed++)
      for (let season = 2026; season < 2036; season++) {
        const byMonth = Array.from({ length: 12 }, (_, i) => turnsOfMonth(real, seed, season, i + 1));
        byMonth.forEach((turns, i) => {
          if (!cfg.months.includes(i + 1)) expect(turns).toEqual([]);
          expect(turnsOfMonth(real, seed, season, i + 1)).toEqual(turns);
        });
        const n = byMonth.flat().length;
        expect(new Set(byMonth.flat()).size).toBe(n);
        expect(n).toBeGreaterThanOrEqual(cfg.changesPerSeason.min);
        expect(n).toBeLessThanOrEqual(cfg.changesPerSeason.max);
        counts.add(n);
      }
    expect(counts.size).toBe(cfg.changesPerSeason.max - cfg.changesPerSeason.min + 1);
  });

  it('ten seasons: as many changes as planned, never of the followed fanbase, never twice too soon', () => {
    for (const seed of [1, 2]) {
      const { world } = setup(real, seed);
      const own = () => Object.values(world.rivalries).filter((r) => r.a === US || r.b === US);
      // Months of play with us in the calendar: our pairs only drift.
      const before = structuredClone(own());
      evolveSeasons(world, real, 2026, 10);
      expect(own()).toEqual(before);
      const changes = changesOf(others(world));
      for (let s = 2026; s < 2036; s++) {
        const planned = cfg.months.flatMap((m) => turnsOfMonth(real, world.seed, s, m)).length;
        const done = changes.filter(({ h }) => h.date > `${s}-07-01` && h.date < `${s + 1}-07-01`);
        expect(done.length, `season ${s}`).toBe(planned);
      }
      for (const r of others(world)) {
        expect(r.type).toBe(rivalryType(real, r.value));
        const dates = r.history.filter((h) => h.change).map((h) => Number(h.date.slice(0, 4)) - (h.date.slice(5) < '07' ? 1 : 0));
        dates.slice(1).forEach((d, i) => expect(d - dates[i]!).toBeGreaterThan(cfg.restSeasons));
      }
    }
  });
});

describe('turns: which pair and what happens', () => {
  /** A pair of the wanted type, never ours. */
  const example: Record<RivalryType, [string, string]> = {
    twinned: ['genuense', 'neapolis'],
    friendly: ['lazium', 'triestinia'],
    neutral: ['barri', 'comasca'],
    rival: ['carrarina', 'spetia'],
    hatred: ['lazium', 'romula'],
  };
  const middle: Record<RivalryType, RivalryType[]> = {
    twinned: ['friendly'], friendly: ['twinned', 'neutral'], neutral: ['friendly', 'rival'],
    rival: ['neutral', 'hatred'], hatred: ['rival'],
  };

  it('every step between neighbouring types is in the balance', () => {
    const steps = RIVALRY_TYPES.flatMap((from) => middle[from].map((to) => `${from}>${to}`));
    expect(cfg.turns.map((t) => `${t.from}>${t.to}`).sort()).toEqual(steps.sort());
  });

  it.each(cfg.turns.map((t) => [t.from, t.to] as const))('%s -> %s', (from, to) => {
    const data = oneTurn(from, to);
    const { world } = setup(data);
    const pair = example[from];
    onlyMatches(world, [pair], '2026-09-13');
    // Only this pair can be drawn, also among those that need no match.
    for (const r of others(world)) if (r.type === from && pairKey(r.a, r.b) !== pairKey(...pair)) setRivalry(world, data, r.a, r.b, 0);
    const before = getRivalry(world, data, ...pair).value;
    goTo(world, '2026-09-30');
    evolveRivalries(world, data);
    const r = rivalry(world, ...pair);
    const t = data.balance.rivals.thresholds;
    const targets: Record<string, number> = {
      'rival>hatred': t.hatred - cfg.turnMargin, 'neutral>rival': t.rival - cfg.turnMargin,
      'friendly>neutral': t.friendly - cfg.turnMargin, 'twinned>friendly': t.twinned - cfg.turnMargin,
      'hatred>rival': t.hatred + cfg.turnMargin, 'rival>neutral': t.rival + cfg.turnMargin,
      'neutral>friendly': t.friendly + cfg.turnMargin, 'friendly>twinned': t.twinned + cfg.turnMargin,
    };
    const target = targets[`${from}>${to}`]!;
    const worse = RIVALRY_TYPES.indexOf(to) > RIVALRY_TYPES.indexOf(from);
    const kind = to === 'rival' || to === 'hatred' ? (worse ? 'incident' : 'truce') : worse ? 'breakup' : to === 'neutral' ? 'truce' : 'solidarity';
    expect(r).toMatchObject({ value: target, base: target, type: to });
    expect(r.history).toHaveLength(1);
    expect(r.history[0]).toMatchObject({ date: world.date, kind, change: { from, to } });
    expect(r.history[0]!.delta).toBeCloseTo(target - before, 5);
    expect(changesOf(others(world))).toHaveLength(1);
  });

  it('hatred, rivalry and neutrality need a match this month; friends do not', () => {
    for (const { from, to } of cfg.turns) {
      const data = oneTurn(from, to);
      const { world } = setup(data);
      onlyMatches(world, [], '2026-09-13');
      goTo(world, '2026-09-30');
      evolveRivalries(world, data);
      expect(changesOf(others(world)).length, `${from} -> ${to}`).toBe(from === 'friendly' || from === 'twinned' ? 1 : 0);
    }
  });

  it('a pair that changed rests, then can change again', () => {
    const data = oneTurn('friendly', 'neutral');
    const { world } = setup(data);
    const [a, b] = example.friendly;
    for (const r of others(world)) if (r.type === 'friendly' && pairKey(r.a, r.b) !== pairKey(a, b)) setRivalry(world, data, r.a, r.b, 0);
    onlyMatches(world, [], '2026-09-13');
    const r = rivalry(world, a, b);
    r.history.push({ date: '2027-05-31', kind: 'solidarity', delta: 10, change: { from: 'neutral', to: 'friendly' } });
    for (let s = 2026; s <= 2026 + cfg.restSeasons; s++) {
      goTo(world, `${s}-09-30`);
      if (s > 2026) evolveRivalries(world, data);
      expect(r.type).toBe('friendly');
    }
    goTo(world, `${2027 + cfg.restSeasons}-09-30`);
    evolveRivalries(world, data);
    expect(r.type).toBe('neutral');
  });

  it('pairs near the threshold change far more often than deep ones', () => {
    const data = oneTurn('hatred', 'rival');
    let near = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { world } = setup(data, seed);
      setRivalry(world, data, 'lazium', 'romula', -95);
      setRivalry(world, data, 'cesenate', 'arimino', -71);
      onlyMatches(world, [['lazium', 'romula'], ['cesenate', 'arimino']], '2026-09-13');
      goTo(world, '2026-09-30');
      evolveRivalries(world, data);
      if (rivalry(world, 'cesenate', 'arimino').type === 'rival') near++;
      else expect(rivalry(world, 'lazium', 'romula').type).toBe('rival');
    }
    expect(near).toBeGreaterThan(48);
  });
});

describe('determinism', () => {
  it('same seed, same state; the order of the keys does not matter; no engine RNG', () => {
    const run = (shuffle: boolean) => {
      const ctx = setup(real, 11);
      if (shuffle) {
        ctx.world.rivalries = Object.fromEntries(Object.entries(ctx.world.rivalries).reverse());
        ctx.world.football.leagues.reverse();
        for (const t of allTables(ctx.world)) t.rounds.reverse();
      }
      const rng = structuredClone(ctx.rng.getState());
      evolveSeasons(ctx.world, real, 2026, 5);
      expect(ctx.rng.getState()).toEqual(rng);
      return ctx.world.rivalries;
    };
    const first = run(false);
    expect(changesOf(Object.values(first)).length).toBeGreaterThan(0);
    expect(run(false)).toEqual(first);
    expect(run(true)).toEqual(first);
  });
});

describe('news the day after', () => {
  const NEWS = ['news', 'rivals'].join('.');
  const news = (world: World) => world.news.filter((n) => n.titleKey.startsWith(`${NEWS}.`));

  function nextDays(ctx: TestContext, days: number): void {
    for (let i = 0; i < days; i++) {
      ctx.setDate(addDays(ctx.world.date, 1));
      rivalsSystem.onDayStart!(ctx);
    }
  }

  it('ours: important, once, with the followed club first', () => {
    const ctx = setup();
    const { world } = ctx;
    setRivalry(world, real, US, 'atalanda', -65);
    changeRivalry(world, real, US, 'atalanda', 'clashLost');
    rivalsSystem.onDayStart!(ctx);
    expect(news(world)).toEqual([]);
    nextDays(ctx, 3);
    expect(news(world)).toHaveLength(1);
    const [item] = news(world);
    expect(item!.titleKey.startsWith(`${NEWS}.worse-hatred.title`)).toBe(true);
    expect(item!.bodyKey.startsWith(`${NEWS}.worse-hatred.body`)).toBe(true);
    expect(item).toMatchObject({
      date: addDays(real.balance.time.startDate, 1),
      scope: 'national',
      important: true,
      params: { club: clubDef(real, US).name, other: clubDef(real, 'atalanda').name },
    });
  });

  it('the others: not important; no news without a change of type', () => {
    const ctx = setup();
    const { world } = ctx;
    changeRivalry(world, real, 'lazium', 'romula', 'insult');
    changeRivalry(world, real, 'genuense', 'neapolis', 'breakup');
    nextDays(ctx, 2);
    expect(news(world)).toHaveLength(1);
    expect(news(world)[0]!.titleKey).toContain('worse-friendly');
    expect(news(world)[0]).toMatchObject({
      important: false,
      params: { club: clubDef(real, 'genuense').name, other: clubDef(real, 'neapolis').name },
    });
  });

  it('every step has its key', () => {
    for (const { from, to } of cfg.turns) {
      const ctx = setup();
      const r = Object.values(ctx.world.rivalries)[0]!;
      r.history.push({ date: ctx.world.date, kind: 'truce', delta: 0, change: { from, to } });
      nextDays(ctx, 1);
      const better = RIVALRY_TYPES.indexOf(to) < RIVALRY_TYPES.indexOf(from);
      expect(news(ctx.world).map((n) => n.titleKey.split('.')[2])).toEqual([`${better ? 'better' : 'worse'}-${to}`]);
    }
  });

  it('two steps on the same day make one news, from the first type to the last', () => {
    const ctx = setup();
    setRivalry(ctx.world, real, US, 'atalanda', -25);
    changeRivalry(ctx.world, real, US, 'atalanda', 'bannerStolen');
    changeRivalry(ctx.world, real, US, 'atalanda', 'clashWon');
    expect(changesOf([rivalry(ctx.world, US, 'atalanda')])).toHaveLength(2);
    nextDays(ctx, 2);
    expect(news(ctx.world).map((n) => n.titleKey.split('.')[2])).toEqual(['worse-hatred']);
  });
});

describe('getFanbases', () => {
  it('ours first in the pair, newest first in the history, changes sorted, no silent neutrals', () => {
    const { world } = setup();
    goTo(world, '2026-10-01');
    changeRivalry(world, real, 'atalanda', US, 'insult');
    goTo(world, '2026-10-05');
    changeRivalry(world, real, 'lazium', 'romula', 'insult');
    changeRivalry(world, real, 'atalanda', US, 'bannerStolen');
    goTo(world, '2026-11-02');
    changeRivalry(world, real, 'genuense', 'neapolis', 'breakup');
    setRivalry(world, real, 'barri', 'comasca', 0);

    const view = getFanbases(world, real);
    expect(view.followedClubId).toBe(US);
    for (const p of view.pairs) {
      const ours = p.key.split('|').includes(US);
      expect(p.own).toBe(ours);
      if (ours) expect(p.a.club.id).toBe(US);
      else expect(p.a.club.name < p.b.club.name).toBe(true);
      expect(p.type !== 'neutral' || p.history.length > 0).toBe(true);
      const dates = p.history.map((h) => h.date);
      expect(dates).toEqual([...dates].sort().reverse());
    }
    expect(view.pairs.map((p) => p.value)).toEqual(view.pairs.map((p) => p.value).sort((x, y) => y - x));
    expect(view.pairs.some((p) => p.key === pairKey('barri', 'comasca'))).toBe(false);
    const mine = view.pairs.find((p) => p.key === pairKey(US, 'atalanda'))!;
    expect(mine.history.map((h) => h.kind)).toEqual(['bannerStolen', 'insult']);
    expect(mine.history[1]!.change).toBeNull();
    expect(view.changes.map((c) => [c.key, c.date, c.from, c.to, c.own])).toEqual([
      [pairKey('genuense', 'neapolis'), '2026-11-02', 'twinned', 'friendly', false],
      [pairKey(US, 'atalanda'), '2026-10-05', 'neutral', 'rival', true],
    ]);
  });
});

describe('the value shown', () => {
  it('never contradicts the type: -69.6 is a rivalry and does not read -70', () => {
    const { world } = testContext(real, 5);
    const [x, y] = Object.keys(world.clubs).filter((id) => id !== world.followedClubId) as [string, string];
    for (const [value, shown, type] of [[-69.6, -69, 'rival'], [-70.4, -70, 'hatred'], [69.6, 69, 'friendly'], [-30.4, -30, 'rival']] as const) {
      setRivalry(world, real, x, y, value);
      expect(getFanbases(world, real).pairs.find((p) => p.key === pairKey(x, y))).toMatchObject({ value: shown, type });
    }
  });
});

describe('a career already started', () => {
  it('loads (history without changes) and evolves from there, three seasons', { timeout: 120_000 }, async () => {
    const before = GameEngine.newGame(31, real, {}, { followedClubId: US });
    for (let i = 0; i < 5; i++) before.advanceOneDay();
    const saved = before.world as World;
    rivalry(saved, US, 'modenese').history.push({ date: '2026-07-03', kind: 'insult', delta: -6 });
    const file = await importSaveFile(await exportSaveFile(createSaveFile(before.exportWorld())));
    const engine = GameEngine.fromWorld(file.world, real);
    const world = engine.world as World;
    expect(rivalry(world, US, 'modenese').history).toEqual([{ date: '2026-07-03', kind: 'insult', delta: -6 }]);

    const seen = new Set<string>();
    while (world.date < '2029-07-01') {
      answerPending(engine);
      engine.advanceOneDay();
      for (const n of world.news) if (n.titleKey.startsWith('news.rivals.')) seen.add(`${n.date} ${String(n.params.club)}-${String(n.params.other)}`);
    }
    // A stolen pezza also changes ties, out of the plan of the season (sim/banners).
    const changes = changesOf(others(world)).filter(({ h }) => !['bannerStolen', 'bannerBurned', 'sided'].includes(h.kind));
    for (const s of [2026, 2027, 2028]) {
      const n = changes.filter(({ h }) => h.date > `${s}-07-01` && h.date < `${s + 1}-07-01`).length;
      expect(n, `season ${s}`).toBeGreaterThanOrEqual(cfg.changesPerSeason.min);
      expect(n, `season ${s}`).toBeLessThanOrEqual(cfg.changesPerSeason.max);
    }
    for (const { r, h } of changes)
      expect(seen.has(`${addDays(h.date, 1)} ${clubDef(real, r.a).name}-${clubDef(real, r.b).name}`)).toBe(true);
    expect(others(world).some((r) => r.history.some((h) => h.kind === 'incident' && !h.change))).toBe(true);
    getFanbases(world, real);
  });
});
