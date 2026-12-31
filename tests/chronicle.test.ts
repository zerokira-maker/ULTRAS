import { describe, expect, it } from 'vitest';
import itJson from '@/i18n/it.json';
import enJson from '@/i18n/en.json';
import { GameEngine } from '@/core/engine';
import { createWorld, type World } from '@/core/world';
import { buildTextCatalog } from '@/data/textCatalog';
import {
  ANONYMOUS_KEY,
  FALLBACK_KEY,
  buildChronicle,
  chronicleFamilies,
  closedFamilyKeys,
  pickVariantKey,
  unit,
  type ChronicleContext,
  type ChronicleLine,
  type ChronicleMemory,
} from '@/sim/football/chronicle';
import { getMatchChronicle } from '@/sim/football/chronicleView';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import type { LiveEvent } from '@/sim/football/liveTypes';
import {
  MATCH_NEWS_IDS,
  MATCH_NEWS_NS,
  chooseMatchNews,
  type MatchFacts,
} from '@/sim/football/matchNews';
import { allMatches } from '@/sim/football/state';
import {
  initialPlayback,
  isDone,
  lineMs,
  needsFetch,
  playbackReducer,
  tabellinoOf,
  type Speed,
} from '@/ui/screens/match/logic';
import { realData } from './helpers';

const data = realData();
const cfg = engineConfig(data);
const catalogs = { it: buildTextCatalog(itJson), en: buildTextCatalog(enJson) };

function chronicleOf(seed: number, index: number) {
  const world = createWorld(seed, data);
  const loc = [...allMatches(world)].filter((l) => l.kind === 'league')[index]!;
  const s = simulateLiveMatch(cfg, liveSetupFor(world, data, loc, true));
  const names: Record<string, { name: string }> = {};
  for (const f of [...s.home.squad, ...s.away.squad]) {
    const fb = world.footballers[f.id]!;
    names[f.id] = { name: `${fb.firstName} ${fb.lastName}` };
  }
  const ctx: ChronicleContext = {
    matchId: s.matchId,
    followedSide: 'home',
    followedClubId: s.home.clubId,
    club: 'Alfa',
    opponent: 'Beta',
    weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
    footballers: names,
    text: catalogs.it,
    cfg: data.balance.chronicle,
  };
  return { events: s.events, ctx };
}

describe('chronicle text coverage', () => {
  for (const lang of ['it', 'en'] as const) {
    it(`${lang}: every family exists with at least one variant and resolvable keys`, () => {
      const cat = catalogs[lang];
      const missing: string[] = [];
      for (const family of [...chronicleFamilies(), ...closedFamilyKeys(data.balance.chronicle)]) {
        const n = cat.variants[family] ?? 0;
        if (n === 0 && cat.known[family] !== 1) missing.push(family);
        for (let i = 1; i <= n; i++) if (cat.known[`${family}.v${i}`] !== 1) missing.push(`${family}.v${i}`);
      }
      expect(missing).toEqual([]);
    });

    it(`${lang}: every match news model has title and body variants`, () => {
      const cat = catalogs[lang];
      for (const id of MATCH_NEWS_IDS)
        for (const part of ['title', 'body']) {
          const key = `${MATCH_NEWS_NS}.${id}.${part}`;
          expect((cat.variants[key] ?? 0) + (cat.known[key] === 1 ? 1 : 0), key).toBeGreaterThan(0);
        }
    });
  }

  it('the UI fallback line exists', () => {
    expect(catalogs.it.known[FALLBACK_KEY]).toBe(1);
    expect(catalogs.en.known[FALLBACK_KEY]).toBe(1);
    expect(catalogs.it.known[ANONYMOUS_KEY]).toBe(1);
  });
});

describe('chronicle lines', () => {
  it('is deterministic and prefix-stable (incremental polling = full replay)', () => {
    const { events, ctx } = chronicleOf(5, 3);
    const a = buildChronicle(events, ctx);
    const b = buildChronicle(events, ctx);
    expect(b).toEqual(a);
    const cut = Math.floor(events.length / 2);
    const part = buildChronicle(events.slice(0, cut), ctx);
    expect(a.slice(0, part.length)).toEqual(part);
    expect(a.length).toBeGreaterThan(events.length / 2);
  });

  it('never falls back and every text param is provided', () => {
    for (let i = 0; i < 25; i++) {
      const { events, ctx } = chronicleOf(6, i);
      for (const line of buildChronicle(events, ctx)) {
        expect(line.key, `${ctx.matchId} ${line.id}`).not.toBe(FALLBACK_KEY);
        for (const p of catalogs.it.params[line.key] ?? []) expect(line.params, `${line.key} {${p}}`).toHaveProperty(p);
      }
    }
  });

  it('colour lines appear and stay within the per-match cap; goals carry tabellino entries', () => {
    let colour = 0;
    let goalLines = 0;
    for (let i = 0; i < 30; i++) {
      const { events, ctx } = chronicleOf(7, i);
      const lines = buildChronicle(events, ctx);
      // The second line of a goal is not one of them.
      const c = lines.filter((l) => l.kind === 'colour' && !l.family.startsWith('story.')).length;
      expect(c).toBeLessThanOrEqual(ctx.cfg.colour.maxPerMatch);
      colour += c;
      const goals = events.filter((e) => e.kind === 'goal').length;
      goalLines += lines.filter((l) => l.tab?.type === 'goal').length;
      expect(lines.filter((l) => l.tab?.type === 'goal')).toHaveLength(goals);
    }
    expect(colour).toBeGreaterThan(20);
    expect(goalLines).toBeGreaterThan(30);
  });

  it('goal families follow the story of the score', () => {
    const { ctx } = chronicleOf(5, 0);
    const base = { period: 'H2', added: 0, weight: 3 } as const;
    const goal = (seq: number, minute: number, score: [number, number], side: 'home' | 'away', extra = {}): LiveEvent =>
      ({ ...base, seq, minute, score, kind: 'goal', side, scorerId: null, assistId: null, penalty: false, ownGoal: false, ...extra }) as LiveEvent;
    const key = (events: LiveEvent[]) => buildChronicle(events, ctx).find((l) => l.eventKind === 'goal')!.key;
    const last = (events: LiveEvent[]) => buildChronicle(events, ctx).filter((l) => l.eventKind === 'goal' || l.family.startsWith('story')).at(-1)!.key;
    expect(key([goal(1, 30, [1, 0], 'home')])).toMatch(/goal\.opener\.own\.v/);
    expect(key([goal(1, 30, [0, 1], 'away')])).toMatch(/goal\.opener\.rival\.v/);
    expect(key([goal(1, 30, [2, 1], 'home')])).toMatch(/goal\.lead\.own\.v/);
    expect(last([goal(1, 20, [0, 1], 'away'), goal(2, 30, [1, 1], 'home'), goal(3, 40, [2, 1], 'home')])).toMatch(/goal\.comeback\.own/);
    expect(last([goal(1, 20, [0, 2], 'away'), goal(2, 30, [1, 2], 'home')])).toMatch(/goal\.reopen\.own/);
    const scorerId = Object.keys(ctx.footballers)[0];
    expect(last([goal(1, 20, [1, 0], 'home', { scorerId }), goal(2, 30, [2, 0], 'home', { scorerId })])).toMatch(/story\.brace\.own/);
    expect(last([goal(1, 20, [1, 0], 'home', { against: true })])).toMatch(/story\.against\.own/);
    expect(key([goal(1, 85, [4, 0], 'home')])).toMatch(/goal\.late\.own\.v/);
    expect(key([goal(1, 40, [3, 0], 'home')])).toMatch(/goal\.normal\.own\.v/);
    expect(key([goal(1, 40, [1, 1], 'away')])).toMatch(/goal\.equalizer\.rival\.v/);
    expect(key([goal(1, 40, [1, 0], 'home', { penalty: true })])).toMatch(/goal\.penalty\.own\.v/);
    expect(key([goal(1, 40, [0, 1], 'away', { ownGoal: true })])).toMatch(/goal\.ownGoal\.rival\.v/);
  });
});

describe('variant anti-repetition', () => {
  const text = { variants: { 'x.fam': 5, 'x.two': 2, 'x.one': 1 }, known: { 'x.plain': 1 as const } };
  const ctx = { matchId: 'm1', text, cfg: data.balance.chronicle };

  it('never repeats a variant within the memory window; deterministic', () => {
    const run = () => {
      const memory: ChronicleMemory = {};
      return Array.from({ length: 60 }, (_, i) => pickVariantKey(ctx, 'x.fam', i + 1, memory));
    };
    const picks = run();
    expect(run()).toEqual(picks);
    const n = data.balance.chronicle.variantMemory;
    for (let i = 0; i < picks.length; i++)
      for (let j = Math.max(0, i - n); j < i; j++) expect(picks[i], `${i} vs ${j}`).not.toBe(picks[j]);
    expect(new Set(picks).size).toBe(5);
  });

  it('handles single variants, plain keys and unknown families', () => {
    const memory: ChronicleMemory = {};
    expect(pickVariantKey(ctx, 'x.one', 1, memory)).toBe('x.one.v1');
    expect(pickVariantKey(ctx, 'x.plain', 1, memory)).toBe('x.plain');
    expect(pickVariantKey(ctx, 'x.nope', 1, memory)).toBe(FALLBACK_KEY);
    const alt = [1, 2, 3, 4].map((i) => pickVariantKey(ctx, 'x.two', i, memory));
    for (let i = 1; i < alt.length; i++) expect(alt[i]).not.toBe(alt[i - 1]);
  });

  it('hash is uniform enough', () => {
    let below = 0;
    for (let i = 0; i < 4000; i++) if (unit(`k${i}`) < 0.5) below += 1;
    expect(below).toBeGreaterThan(1850);
    expect(below).toBeLessThan(2150);
  });
});

describe('match news choice', () => {
  const news = data.balance.chronicle.news;
  const base: MatchFacts = {
    ownGoals: 1,
    rivalGoals: 0,
    isCup: false,
    isCupFinal: false,
    advanced: false,
    derby: false,
    maxLead: 1,
    maxDeficit: 0,
    lateTurn: null,
    ownRed: false,
    supportOwn: 50,
    supportRival: 50,
  };
  const pick = (o: Partial<MatchFacts>) => chooseMatchNews({ ...base, ...o }, news);

  it('plain outcomes', () => {
    expect(pick({})).toBe('win');
    expect(pick({ ownGoals: 0, rivalGoals: 1, maxLead: 0 })).toBe('loss');
    expect(pick({ ownGoals: 1, rivalGoals: 1 })).toBe('draw');
    expect(pick({ ownGoals: 0, rivalGoals: 0, maxLead: 0 })).toBe('goalless');
  });
  it('margins, comeback, collapse, red cards, late turns', () => {
    expect(pick({ ownGoals: 4, rivalGoals: 0, maxLead: 4 })).toBe('bigWin');
    expect(pick({ ownGoals: 0, rivalGoals: 3, maxLead: 0 })).toBe('bigLoss');
    expect(pick({ ownGoals: 2, rivalGoals: 1, maxDeficit: 1 })).toBe('comeback');
    expect(pick({ ownGoals: 1, rivalGoals: 3, maxLead: 2 })).toBe('collapse');
    expect(pick({ ownRed: true })).toBe('redCardWin');
    expect(pick({ ownGoals: 0, rivalGoals: 1, maxLead: 0, ownRed: true })).toBe('redCardLoss');
    expect(pick({ lateTurn: 'win' })).toBe('lastMinuteWin');
    expect(pick({ ownGoals: 1, rivalGoals: 1, lateTurn: 'draw' })).toBe('lastMinuteDraw');
  });
  it('derby and cup take precedence', () => {
    expect(pick({ derby: true })).toBe('derbyWin');
    expect(pick({ derby: true, ownGoals: 0, rivalGoals: 2, maxLead: 0 })).toBe('derbyLoss');
    expect(pick({ derby: true, ownGoals: 1, rivalGoals: 1 })).toBe('derbyDraw');
    expect(pick({ isCup: true, advanced: true, isCupFinal: true })).toBe('cupWin');
    expect(pick({ isCup: true, advanced: true })).toBe('cupThrough');
    expect(pick({ isCup: true, advanced: false, ownGoals: 0, rivalGoals: 2, maxLead: 0 })).toBe('cupLoss');
    expect(pick({ isCup: true, derby: true })).toBe('derbyWin');
  });
  it('support vs result', () => {
    const hi = { supportOwn: news.supportHigh + 5, supportRival: news.supportHigh + 5 - news.supportGap };
    expect(pick(hi)).toBe('supportCarried');
    expect(pick({ ...hi, supportRival: hi.supportOwn })).toBe('win');
    expect(pick({ supportOwn: news.supportLow - 5, ownGoals: 1, rivalGoals: 1 })).toBe('supportFlat');
    expect(pick({ supportOwn: news.supportLow - 5 })).toBe('win');
  });
});

describe('news and chronicle in the game', () => {
  it('a played followed-club match publishes one result news and a readable chronicle', () => {
    const engine = GameEngine.newGame(42, data);
    let matchId = '';
    for (let i = 0; i < 120 && !matchId; i++) {
      const e = engine.world.agenda.find((a) => a.kind === 'match' && a.date === engine.world.date);
      if (e?.refId) matchId = e.refId;
      else engine.advanceOneDay();
    }
    const before = engine.world.news.length;
    expect(engine.dispatch({ type: 'startLiveMatch', matchId })).toEqual({ ok: true });
    expect(engine.dispatch({ type: 'advanceLiveMatch', untilWeight: 1 })).toEqual({ ok: true });
    const mid = getMatchChronicle(engine.world as World, data, matchId, 0)!;
    expect(mid.centre.live).toBe(true);
    expect(mid.lines.length).toBeGreaterThan(0);
    const since = mid.lastSeq;
    expect(engine.dispatch({ type: 'finishLiveMatch' })).toEqual({ ok: true });
    const done = getMatchChronicle(engine.world as World, data, matchId, since)!;
    expect(done.centre.finished).toBe(true);
    expect(done.lines.every((l) => l.seq > since)).toBe(true);
    const all = getMatchChronicle(engine.world as World, data, matchId, 0)!;
    expect(all.lines.slice(0, mid.lines.length)).toEqual(mid.lines);
    expect(all.lines[all.lines.length - 1]?.eventKind).toBe('fullTime');
    expect(before).toBeGreaterThanOrEqual(0);
    engine.advanceOneDay();
    expect(engine.world.news.filter((n) => n.titleKey.startsWith(`${MATCH_NEWS_NS}.`))).toHaveLength(1);
  });

  it('a simulated (not played) match also gets its news', () => {
    const engine = GameEngine.newGame(43, data);
    for (let i = 0; i < 120; i++) {
      engine.advanceOneDay();
      if (engine.world.matchReports.length > 0) break;
    }
    expect(engine.world.news.some((n) => n.titleKey.startsWith(`${MATCH_NEWS_NS}.`))).toBe(true);
  });
});

describe('playback logic (UI)', () => {
  const pacing = data.balance.chronicle.pacing;
  const line = (seq: number, weight: 0 | 1 | 2 | 3): ChronicleLine =>
    ({
      id: `${seq}.0`,
      seq,
      sub: 0,
      key: 'k',
      params: {},
      weight,
      kind: 'event',
      eventKind: 'attack',
      period: 'H1',
      minute: seq,
      added: 0,
      score: [0, 0],
    }) as ChronicleLine;

  it('a line lasts longer the more it weighs, less the faster the match runs; instant is zero', () => {
    const ms = (weight: 0 | 1 | 2 | 3, speed: Speed) => lineMs(pacing, line(1, weight), speed);
    for (const speed of ['1', '2', '4', 'chances'] as const) {
      const p = ([0, 1, 2, 3] as const).map((w) => ms(w, speed));
      expect([...p].sort((a, b) => a - b)).toEqual(p);
    }
    expect(ms(3, '2')).toBeLessThan(ms(3, '1'));
    expect(ms(3, '4')).toBeLessThan(ms(3, '2'));
    expect(ms(3, 'chances')).toBe(ms(3, '1'));
    expect(ms(1, 'chances')).toBeLessThan(ms(1, '4'));
    expect(ms(3, 'instant')).toBe(0);
    for (const speed of ['4', 'chances'] as const) expect(ms(0, speed)).toBeGreaterThanOrEqual(pacing.minPauseMs - 1e-6);
  });

  it('queue: enqueue, show one by one, drain; fetch only when the queue is empty and the match is live', () => {
    let s = initialPlayback();
    expect(needsFetch(s)).toBe(true);
    s = playbackReducer(s, { type: 'enqueue', lines: [line(1, 2), line(2, 0), line(3, 3)], lastSeq: 3, finished: false });
    expect(needsFetch(s)).toBe(false);
    s = playbackReducer(s, { type: 'next' });
    expect(s.shown.map((l) => l.seq)).toEqual([1]);
    s = playbackReducer(s, { type: 'setSpeed', speed: '4' });
    expect(s.speed).toBe('4');
    s = playbackReducer(s, { type: 'drain' });
    expect(s.shown).toHaveLength(3);
    expect(s.queue).toHaveLength(0);
    expect(isDone(s)).toBe(false);
    s = playbackReducer(s, { type: 'enqueue', lines: [], lastSeq: 3, finished: true });
    expect(isDone(s)).toBe(true);
    expect(needsFetch(s)).toBe(false);
  });

  it('tabellino shows only what was displayed', () => {
    const goal = { ...line(1, 3), tab: { type: 'goal', side: 'home', name: 'A', penalty: false, ownGoal: false } } as never;
    const card = { ...line(2, 1), tab: { type: 'card', side: 'away', name: null, color: 'red' } } as never;
    const t1 = tabellinoOf([goal]);
    expect(t1.goals).toHaveLength(1);
    expect(t1.cards).toHaveLength(0);
    const t2 = tabellinoOf([goal, card]);
    expect(t2.cards[0]?.color).toBe('red');
  });
});
