import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { Rng } from '@/core/rng';
import { createWorld, type World } from '@/core/world';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { engineConfig, liveSetupFor, processFootballDay } from '@/sim/football/day';
import {
  advanceLiveMatch,
  createLiveMatch,
  simulateLiveMatch,
  type LiveMatchSetup,
} from '@/sim/football/liveEngine';
import { curvaFlow } from '@/sim/football/flow';
import type { LiveEvent } from '@/sim/football/liveTypes';
import { getMatchCentre } from '@/sim/football/liveViews';
import { allMatches, type MatchLocation } from '@/sim/football/state';
import { computeSupportIndex, supportIndexForMatch, supportTermsFor } from '@/sim/support';
import { realData } from './helpers';

const data = realData();
const cfg = engineConfig(data);

function leagueLocs(world: World): MatchLocation[] {
  return [...allMatches(world)].filter((l) => l.kind === 'league');
}

/** Advances day by day until the followed club plays today; returns the match id. */
function toMatchday(engine: GameEngine): string {
  for (let i = 0; i < 120; i++) {
    const e = engine.world.agenda.find((a) => a.kind === 'match' && a.date === engine.world.date);
    if (e?.refId) return e.refId;
    engine.advanceOneDay();
  }
  throw new Error('no matchday');
}

const eventsJson = (events: LiveEvent[]): string => JSON.stringify(events);

describe('live engine', () => {
  const world = createWorld(7, data);
  const loc = leagueLocs(world)[0] as MatchLocation;

  it('is deterministic: same seed and match => same events and result', () => {
    const a = simulateLiveMatch(cfg, liveSetupFor(world, data, loc, true));
    const b = simulateLiveMatch(cfg, liveSetupFor(world, data, loc, true));
    expect(a).toEqual(b);
    expect(a.result).not.toBeNull();
    const other = leagueLocs(world)[1] as MatchLocation;
    const c = simulateLiveMatch(cfg, liveSetupFor(world, data, other, true));
    expect(JSON.stringify(c.events)).not.toBe(JSON.stringify(a.events));
  });

  it('state survives JSON round trips mid-match (Simula = Gioca step by step)', () => {
    const straight = simulateLiveMatch(cfg, liveSetupFor(world, data, loc, true));
    let s = createLiveMatch(cfg, liveSetupFor(world, data, loc, true));
    for (let i = 0; i < 400 && s.period !== 'FT'; i++) {
      advanceLiveMatch(cfg, s, i % 3 === 0 ? { minutes: 4 } : { untilWeight: 2, minutes: 30 });
      s = JSON.parse(JSON.stringify(s));
    }
    expect(s).toEqual(straight);
  });

  it('detailed events are consistent with the result and the counters', () => {
    for (const l of leagueLocs(world).slice(0, 40)) {
      const s = simulateLiveMatch(cfg, liveSetupFor(world, data, l, true));
      const goals = s.events.filter((e) => e.kind === 'goal');
      expect(goals.filter((e) => e.side === 'home')).toHaveLength(s.result!.home);
      expect(goals.filter((e) => e.side === 'away')).toHaveLength(s.result!.away);
      expect(s.events.map((e) => e.seq)).toEqual(s.events.map((_, i) => i + 1));
      expect(s.events[0]).toMatchObject({ kind: 'periodStart', phase: 'H1' });
      expect(s.events[s.events.length - 1]).toMatchObject({ kind: 'fullTime', weight: 3 });
      const cards = s.events.filter((e) => e.kind === 'card');
      expect(cards.filter((e) => e.side === 'home' && e.color !== 'red')).toHaveLength(s.home.stats.yellow);
      expect(s.home.scorers.length).toBe(s.result!.home);
      for (const id of s.home.scorers)
        if (id !== null) expect(world.footballers[id]?.clubId).toBe(l.match.home);
      // Non-detailed: same result, no events.
      const quiet = simulateLiveMatch(cfg, liveSetupFor(world, data, l, false));
      expect(quiet.result).toEqual(s.result);
      expect(quiet.events).toHaveLength(0);
    }
  });

  it('knockouts: extra time and shoot-out events, always a winner', () => {
    const base = liveSetupFor(world, data, loc, true);
    let shootouts = 0;
    for (let i = 0; i < 300; i++) {
      const setup: LiveMatchSetup = {
        ...base,
        seed: 5000 + i,
        knockout: true,
        kind: 'cup',
        neutral: true,
        home: { ...base.home, strength: 60 },
        away: { ...base.away, strength: 60 },
      };
      const s = simulateLiveMatch(cfg, setup);
      expect([setup.home.clubId, setup.away.clubId]).toContain(s.result!.winnerId);
      if (s.result!.pens) {
        shootouts += 1;
        expect(s.result!.aet).toBe(true);
        const kicks = s.events.filter((e) => e.kind === 'shootoutKick');
        expect(kicks.length).toBeGreaterThanOrEqual(6);
        expect(s.events.some((e) => e.kind === 'periodStart' && e.phase === 'ET1')).toBe(true);
      }
    }
    expect(shootouts).toBeGreaterThan(10);
  });
});

describe('calibration (league fixtures, real worlds)', () => {
  it('goals, outcomes and match stats within realistic ranges over 1000+ matches', () => {
    let n = 0;
    const t = { goals: 0, home: 0, draw: 0, shots: 0, onTarget: 0, fouls: 0, yellow: 0, red: 0, corners: 0 };
    for (const seed of [21, 22]) {
      const world = createWorld(seed, data);
      for (const l of leagueLocs(world).slice(0, 600)) {
        const s = simulateLiveMatch(cfg, liveSetupFor(world, data, l, false));
        const r = s.result!;
        n += 1;
        t.goals += r.home + r.away;
        if (r.home > r.away) t.home += 1;
        else if (r.home === r.away) t.draw += 1;
        for (const k of ['home', 'away'] as const) {
          t.shots += s[k].stats.shots;
          t.onTarget += s[k].stats.onTarget;
          t.fouls += s[k].stats.fouls;
          t.yellow += s[k].stats.yellow;
          t.red += s[k].stats.red;
          t.corners += s[k].stats.corners;
        }
      }
    }
    expect(n).toBeGreaterThanOrEqual(1000);
    const avg = (v: number) => v / n;
    expect(avg(t.goals)).toBeGreaterThan(2.35);
    expect(avg(t.goals)).toBeLessThan(2.85);
    expect(avg(t.home)).toBeGreaterThan(0.4);
    expect(avg(t.home)).toBeLessThan(0.5);
    expect(avg(t.draw)).toBeGreaterThan(0.21);
    expect(avg(t.draw)).toBeLessThan(0.32);
    expect(1 - avg(t.home) - avg(t.draw)).toBeGreaterThan(0.23);
    expect(1 - avg(t.home) - avg(t.draw)).toBeLessThan(0.35);
    expect(avg(t.shots) / 2).toBeGreaterThan(10);
    expect(avg(t.shots) / 2).toBeLessThan(15);
    expect(avg(t.onTarget) / 2).toBeGreaterThan(3.5);
    expect(avg(t.onTarget) / 2).toBeLessThan(5.5);
    expect(avg(t.fouls)).toBeGreaterThan(20);
    expect(avg(t.fouls)).toBeLessThan(32);
    expect(avg(t.yellow)).toBeGreaterThan(3);
    expect(avg(t.yellow)).toBeLessThan(5.5);
    expect(avg(t.red)).toBeLessThan(0.35);
    expect(avg(t.corners)).toBeGreaterThan(7);
    expect(avg(t.corners)).toBeLessThan(12);
  });
});

describe('support index (sez. 16.4)', () => {
  const world = createWorld(3, data);

  it('formula: weights add up, clamped to 0-100', () => {
    const w = data.balance.support.weights;
    const ones = {
      presence: 1,
      vocal: 1,
      coordination: 1,
      choreography: 1,
      morale: 1,
      flags: 1,
      weather: 0,
      moment: 0,
      present: 0,
    };
    expect(computeSupportIndex(data.balance.support, ones)).toBeCloseTo(
      Math.min(100, w.presence + w.vocal + w.coordination + w.choreography + w.morale + w.flags),
    );
    expect(computeSupportIndex(data.balance.support, { ...ones, moment: 500 })).toBe(100);
    expect(computeSupportIndex(data.balance.support, { ...ones, moment: -500 })).toBe(0);
  });

  it('followed curva from members; injured curva supports less; IT in range for every match', () => {
    const match = leagueLocs(world).find((l) => l.match.home === world.followedClubId)!.match;
    const before = supportTermsFor(world, data, match, 'home');
    expect(before.present).toBeGreaterThan(0);
    const injured = structuredClone(world);
    for (const m of Object.values(injured.members)) m.status.injuryUntil = '2099-01-01';
    const after = supportTermsFor(injured, data, match, 'home');
    expect(after.present).toBeLessThan(before.present);
    expect(computeSupportIndex(data.balance.support, after)).toBeLessThan(
      computeSupportIndex(data.balance.support, before),
    );
    for (const l of leagueLocs(world).slice(0, 200)) {
      const it_ = supportIndexForMatch(world, data, l.match);
      for (const v of [it_.home, it_.away]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it('the crowd moves the result measurably but within the cap (IT 0 vs 100)', () => {
    const locs = leagueLocs(world).slice(0, 1000);
    const points = (support: number): { pts: number; wins: number } => {
      let pts = 0;
      let wins = 0;
      for (const l of locs) {
        const setup = liveSetupFor(world, data, l, false);
        setup.home.support = support;
        setup.away.support = 40;
        const r = simulateLiveMatch(cfg, setup).result!;
        if (r.home > r.away) {
          pts += 3;
          wins += 1;
        } else if (r.home === r.away) pts += 1;
      }
      return { pts: pts / locs.length, wins: wins / locs.length };
    };
    const silent = points(0);
    const loud = points(100);
    expect(loud.pts - silent.pts).toBeGreaterThan(0.1);
    expect(loud.wins - silent.wins).toBeGreaterThan(0.04);
    // Contained: the crowd never decides alone.
    expect(loud.wins - silent.wins).toBeLessThan(0.2);
  });
});

describe('Simula / Gioca in the game', () => {
  it('playing live gives the same result as simulating; recorded once; report stored', () => {
    const simulated = GameEngine.newGame(42, data);
    const live = GameEngine.newGame(42, data);
    const matchId = toMatchday(simulated);
    expect(toMatchday(live)).toBe(matchId);

    expect(live.dispatch({ type: 'startLiveMatch', matchId })).toEqual({ ok: true });
    expect(live.getSnapshot().liveMatchId).toBe(matchId);
    expect(live.dispatch({ type: 'advanceLiveMatch', minutes: 10 })).toEqual({ ok: true });
    const mid = getMatchCentre(live.world as World, data)!;
    expect(mid.live).toBe(true);
    expect(mid.minute).toBe(10);
    const since = mid.lastSeq;
    expect(live.dispatch({ type: 'advanceLiveMatch', untilWeight: 3 })).toEqual({ ok: true });
    const delta = getMatchCentre(live.world as World, data, matchId, since)!;
    expect(delta.events.every((e) => e.seq > since)).toBe(true);
    // untilWeight 3 may already have reached full time (the fullTime event has weight 3).
    if (live.world.liveMatch) expect(live.dispatch({ type: 'finishLiveMatch' })).toEqual({ ok: true });
    expect(live.world.liveMatch).toBeNull();
    const liveReport = live.world.matchReports.find((r) => r.matchId === matchId)!;
    expect(liveReport.played).toBe(true);

    simulated.advanceOneDay();
    live.advanceOneDay();
    const simReport = simulated.world.matchReports.find((r) => r.matchId === matchId)!;
    expect(simReport.played).toBe(false);
    expect(simReport.result).toEqual(liveReport.result);
    expect(eventsJson(simReport.events)).toBe(eventsJson(liveReport.events));
    // Same world apart from the `played` flag.
    const norm = (e: GameEngine) => {
      const w = e.exportWorld();
      for (const r of w.matchReports) r.played = false;
      return JSON.stringify(w);
    };
    // Recorded once: footballer apps counted once per club even though the day end ran after the live finish.
    expect(norm(live)).toBe(norm(simulated));
  });

  it('a live match left running is finished by the day end (same result)', () => {
    const a = GameEngine.newGame(43, data);
    const b = GameEngine.newGame(43, data);
    const matchId = toMatchday(a);
    toMatchday(b);
    b.dispatch({ type: 'startLiveMatch', matchId });
    b.dispatch({ type: 'advanceLiveMatch', minutes: 37 });
    a.advanceOneDay();
    b.advanceOneDay();
    expect(b.world.liveMatch).toBeNull();
    const ra = a.world.matchReports.find((r) => r.matchId === matchId)!;
    const rb = b.world.matchReports.find((r) => r.matchId === matchId)!;
    expect(rb.result).toEqual(ra.result);
    expect(rb.played).toBe(true);
  });

  it('commands reject invalid requests with i18n keys', () => {
    const e = GameEngine.newGame(44, data);
    expect(e.dispatch({ type: 'advanceLiveMatch' })).toMatchObject({
      errorKey: 'error.football.live.noLiveMatch',
    });
    expect(e.dispatch({ type: 'finishLiveMatch' })).toMatchObject({
      errorKey: 'error.football.live.noLiveMatch',
    });
    expect(e.dispatch({ type: 'startLiveMatch', matchId: 'nope' })).toMatchObject({
      errorKey: 'error.football.live.notFound',
    });
    const future = leagueLocs(e.world as World).find(
      (l) => l.match.home === e.world.followedClubId && l.match.date > e.world.date,
    )!;
    expect(e.dispatch({ type: 'startLiveMatch', matchId: future.match.id })).toMatchObject({
      errorKey: 'error.football.live.notToday',
    });
    const others = leagueLocs(e.world as World).find(
      (l) => l.match.home !== e.world.followedClubId && l.match.away !== e.world.followedClubId,
    )!;
    expect(e.dispatch({ type: 'startLiveMatch', matchId: others.match.id })).toMatchObject({
      errorKey: 'error.football.live.notFollowed',
    });
  });

  it('save and load mid-match does not change the outcome', () => {
    const straight = GameEngine.newGame(45, data);
    const matchId = toMatchday(straight);
    straight.dispatch({ type: 'startLiveMatch', matchId });
    straight.dispatch({ type: 'advanceLiveMatch', minutes: 50 });
    const json = JSON.stringify(createSaveFile(straight.exportWorld()));
    const restored = GameEngine.fromWorld(parseSaveFile(JSON.parse(json)).world, data);
    straight.dispatch({ type: 'finishLiveMatch' });
    restored.dispatch({ type: 'finishLiveMatch' });
    expect(restored.stateHash()).toBe(straight.stateHash());
  });
});

describe('performance', () => {
  it('a full matchday (~50 matches) stays well under the 200 ms day budget', () => {
    const world = createWorld(9, data);
    const byDate = new Map<string, number>();
    for (const l of allMatches(world)) byDate.set(l.match.date, (byDate.get(l.match.date) ?? 0) + 1);
    const [date, count] = [...byDate.entries()].sort((a, b) => b[1] - a[1])[0] as [string, number];
    expect(count).toBeGreaterThanOrEqual(40);
    const w = structuredClone(world);
    w.date = date;
    const t0 = performance.now();
    processFootballDay(w, data, date, Rng.fromSeed(1));
    expect(performance.now() - t0).toBeLessThan(150);
  });
});

describe('inertia, changes and injuries', () => {
  const world = createWorld(7, data);
  const { flow, bench } = data.balance.football.liveMatch;

  it('the match swings, coaches change men within the limit, and who has gone off does nothing more', () => {
    const seen = new Set<string>();
    for (const l of leagueLocs(world).slice(0, 60)) {
      const s = simulateLiveMatch(cfg, liveSetupFor(world, data, l, true));
      const gone = new Set<string>();
      const changes = { home: 0, away: 0 };
      for (const e of s.events) {
        const who = e.kind === 'goal' ? e.scorerId : 'footballerId' in e ? e.footballerId : null;
        if (who && !(e.kind === 'sub' && e.why === 'injury')) expect(gone.has(who), `${s.matchId} ${e.kind} ${who}`).toBe(false);
        if (e.kind === 'sub') {
          changes[e.side] += 1;
          seen.add(e.why);
        }
        if (who && (e.kind === 'sub' || e.kind === 'injury')) gone.add(who);
        if (e.kind === 'spell') seen.add(e.phase);
      }
      expect(Math.max(changes.home, changes.away)).toBeLessThanOrEqual(bench.subs.max);
      expect(s.home.legs).toBeLessThan(80);
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['attack', 'cover', 'end', 'fresh', 'injury', 'start']));
  });

  it('the curva breaks their moment or lights ours, never beyond its cap', () => {
    const s = createLiveMatch(cfg, liveSetupFor(world, data, leagueLocs(world)[0] as MatchLocation, true));
    s.flow = -0.5;
    expect(curvaFlow(flow, s, 'home', 100)).toBe('broke');
    expect(s.flow).toBeCloseTo(-0.5 + flow.curva.perAction);
    for (let i = 0; i < 20; i++) curvaFlow(flow, s, 'home', 100);
    expect(s.flow).toBeCloseTo(flow.curva.cap);
  });

  it('a match saved before all this goes on to its end', () => {
    const s = createLiveMatch(cfg, liveSetupFor(world, data, leagueLocs(world)[0] as MatchLocation, true));
    advanceLiveMatch(cfg, s, { minutes: 30 });
    for (const k of ['flow', 'spell', 'chain'] as const) delete s[k];
    for (const side of [s.home, s.away]) for (const k of ['bench', 'off', 'subs', 'short', 'legs', 'stance'] as const) delete side[k];
    advanceLiveMatch(cfg, s, { minutes: Number.POSITIVE_INFINITY });
    expect(s.result).not.toBeNull();
  });
});
