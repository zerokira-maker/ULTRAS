import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { EventBus } from '@/core/eventBus';
import { createWorld, type World } from '@/core/world';
import type { SimContext, SimEvents } from '@/core/system';
import { Rng } from '@/core/rng';
import { allMatches } from '@/sim/football/state';
import { registerFootballMessages } from '@/sim/football/messages';
import type { SeasonArchive } from '@/sim/football/types';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { realData } from './helpers';

const data = realData();
const SEEDS = [11, 202, 3033];
const SEASONS = 5;

interface Tally {
  matches: number;
  goals: number;
  homeWins: number;
  draws: number;
}

/** Plays `SEASONS` full seasons, tallying league matches just before each season closes. */
function runSeasons(seed: number): { world: World; tally: Tally; archives: SeasonArchive[] } {
  const engine = GameEngine.newGame(seed, data);
  const world = engine.world as World;
  const tally: Tally = { matches: 0, goals: 0, homeWins: 0, draws: 0 };
  for (let s = 0; s < SEASONS; s += 1) {
    const lastDay = `${world.football.season + 1}-06-30`;
    while (world.date < lastDay) engine.advanceOneDay();
    for (const loc of allMatches(world)) {
      if (loc.kind !== 'league') continue;
      const r = loc.match.result;
      expect(r).not.toBeNull();
      if (!r) continue;
      tally.matches += 1;
      tally.goals += r.home + r.away;
      if (r.home > r.away) tally.homeWins += 1;
      else if (r.home === r.away) tally.draws += 1;
    }
    engine.advanceOneDay(); // season end
  }
  return { world, tally, archives: world.football.history.slice() };
}

describe('multi-season simulation', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: ${SEASONS} seasons run clean with plausible statistics and consistent moves`, () => {
      const { world, tally, archives } = runSeasons(seed);
      expect(archives).toHaveLength(SEASONS);
      expect(world.football.season).toBe(2026 + SEASONS);

      const goalsPerMatch = tally.goals / tally.matches;
      expect(goalsPerMatch).toBeGreaterThanOrEqual(2.3);
      expect(goalsPerMatch).toBeLessThanOrEqual(3.0);
      expect(tally.homeWins / tally.matches).toBeGreaterThanOrEqual(0.4);
      expect(tally.homeWins / tally.matches).toBeLessThanOrEqual(0.48);
      expect(tally.draws / tally.matches).toBeGreaterThanOrEqual(0.22);
      expect(tally.draws / tally.matches).toBeLessThanOrEqual(0.32);

      for (const a of archives) {
        expect(a.tables).toHaveLength(5);
        for (const t of a.tables) {
          expect(t.rows).toHaveLength(20);
          for (const r of t.rows) {
            expect(r.played).toBe(38);
            expect(r.won + r.drawn + r.lost).toBe(38);
            expect(r.points).toBe(r.won * 3 + r.drawn);
          }
          // Goals scored equal goals conceded inside a table.
          expect(t.rows.reduce((n, r) => n + r.gf, 0)).toBe(t.rows.reduce((n, r) => n + r.ga, 0));
        }
        expect(a.cupWinnerId).not.toBeNull();
        const count = (list: { from: string }[], from: string) => list.filter((m) => m.from === from).length;
        // Whoever goes up from tier k+1 replaces whoever goes down from tier k.
        expect(count(a.promoted, 'serie-bh')).toBe(count(a.relegated, 'serie-ah'));
        expect(count(a.promoted, 'serie-ch')).toBe(count(a.relegated, 'serie-bh'));
        expect(count(a.relegated, 'serie-ah')).toBe(3);
        expect(count(a.relegated, 'serie-bh')).toBe(4);
        expect(count(a.promoted, 'serie-ah')).toBe(0);
        expect(count(a.relegated, 'serie-ch')).toBe(0);
      }

      const sizes = world.football.leagues.map((l) => l.tables.map((t) => t.clubIds.length));
      expect(sizes).toEqual([[20], [20], [20, 20, 20]]);
      expect(Object.keys(world.clubs)).toHaveLength(100);
    }, 120_000);
  }
});

describe('followed club inbox messages', () => {
  function context(followedClubId: string): {
    ctx: SimContext;
    world: World;
    emit: (season: number) => void;
  } {
    const world = createWorld(5, data, { followedClubId });
    const bus = new EventBus<SimEvents>();
    const rng = Rng.fromState(world.rngState);
    const ctx: SimContext = {
      world,
      data,
      rng,
      bus,
      get date() {
        return world.date;
      },
      interrupt: () => undefined,
    };
    registerFootballMessages(ctx);
    return { ctx, world, emit: (season) => bus.emit('football:seasonClosed', { season }) };
  }

  const rows = (ids: string[]) =>
    ids.map((clubId) => ({ clubId, played: 38, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 50 }));

  it('champion that is also promoted: season end, title and promotion', () => {
    const club = data.world.clubs.clubs.find((c) => c.startLeagueId === 'serie-bh')?.id as string;
    const { world, emit } = context(club);
    world.football.history.push({
      season: 2026,
      tables: [{ leagueId: 'serie-bh', poolId: null, rows: rows([club, 'x']) }],
      cupWinnerId: null,
      cupRunnerUpId: null,
      promoted: [{ clubId: club, from: 'serie-bh', to: 'serie-ah', via: 'direct' }],
      relegated: [],
    });
    emit(2026);
    const keys = world.inbox.map((m) => m.titleKey);
    expect(keys).toEqual([
      'inbox.football.seasonEnd.title',
      'inbox.football.title.title',
      'inbox.football.promoted.title',
    ]);
    expect(world.inbox[2]?.bodyKey).toBe('inbox.football.promoted.body.direct');
    expect(world.inbox[2]?.important).toBe(true);
    expect(world.inbox[0]?.params).toMatchObject({ pos: 1, season: '2026/27' });
  });

  it('relegation and playoff promotion pick the right texts; other clubs get nothing', () => {
    const club = data.world.clubs.clubs[0]?.id as string;
    const { world, emit } = context(club);
    world.football.history.push({
      season: 2026,
      tables: [{ leagueId: 'serie-ah', poolId: null, rows: rows(['x', 'y', club]) }],
      cupWinnerId: club,
      cupRunnerUpId: null,
      promoted: [],
      relegated: [{ clubId: club, from: 'serie-ah', to: 'serie-bh', via: 'direct' }],
    });
    emit(2026);
    expect(world.inbox.map((m) => m.titleKey)).toEqual([
      'inbox.football.seasonEnd.title',
      'inbox.football.relegated.title',
      'inbox.football.cupWon.title',
    ]);
    const other = context(club);
    other.world.football.history.push({
      season: 2026,
      tables: [{ leagueId: 'serie-ah', poolId: null, rows: rows(['x', 'y']) }],
      cupWinnerId: 'x',
      cupRunnerUpId: null,
      promoted: [{ clubId: 'x', from: 'serie-bh', to: 'serie-ah', via: 'playoff' }],
      relegated: [],
    });
    other.emit(2026);
    expect(other.world.inbox).toHaveLength(0);
    const playoff = context(club);
    playoff.world.football.history.push({
      season: 2026,
      tables: [],
      cupWinnerId: null,
      cupRunnerUpId: null,
      promoted: [{ clubId: club, from: 'serie-bh', to: 'serie-ah', via: 'playoff' }],
      relegated: [],
    });
    playoff.emit(2026);
    expect(playoff.world.inbox[0]?.bodyKey).toBe('inbox.football.promoted.body.playoff');
  });

  it('a real season close produces the season-end message for the followed club', () => {
    const club = data.world.clubs.clubs.find((c) => c.startLeagueId === 'serie-ah')?.id as string;
    const engine = GameEngine.newGame(9, data, {}, { followedClubId: club });
    const world = engine.world as World;
    while (world.football.season === 2026) engine.advanceOneDay();
    const titles = world.inbox.map((m) => m.titleKey);
    expect(titles).toContain('inbox.football.seasonEnd.title');
  }, 60_000);
});

describe('football i18n keys used by the UI', () => {
  const has = (tree: unknown, key: string) =>
    key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], tree) !==
    undefined;
  const keys = [
    ...['standings', 'results', 'fixtures', 'cup', 'honours', 'club'].map((s) => `nav.${s}`),
    ...['W', 'D', 'L'].map((f) => `football.form.${f}`),
    ...['promotion', 'playoff', 'relegation'].map((z) => `football.zone.${z}`),
    ...['pos', 'club', 'played', 'won', 'drawn', 'lost', 'gf', 'ga', 'gd', 'points', 'form'].flatMap((c) => [
      `standings.column.${c}.short`,
      `standings.column.${c}.long`,
    ]),
    ...['all', 'played', 'upcoming'].map((f) => `fixtures.filterOption.${f}`),
    ...['date', 'competition', 'opponent', 'venue', 'result', 'outcome'].map((c) => `fixtures.column.${c}`),
    ...['ambition', 'patience', 'temper', 'integrity'].map((c) => `club.character.${c}`),
    ...['position', 'name', 'age', 'rating', 'apps', 'goals'].map((c) => `club.column.${c}`),
    ...['GK', 'DF', 'MF', 'FW'].map((p) => `football.position.${p}`),
    ...['title', 'europe', 'promotion', 'playoff', 'midTable', 'survival'].map(
      (o) => `football.objective.${o}`,
    ),
    ...['seasonEnd', 'title', 'promoted', 'relegated', 'cupWon'].map((m) => `inbox.football.${m}.title`),
    ...['seasonEnd', 'title', 'relegated', 'cupWon'].map((m) => `inbox.football.${m}.body`),
    'inbox.football.promoted.body.direct',
    'inbox.football.promoted.body.playoff',
  ];
  it('exist in Italian and English', () => {
    expect(keys.filter((k) => !has(it_, k))).toEqual([]);
    expect(keys.filter((k) => !has(en, k))).toEqual([]);
  });
});
