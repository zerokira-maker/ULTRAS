import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { GameEngine } from '@/core/engine';
import { Rng } from '@/core/rng';
import { weekday } from '@/core/date';
import { createWorld, type World } from '@/core/world';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { UltrasDb } from '@/save/db';
import { SaveStore } from '@/save/saveStore';
import { createSimService } from '@/worker/simService';
import { loadGameData } from '@/data/loader';
import { rawGameData } from '@/data';
import it_ from '@/i18n/it.json';
import { doubleRoundRobin, planLeagueDates, leagueWindow } from '@/sim/football/fixtures';
import { expectedGoals, homeAdvantage, newShootout, shootoutKick } from '@/sim/football/matchEngine';
import { simulateLiveMatch, type LiveMatchSetup } from '@/sim/football/liveEngine';
import { engineConfig } from '@/sim/football/day';
import { computeStandings } from '@/sim/football/standings';
import { firstPlayoffRound, pairBestVsWorst } from '@/sim/football/knockout';
import { sackProbability } from '@/sim/football/coach';
import { allMatches } from '@/sim/football/state';
import { getClub, getCompetitionIndex, getStandings, listClubs } from '@/sim/football/queries';
import type { LeagueTable, MatchResult } from '@/sim/football/types';
import { answerPending, realData } from './helpers';

const data = realData();
const fb = data.balance.football;

function playUntil(engine: GameEngine, date: string): void {
  while (engine.world.date < date) engine.advanceOneDay();
}

function res(home: number, away: number): MatchResult {
  return { home, away, aet: false, pens: null, winnerId: null };
}

describe('fixtures', () => {
  it('double round robin: 38 rounds, everyone once per round, each pair home and away', () => {
    const teams = Array.from({ length: 20 }, (_, i) => `t${i}`);
    const rounds = doubleRoundRobin(teams);
    expect(rounds).toHaveLength(38);
    for (const round of rounds) {
      expect(new Set(round.flat()).size).toBe(20);
    }
    const pairs = new Set(rounds.flat().map(([h, a]) => `${h}>${a}`));
    expect(pairs.size).toBe(380);
    for (const a of teams) for (const b of teams) if (a !== b) expect(pairs.has(`${a}>${b}`)).toBe(true);
    // Return leg = first leg with venues swapped, same order.
    expect(rounds[19]).toEqual(rounds[0]?.map(([h, a]) => [a, h]));
  });

  it('league dates: one per round, inside the window, outside breaks and cup dates', () => {
    const cupDates = new Set(['2026-09-23', '2026-10-28']);
    for (const tier of [1, 2, 3]) {
      const dates = planLeagueDates(data, 2026, tier, 38, cupDates);
      const { start, end } = leagueWindow(data, 2026, tier);
      expect(dates).toHaveLength(38);
      expect(new Set(dates).size).toBe(38);
      expect(dates).toEqual(dates.slice().sort());
      for (const d of dates) {
        expect(d >= start && d <= end).toBe(true);
        expect([fb.calendar.weekendDay, fb.calendar.midweekDay]).toContain(weekday(d));
        expect(cupDates.has(d)).toBe(false);
      }
      expect(dates.some((d) => d >= '2026-12-26' && d <= '2027-01-04')).toBe(false);
    }
    // Top tiers stop for national-team windows, CH does not.
    expect(planLeagueDates(data, 2026, 1, 38, cupDates)).not.toContain('2026-09-06');
  });
});

describe('result engine', () => {
  it('home advantage: base without support, sez. 16.4 formula with support, capped', () => {
    const cfg = fb.match.homeAdvantage;
    expect(homeAdvantage(cfg, null)).toBe(cfg.base);
    expect(homeAdvantage(cfg, { home: 50, away: 50 })).toBeCloseTo(cfg.base - cfg.supportReduction * 0.5);
    expect(homeAdvantage({ base: 1, supportReduction: 0, cap: 0.4 }, { home: 100, away: 0 })).toBe(0.4);
    expect(homeAdvantage(cfg, { home: 0, away: 100 })).toBeGreaterThanOrEqual(0);
  });

  it('expected goals: symmetric on neutral ground, stronger side scores more', () => {
    const even = expectedGoals(fb.match, 60, 60, 0);
    expect(even.home).toBeCloseTo(fb.match.baseGoals);
    expect(even.away).toBeCloseTo(fb.match.baseGoals);
    const strong = expectedGoals(fb.match, 80, 50, 0);
    expect(strong.home).toBeGreaterThan(strong.away);
    const withHome = expectedGoals(fb.match, 60, 60, 0.2);
    expect(withHome.home).toBeGreaterThan(withHome.away);
  });

  /** Synthetic engine setup (no squads, fixed support). */
  const setupFor = (i: number, h: number, a: number, over: Partial<LiveMatchSetup> = {}): LiveMatchSetup => ({
    matchId: `t-${i}`,
    date: '2026-09-01',
    kickoff: '15:00',
    kind: 'league',
    competitionId: 'serie-ah',
    neutral: false,
    knockout: false,
    drawWinner: null,
    detailed: false,
    seed: 1000 + i,
    home: { clubId: 'h', strength: h, coachQuality: 10, squad: [], support: 45 },
    away: { clubId: 'a', strength: a, coachQuality: 10, squad: [], support: 38 },
    ...over,
  });

  it('plausible league averages over many matches', () => {
    const rng = Rng.fromSeed(11);
    let goals = 0;
    let home = 0;
    let draws = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const r = simulateLiveMatch(engineConfig(data), setupFor(i, rng.int(55, 85), rng.int(55, 85))).result!;
      goals += r.home + r.away;
      if (r.home > r.away) home += 1;
      if (r.home === r.away) draws += 1;
    }
    expect(goals / N).toBeGreaterThan(2.2);
    expect(goals / N).toBeLessThan(3.1);
    expect(home / N).toBeGreaterThan(0.38);
    expect(draws / N).toBeGreaterThan(0.2);
  });

  it('knockouts always produce a winner; shoot-outs never end level', () => {
    const rng = Rng.fromSeed(5);
    for (let i = 0; i < 500; i++) {
      const r = simulateLiveMatch(
        engineConfig(data),
        setupFor(i, 60, 60, { neutral: true, knockout: true, kind: 'cup' }),
      ).result!;
      expect(['h', 'a']).toContain(r.winnerId);
      if (r.pens) expect(r.pens[0]).not.toBe(r.pens[1]);
      if (r.pens) expect(r.aet).toBe(true);
      const so = newShootout();
      while (!shootoutKick(fb.match.penalties, so, rng.float()).decided);
      expect(so.score[0]).not.toBe(so.score[1]);
    }
    // higherSeed rule: a draw sends the designated side through without extra time.
    for (let i = 0; i < 200; i++) {
      const r = simulateLiveMatch(
        engineConfig(data),
        setupFor(i, 60, 60, { knockout: true, kind: 'playoff', drawWinner: 'away' }),
      ).result!;
      if (r.home === r.away) expect(r.winnerId).toBe('a');
      expect(r.aet).toBe(false);
    }
  });
});

describe('standings and tiebreakers', () => {
  const table = (results: [string, string, number, number][]): LeagueTable => ({
    id: 't',
    leagueId: 'serie-ah',
    poolId: null,
    clubIds: ['a', 'b', 'c', 'd'],
    rounds: results.map(([h, a, hg, ag], i) => ({
      n: i + 1,
      date: '2026-09-01',
      matches: [
        {
          id: `m${i}`,
          date: '2026-09-01',
          kickoff: '15:00',
          home: h,
          away: a,
          neutral: false,
          result: res(hg, ag),
        },
      ],
    })),
  });

  it('head-to-head beats goal difference', () => {
    // a and b both 3 points; a has the better GD, but b won the direct match.
    const t = table([
      ['b', 'a', 1, 0],
      ['a', 'c', 5, 0],
      ['d', 'b', 3, 0],
    ]);
    const rows = computeStandings(t, fb, 'salt');
    const pos = (id: string) => rows.find((r) => r.clubId === id)?.pos;
    expect(pos('b')).toBeLessThan(pos('a') as number);
  });

  it('goal difference, then goals for, then a stable lot', () => {
    const t = table([
      ['a', 'c', 3, 0],
      ['b', 'd', 2, 1],
    ]);
    const rows = computeStandings(t, fb, 'salt');
    expect(rows.map((r) => r.clubId).slice(0, 2)).toEqual(['a', 'b']);
    expect(rows[0]).toMatchObject({ played: 1, won: 1, points: 3, gd: 3, form: ['W'] });
    // Same input, same lot.
    const empty = table([]);
    expect(computeStandings(empty, fb, 'x').map((r) => r.clubId)).toEqual(
      computeStandings(empty, fb, 'x').map((r) => r.clubId),
    );
  });
});

describe('knockout brackets', () => {
  it('playoff byes go to the best seeds, best vs worst pairing', () => {
    const six = ['s1', 's2', 's3', 's4', 's5', 's6'];
    expect(firstPlayoffRound(six, 1)).toEqual({
      byes: ['s1', 's2'],
      pairs: [
        ['s3', 's6'],
        ['s4', 's5'],
      ],
    });
    const twelve = Array.from({ length: 12 }, (_, i) => `s${i + 1}`);
    const r = firstPlayoffRound(twelve, 1);
    expect(r.byes).toEqual(['s1', 's2', 's3', 's4']);
    expect(r.pairs).toHaveLength(4);
    expect(pairBestVsWorst(['a', 'b', 'c', 'd'])).toEqual([
      ['a', 'd'],
      ['b', 'c'],
    ]);
  });

  it('coach sacking probability grows with the gap and with impatience', () => {
    const rule = fb.coachSacking.seasonEnd;
    const neutral = fb.coachSacking.patienceNeutral;
    const max = fb.attributeScale.max;
    expect(sackProbability(rule, 0, neutral, neutral, max)).toBeCloseTo(rule.base);
    expect(sackProbability(rule, 8, neutral, neutral, max)).toBeGreaterThan(
      sackProbability(rule, 3, neutral, neutral, max),
    );
    expect(sackProbability(rule, 8, 3, neutral, max)).toBeGreaterThan(
      sackProbability(rule, 8, 18, neutral, max),
    );
    expect(sackProbability(rule, 50, 1, neutral, max)).toBeLessThanOrEqual(1);
  });
});

describe('football world and seasons', () => {
  it('generates 100 clubs with staff and 5-6 key footballers, 20/20/60 split', () => {
    const world = createWorld(3, data);
    expect(Object.keys(world.clubs)).toHaveLength(100);
    for (const club of Object.values(world.clubs)) {
      expect(club.footballerIds.length).toBeGreaterThanOrEqual(fb.squad.keyFootballers.min);
      expect(club.footballerIds.length).toBeLessThanOrEqual(fb.squad.keyFootballers.max);
      expect(club.coach.quality).toBeGreaterThanOrEqual(1);
    }
    const sizes = world.football.leagues.map((l) => l.tables.map((t) => t.clubIds.length));
    expect(sizes).toEqual([[20], [20], [20, 20, 20]]);
    for (const t of world.football.leagues.flatMap((l) => l.tables)) expect(t.rounds).toHaveLength(38);
    expect(world.football.cup.rounds[0]?.matches).toHaveLength(24);
    expect(new Set(world.football.cup.rounds.flatMap((r) => r.entrants)).size).toBe(64);
  });

  it('a full season: cup winner, playoffs, promotions and relegations keep league sizes', () => {
    const engine = GameEngine.newGame(21, data);
    playUntil(engine, '2027-06-30');
    const w = engine.world as World;
    for (const loc of allMatches(w)) {
      expect(loc.match.result).not.toBeNull();
      if (loc.kind !== 'league') expect(loc.match.result?.winnerId).not.toBeNull();
    }
    expect(w.football.cup.winnerId).not.toBeNull();
    expect(w.football.playoffs.map((p) => [p.leagueId, p.winnerIds.length]).sort()).toEqual([
      ['serie-bh', 1],
      ['serie-ch', 1],
    ]);
    engine.advanceOneDay(); // season end -> 2027-07-01
    const h = w.football.history[0];
    expect(h?.season).toBe(2026);
    const moves = (list: { from: string; via: string }[], from: string) =>
      list.filter((m) => m.from === from);
    expect(moves(h?.relegated ?? [], 'serie-ah')).toHaveLength(3);
    expect(moves(h?.promoted ?? [], 'serie-bh')).toHaveLength(3);
    expect(moves(h?.promoted ?? [], 'serie-bh').filter((m) => m.via === 'playoff')).toHaveLength(1);
    expect(moves(h?.relegated ?? [], 'serie-bh')).toHaveLength(4);
    expect(moves(h?.promoted ?? [], 'serie-ch')).toHaveLength(4);
    expect(moves(h?.relegated ?? [], 'serie-ch')).toHaveLength(0);
    expect(w.football.season).toBe(2027);
    const sizes = w.football.leagues.map((l) => l.tables.map((t) => t.clubIds.length));
    expect(sizes).toEqual([[20], [20], [20, 20, 20]]);
    // Moved clubs play in their new league.
    for (const m of h?.promoted ?? []) expect(w.clubs[m.clubId]?.leagueId).toBe(m.to);
    for (const m of h?.relegated ?? []) expect(w.clubs[m.clubId]?.leagueId).toBe(m.to);
    // Only final tables are archived.
    expect(h?.tables).toHaveLength(5);
    expect(h?.tables[0]?.rows).toHaveLength(20);
  });

  it('the followed club matches go to the agenda and stop Continue', () => {
    const chClub = data.world.clubs.clubs.find((c) => c.startLeagueId.startsWith('serie-ch'))?.id as string;
    const engine = GameEngine.newGame(8, data, {}, { followedClubId: chClub });
    const w = engine.world as World;
    expect(w.followedClubId).toBe(chClub);
    const matchEntries = w.agenda.filter((e) => e.kind === 'match');
    expect(matchEntries.length).toBeGreaterThanOrEqual(38);
    for (const e of matchEntries) expect(e.labelKey).toMatch(/^agenda\./);
    const first = matchEntries[0];
    expect(engine.getSnapshot().followedClub.id).toBe(chClub);
    engine.continue(); // monthly report of July
    answerPending(engine);
    let res = engine.continue();
    while (!res.stoppedBy.includes('matchday')) {
      answerPending(engine);
      res = engine.continue();
    }
    expect(res.snapshot.date).toBe(first?.date);
  });

  it('queries return view models for the UI', () => {
    const engine = GameEngine.newGame(2, data);
    playUntil(engine, '2026-10-01');
    const w = engine.world as World;
    const idx = getCompetitionIndex(w, data);
    expect(idx.leagues.map((l) => l.tables.length)).toEqual([1, 1, 3]);
    const st = getStandings(w, data, idx.followedTableId);
    expect(st.rows).toHaveLength(20);
    expect(st.rows.filter((r) => r.followed)).toHaveLength(1);
    expect(st.rows.at(-1)?.zone).toBe('relegation');
    expect(st.rows[0]?.played).toBeGreaterThan(0);
    const club = getClub(w, data, w.followedClubId);
    expect(club.footballers.length).toBeGreaterThanOrEqual(5);
    expect(club.lastMatches.length).toBeGreaterThan(0);
    expect(listClubs(null, data)).toHaveLength(100);
  });

  it('every cup round key has an i18n label', () => {
    const cupRound = (it_ as { football: { cupRound: Record<string, string> } }).football.cupRound;
    for (const r of fb.cup.rounds) expect(cupRound[r.key], r.key).toBeTruthy();
  });

  it('rejects an inconsistent cup or league configuration', () => {
    const bad = structuredClone(rawGameData) as unknown as {
      balance: { football: { cup: { rounds: { newEntrants: number }[] } } };
      world: { leagues: { leagues: { rules: { relegation: { direct: number } } }[] } };
    };
    (bad.balance.football.cup.rounds[0] as { newEntrants: number }).newEntrants = 47;
    (bad.world.leagues.leagues[0] as { rules: { relegation: { direct: number } } }).rules.relegation.direct =
      2;
    expect(() => loadGameData(bad as unknown as typeof rawGameData)).toThrow(/cup|relegates/);
  });
});

describe('save migration v1 -> v2', () => {
  it('generates the football world and replays the season up to the save date', () => {
    const world = GameEngine.newGame(4, data).exportWorld() as unknown as Record<string, unknown>;
    for (const k of ['followedClubId', 'clubs', 'footballers', 'football']) delete world[k];
    world.date = '2026-10-15';
    world.agenda = [];
    const file = parseSaveFile({ format: 'ultras-save', version: 1, world });
    const w = file.world;
    expect(w.followedClubId).toBeTruthy();
    for (const loc of allMatches(w)) {
      expect(loc.match.result === null).toBe(loc.match.date >= '2026-10-15');
    }
    expect(w.agenda.every((e) => e.date >= '2026-10-15')).toBe(true);
    expect(w.agenda.some((e) => e.kind === 'match')).toBe(true);
    // Agenda and state stay consistent after catchUpUntil: every upcoming match of the
    // followed club (all competitions drawn so far) has exactly one agenda entry, and
    // every match entry points to an existing, unplayed match.
    const upcoming = [...allMatches(w)]
      .map((l) => l.match)
      .filter((m) => m.result === null && (m.home === w.followedClubId || m.away === w.followedClubId));
    const refs = w.agenda.filter((e) => e.kind === 'match').map((e) => e.refId);
    expect(refs.slice().sort()).toEqual(upcoming.map((m) => m.id).sort());
    expect(new Set(refs).size).toBe(refs.length);
    // The cup advanced past the played rounds, and the date and season are untouched.
    for (const r of w.football.cup.rounds)
      if (r.date < '2026-10-15' && r.drawn) {
        expect(r.matches.every((m) => m.result !== null)).toBe(true);
      }
    expect(w.date).toBe('2026-10-15');
    expect(w.football.season).toBe(2026);
    // The migrated save runs.
    const engine = GameEngine.fromWorld(w, data);
    engine.continue();
    expect(JSON.parse(JSON.stringify(createSaveFile(engine.exportWorld()))).version).toBe(
      CURRENT_SAVE_VERSION,
    );
  });
});

describe('worker football API', () => {
  it('lists clubs before a game, validates the chosen club, answers queries', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('football-api')),
    });
    const clubs = await service.listClubs();
    expect(clubs).toHaveLength(100);
    await expect(service.newGame(1, { followedClubId: 'nope' })).rejects.toThrow(
      'error.football.unknownClub',
    );
    const chosen = clubs[30]?.id as string;
    const snap = await service.newGame(1, { followedClubId: chosen });
    expect(snap.followedClub.id).toBe(chosen);
    const fixtures = await service.getClubFixtures();
    expect(fixtures.length).toBeGreaterThanOrEqual(38);
    expect(fixtures.every((m) => m.involvesFollowed)).toBe(true);
    const idx = await service.getCompetitions();
    const round = await service.getRound(idx.followedTableId, 1);
    expect(round.matches).toHaveLength(10);
    expect((await service.getCup()).rounds).toHaveLength(fb.cup.rounds.length);
    expect(await service.getPlayoff('serie-bh')).toBeNull();
    expect((await service.getHonours()).cup).toEqual([]);
    await expect(service.getStandings('nope')).rejects.toThrow('error.football.unknownTable');
  });
});
