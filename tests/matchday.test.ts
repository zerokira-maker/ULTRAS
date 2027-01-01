import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { advanceLiveMatch, createLiveMatch, simulateLiveMatch } from '@/sim/football/liveEngine';
import { findMatch } from '@/sim/football/state';
import type { StandKind } from '@/data/schemas/matchdayBalance';
import { judge } from '@/sim/support/stand';
import { checkBannerText, normalizeBannerText } from '@/sim/support/banners';
import { chantsFileSchema, choreographiesFileSchema } from '@/data/schemas/matchday';
import { matchdayTextKeys } from '@/data/contentRefs';
import { hasTextKey } from '@/data/textCatalog';
import { supportTermsFor, supportIndexForMatch } from '@/sim/support';
import { choreographyOdds } from '@/sim/support/choreography';
import { plannerGroup } from '@/sim/support/planBase';
import { getCurvaPanelView, getMatchdayPlanView } from '@/sim/support/views';
import { daysBetween } from '@/sim/support/planBase';
import { getMatchChronicle } from '@/sim/football/chronicleView';
import { FALLBACK_KEY, type ChronicleLine } from '@/sim/football/chronicle';
import { realData, dataWith, goToMatch } from './helpers';

const real = realData();
/** Copy of the real data where everybody directs everything (who does what: tests/powers.test.ts). */
function open(mutate: (d: ReturnType<typeof realData>) => void = () => undefined): ReturnType<typeof realData> {
  return dataWith((d) => {
    d.balance.powers.boardLevel = 0;
    mutate(d);
  });
}
/** M5: pyro needs a carried item; flares always pass the gate in these tests. */
const data = open((d) => {
  d.balance.items.types.flare!.gateRisk = 0;
});

/** Advances until the next followed match is within the planning horizon; returns its id. */
function nearMatch(engine: GameEngine, daysBefore = 12): string {
  for (let i = 0; i < 80; i++) {
    const e = engine.world.agenda.find((a) => a.kind === 'match' && a.refId);
    if (e?.refId) {
      const loc = findMatch(engine.world, e.refId);
      if (loc && daysBetween(engine.world.date, loc.match.date) <= daysBefore) return e.refId;
    }
    engine.advanceOneDay();
  }
  throw new Error('no near match');
}

function toKickoff(engine: GameEngine, matchId: string): void {
  const date = (findMatch(engine.world, matchId) as NonNullable<ReturnType<typeof findMatch>>).match.date;
  for (let i = 0; i < 40 && engine.world.date < date; i++) engine.advanceOneDay();
  expect(engine.world.date).toBe(date);
}

const act = (e: GameEngine, input: Record<string, unknown>) => e.dispatch({ type: 'curvaAction', ...input });
const plan = (engine: GameEngine, matchId: string, patch: Record<string, unknown>) =>
  engine.dispatch({ type: 'updateMatchdayPlan', matchId, patch });
/** M5: brings one flare of the group stock to the match. */
const carryFlare = (engine: GameEngine, matchId: string) => {
  const flare = plannerGroup(engine.world)!.inventory.find((i) => i.type === 'flare')!;
  expect(engine.dispatch({ type: 'setCarried', matchId, carried: { [flare.id]: 1 } })).toEqual({ ok: true });
};

describe('banner filter', () => {
  it('accepts ordinary messages and trims them', () => {
    const r = checkBannerText(data, '  Sempre   con voi  ');
    expect(r).toEqual({ ok: true, text: 'Sempre con voi' });
  });

  it('rejects vulgarity, insults and discriminatory words, also disguised', () => {
    expect(checkBannerText(data, 'che m3rda').ok).toBe(false);
    expect(checkBannerText(data, 'M E R D A')).toMatchObject({ ok: false, reason: 'vulgar' });
    expect(checkBannerText(data, 'siete degli stronzi')).toMatchObject({ ok: false, reason: 'insult' });
    expect(checkBannerText(data, 'vaffaaaanculo')).toMatchObject({ ok: false });
    expect(checkBannerText(data, 'terrone')).toMatchObject({ ok: false, reason: 'discriminatory' });
  });

  it('whole-word entries do not catch harmless words', () => {
    expect(checkBannerText(data, 'ridicolo').ok).toBe(true);
    expect(checkBannerText(data, 'culo')).toMatchObject({ ok: false });
    expect(checkBannerText(data, 'Negroni e amici').ok).toBe(true);
  });

  it('rejects empty and over-long text', () => {
    expect(checkBannerText(data, '   ')).toEqual({ ok: false, reason: 'empty' });
    expect(checkBannerText(data, 'a'.repeat(data.balance.matchday.plan.bannerMaxLength + 1))).toEqual({
      ok: false,
      reason: 'tooLong',
    });
    expect(normalizeBannerText('C4zzo').flat).toBe('cazo');
  });
});

describe('matchday content', () => {
  it('seed files validate; offensive chants carry a risk, standard ones none', () => {
    expect(data.content.chants.chants.length).toBeGreaterThanOrEqual(3);
    expect(data.content.choreographies.choreographies.length).toBeGreaterThanOrEqual(3);
    const bad = {
      chants: [{ id: 'x', type: 'against', category: 'offensive', difficulty: 3, energy: 5, durationMinutes: 2, itEffect: 0.2 }],
    };
    expect(chantsFileSchema.safeParse(bad).success).toBe(false);
    const dup = { chants: [...data.content.chants.chants, data.content.chants.chants[0]] };
    expect(chantsFileSchema.safeParse(dup).success).toBe(false);
    expect(choreographiesFileSchema.safeParse({ choreographies: [{ id: 'y' }] }).success).toBe(false);
  });

  it('all text keys exist and an offensive chant has no lyrics', () => {
    const missing = matchdayTextKeys(data).filter((k) => !hasTextKey(data.text, k));
    expect(missing).toEqual([]);
    for (const c of data.content.chants.chants.filter((x) => x.category === 'offensive'))
      expect(hasTextKey(data.text, `chant.${c.id}.text`)).toBe(false);
  });
});

describe('plan command', () => {
  it('stores a valid plan and rejects invalid parts without applying any', () => {
    const engine = GameEngine.newGame(11, data);
    const matchId = nearMatch(engine);
    const chant = data.content.chants.chants[0]!.id;
    expect(plan(engine, matchId, { chantSetlist: [chant], arrival: 'early', protest: 'silence' })).toEqual({ ok: true });
    const p = engine.world.matchdayPlans[matchId]!;
    expect(p.chantSetlist).toEqual([chant]);
    expect(p.arrival).toBe('early');
    // One bad part: the good part of the same patch is not applied.
    const res = plan(engine, matchId, { arrival: 'late', chantSetlist: ['nope'] });
    expect(res).toMatchObject({ ok: false, errorKey: 'error.matchday.plan.unknownChant' });
    expect(engine.world.matchdayPlans[matchId]!.arrival).toBe('early');
    expect(plan(engine, matchId, { chantSetlist: [chant, chant] })).toMatchObject({ errorKey: 'error.matchday.plan.duplicate' });
    expect(plan(engine, 'nope', { arrival: 'late' })).toMatchObject({ errorKey: 'error.matchday.plan.notFound' });
  });

  it('banners go through the filter; limits apply; choreography time counts from the choice', () => {
    const engine = GameEngine.newGame(11, data);
    const matchId = nearMatch(engine);
    expect(plan(engine, matchId, { banners: [{ kind: 'message', text: 'siete dei coglioni', topic: 'club' }] })).toMatchObject({
      errorKey: 'error.matchday.banner.insult',
    });
    expect(
      plan(engine, matchId, {
        banners: [
          { kind: 'group' },
          { kind: 'message', text: 'Uniti per sempre', topic: 'support' },
          { kind: 'message', text: 'Sempre presenti', topic: 'tribute' },
          { kind: 'message', text: 'Ancora noi', topic: 'support' },
        ],
      }),
    ).toMatchObject({ errorKey: 'error.matchday.banner.tooManyMessages' });
    expect(plan(engine, matchId, { banners: [{ kind: 'group' }, { kind: 'message', text: 'Uniti per sempre', topic: 'support' }] })).toEqual({ ok: true });
    expect(engine.world.matchdayPlans[matchId]!.banners.map((b) => b.kind)).toEqual(['group', 'message']);
    expect(plan(engine, matchId, { choreographyId: 'card-mosaic' })).toEqual({ ok: true });
    expect(engine.world.matchdayPlans[matchId]!.choreographySetOn).toBe(engine.world.date);
  });

  it('is too early before the horizon, locked at kick-off, forbidden when it is not up to him', () => {
    const engine = GameEngine.newGame(12, data);
    const first = engine.world.agenda.find((a) => a.kind === 'match' && a.refId)!.refId!;
    expect(plan(engine, first, { arrival: 'early' })).toMatchObject({ errorKey: 'error.matchday.plan.tooFar' });

    const strict = open((d) => {
      d.balance.powers.boardLevel = 4;
      d.balance.powers.match.arrival.direct = ['occasional-fan'];
    });
    const e2 = GameEngine.newGame(12, strict);
    const m2 = nearMatch(e2);
    expect(plan(e2, m2, { chantSetlist: [] })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    expect(plan(e2, m2, { arrival: 'late' })).toEqual({ ok: true });

    toKickoff(engine, nearMatch(engine));
    const id = engine.world.agenda.find((a) => a.kind === 'match' && a.date === engine.world.date)!.refId!;
    expect(engine.dispatch({ type: 'startLiveMatch', matchId: id })).toEqual({ ok: true });
    expect(plan(engine, id, { arrival: 'late' })).toMatchObject({ errorKey: 'error.matchday.plan.locked' });
    expect(engine.world.matchdayPlans[id]!.prematch).not.toBeNull();
  });
});

describe('support index and choreography', () => {
  it('a choreography and a known setlist raise the IT; odds react to staff, preparation, money, relation', () => {
    const engine = GameEngine.newGame(21, data);
    const matchId = nearMatch(engine, 14);
    const world = engine.world;
    const match = findMatch(world, matchId)!.match;
    const side = match.home === world.followedClubId ? 'home' : 'away';
    const before = supportTermsFor(world, data, match, side);
    plan(engine, matchId, { choreographyId: 'scarf-wall', chantSetlist: ['never-alone', 'all-the-way'] });
    const after = supportTermsFor(world, data, match, side);
    expect(before.choreography).toBe(0);
    expect(after.choreography).toBeGreaterThan(0);
    expect(after.coordination).toBeGreaterThan(before.coordination);

    const group = plannerGroup(world)!;
    const def = data.content.choreographies.choreographies.find((c) => c.id === 'card-mosaic')!;
    const p = world.matchdayPlans[matchId]!;
    p.choreographyId = def.id;
    p.choreographySetOn = world.date;
    const rich = choreographyOdds(world, data, match, p, def, 400);
    const fewPeople = choreographyOdds(world, data, match, p, def, 5);
    expect(fewPeople.expected).toBeLessThan(rich.expected);
    group.treasury = 0;
    expect(choreographyOdds(world, data, match, p, def, 400).materials).toBe(0);
    expect(choreographyOdds(world, data, match, p, def, 400).expected).toBeLessThan(rich.expected);
    group.treasury = 100_000;
    world.clubs[world.followedClubId]!.relationWithGroups[group.id] = -80;
    expect(choreographyOdds(world, data, match, p, def, 400).pAuthorized).toBeLessThan(rich.pAuthorized);
    // Preparation: chosen the day of the match, a 10-day choreography is unprepared.
    p.choreographySetOn = match.date;
    expect(choreographyOdds(world, data, match, p, def, 400).readiness).toBe(0);
  });

  it('sealing at kick-off is deterministic, pays the cost once and fixes the IT', () => {
    const run = () => {
      const engine = GameEngine.newGame(31, data);
      const matchId = nearMatch(engine, 14);
      engine.world.groups[plannerGroup(engine.world)!.id]!.treasury = 5000;
      plan(engine, matchId, { choreographyId: 'big-flags', chantSetlist: ['never-alone'] });
      toKickoff(engine, matchId);
      const loc = findMatch(engine.world, matchId)!;
      const t0 = plannerGroup(engine.world)!.treasury;
      const setup1 = liveSetupFor(engine.world, data, loc, true);
      const t1 = plannerGroup(engine.world)!.treasury;
      const setup2 = liveSetupFor(engine.world, data, loc, true);
      expect(plannerGroup(engine.world)!.treasury).toBe(t1);
      expect(setup2).toEqual(setup1);
      return { out: engine.world.matchdayPlans[matchId]!.prematch, paid: t0 - t1, it: supportIndexForMatch(engine.world, data, loc.match) };
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b);
    expect(a.out?.choreography).not.toBeNull();
    expect(a.paid).toBe(a.out!.choreography!.paid);
  });
});

describe('curva panel', () => {
  function liveEngine(seed: number, patch: Record<string, unknown> = {}, flare = false) {
    const engine = GameEngine.newGame(seed, data);
    const matchId = nearMatch(engine, 14);
    plan(engine, matchId, { chantSetlist: ['never-alone', 'all-the-way'], choreographyId: 'scarf-wall', ...patch });
    if (flare) carryFlare(engine, matchId);
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    expect(engine.dispatch({ type: 'startLiveMatch', matchId })).toEqual({ ok: true });
    return { engine, matchId };
  }

  it('needs play in progress; a chant costs energy, lifts the barometer and then cools down', () => {
    const { engine } = liveEngine(41);
    expect(act(engine, { action: 'chant' })).toMatchObject({ errorKey: 'error.matchday.panel.notPlaying' });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 12 });
    const s = engine.world.liveMatch!;
    const own = s[s.panel!.side].curva;
    const level0 = own.level;
    const energy0 = own.energy;
    expect(act(engine, { action: 'chant' })).toEqual({ ok: true });
    expect(own.energy).toBeLessThan(energy0);
    expect(own.level).toBeGreaterThan(level0);
    expect(act(engine, { action: 'chant' })).toMatchObject({ errorKey: 'error.matchday.panel.cooldown' });
    expect(s.events.some((e) => e.kind === 'curvaAction' && e.action === 'chant' && e.chantId === 'never-alone')).toBe(true);
    // The next chant of the setlist comes after.
    expect(s.panel!.setlistIndex).toBe(1);
    expect(s.panel!.summary.chantsUsed).toEqual(['never-alone']);
  });

  it('answer needs a rival chant; pyro records risk and heat; no energy blocks', () => {
    const { engine } = liveEngine(42, {}, true);
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 5 });
    const s = engine.world.liveMatch!;
    s.panel!.rivalChantUntil = null;
    expect(act(engine, { action: 'answer' })).toMatchObject({ errorKey: 'error.matchday.panel.nothingToAnswer' });
    s.panel!.rivalChantUntil = s.minutesPlayed + 2;
    expect(act(engine, { action: 'answer' })).toEqual({ ok: true });
    expect(s.panel!.answered).toBe(true);
    expect(act(engine, { action: 'pyro' })).toEqual({ ok: true });
    expect(s.panel!.summary.pyroUsed).toBe(1);
    expect(s.panel!.summary.sanctionRisks.length).toBeGreaterThan(0);
    expect(s.panel!.summary.heat).toBeGreaterThan(0);
    expect(s.panel!.tension).toBeGreaterThan(0);
    s[s.panel!.side].curva.energy = 0;
    expect(act(engine, { action: 'flags' })).toMatchObject({ errorKey: 'error.matchday.panel.noEnergy' });
    expect(act(engine, { action: 'banner', text: 'che schifo di merda' })).toMatchObject({ ok: false });
  });

  describe('how the stand takes it', () => {
    const cfg = data.balance.matchday.panel.stand;
    const at = (seed: number) => {
      const { engine } = liveEngine(seed);
      engine.dispatch({ type: 'advanceLiveMatch', minutes: 12 });
      const s = engine.world.liveMatch!;
      const p = s.panel!;
      const own = s[p.side].curva;
      delete p.goal;
      s.flow = 0;
      p.tension = 0;
      own.energy = 90;
      own.level = 40;
      return { engine, s, p, own };
    };
    const factor = (s: ReturnType<typeof at>['s'], what: string, kind: StandKind) => judge(cfg, s, s.panel!, what, kind);

    it('the same chant again gives less, and the panel says why; with time it wears off', () => {
      const { engine, s, p } = at(41);
      expect(act(engine, { action: 'chant', chantId: 'never-alone' })).toEqual({ ok: true });
      const again = factor(s, 'never-alone', 'support');
      expect(again.factor).toBeLessThan(factor(s, 'all-the-way', 'support').factor);
      expect(again.reasons).toContainEqual({ key: 'again', good: false });
      p.cooldowns = {};
      act(engine, { action: 'chant', chantId: 'never-alone' });
      expect(getCurvaPanelView(engine.world, data).last!.reasons).toContainEqual({ key: 'again', good: false });
      s.minutesPlayed += cfg.again.chant.minutes;
      expect(factor(s, 'never-alone', 'support').reasons.map((r) => r.key)).not.toContain('again');
    });

    it('after a goal conceded support lifts more, mockery less; after one scored the other way round', () => {
      const { s, p } = at(41);
      const calm = factor(s, 'x', 'support').factor;
      p.goal = { own: false, at: s.minutesPlayed };
      expect(factor(s, 'x', 'support').factor).toBeGreaterThan(calm);
      expect(factor(s, 'x', 'against').factor).toBeLessThan(1);
      p.goal.own = true;
      expect(factor(s, 'x', 'against').factor).toBeGreaterThan(factor(s, 'x', 'support').factor);
    });

    it('the goal is seen by itself, whoever scores it', () => {
      const { engine, s, p } = at(41);
      const own = p.side === 'home' ? 0 : 1;
      s.score[1 - own]! += 1;
      engine.dispatch({ type: 'advanceLiveMatch', minutes: 1 });
      expect(p.goal).toMatchObject({ own: false });
    });

    it('voices, rhythm and flags close together give more', () => {
      const { engine, s } = at(41);
      const alone = factor(s, 'flags', 'flags').factor;
      act(engine, { action: 'chant' });
      const two = factor(s, 'flags', 'flags').factor;
      act(engine, { action: 'clap' });
      expect(two).toBeGreaterThan(alone);
      expect(factor(s, 'flags', 'flags').factor).toBeGreaterThan(two);
    });

    it('breath and tension count: spent gives less, kept for the end gives more, too tense gives less', () => {
      const { s, p, own } = at(41);
      const fresh = factor(s, 'x', 'clap').factor;
      own.energy = 10;
      expect(factor(s, 'x', 'clap').factor).toBeLessThan(fresh);
      s.minute = 85;
      const late = factor(s, 'x', 'clap').factor;
      own.energy = 90;
      expect(factor(s, 'x', 'clap').reasons).toContainEqual({ key: 'kept', good: true });
      expect(factor(s, 'x', 'clap').factor).toBeGreaterThan(late);
      const calm = factor(s, 'x', 'clap').factor;
      p.tension = 90;
      expect(factor(s, 'x', 'clap').factor).toBeLessThan(calm);
    });

    it('pushing burns the breath that saving gives back', () => {
      const energy = (pace: 'push' | 'save') => {
        const { engine, own } = at(41);
        expect(engine.dispatch({ type: 'curvaPace', pace })).toEqual({ ok: true });
        engine.dispatch({ type: 'advanceLiveMatch', minutes: 10 });
        return own.energy;
      };
      expect(energy('save')).toBeGreaterThan(energy('push') + 5);
    });
  });

  it('the panel view lists actions; intervening does not shift the match stream', () => {
    const a = liveEngine(43);
    const b = liveEngine(43);
    a.engine.dispatch({ type: 'advanceLiveMatch', minutes: 20 });
    b.engine.dispatch({ type: 'advanceLiveMatch', minutes: 20 });
    const view = getCurvaPanelView(a.engine.world, data);
    expect(view.available).toBe(true);
    expect(view.actions.map((x) => x.action)).toContain('pyro');
    act(a.engine, { action: 'chant' });
    act(a.engine, { action: 'clap' });
    a.engine.dispatch({ type: 'finishLiveMatch' });
    b.engine.dispatch({ type: 'finishLiveMatch' });
    const ra = a.engine.world.matchReports.at(-1)!;
    const rb = b.engine.world.matchReports.at(-1)!;
    // Same number of minutes, so both consumed the same match stream: the barometer differs, not the draws.
    expect(ra.minutesPlayed).toBe(rb.minutesPlayed);
    expect(ra.events.filter((e) => e.kind === 'curvaAction')).toHaveLength(2);
    expect(rb.events.filter((e) => e.kind === 'curvaAction')).toHaveLength(0);
  });

  it('Simula = Gioca when the curva does not intervene (incidents included), also across JSON round trips', () => {
    const engine = GameEngine.newGame(44, data);
    const matchId = nearMatch(engine, 14);
    plan(engine, matchId, { chantSetlist: ['never-alone'], choreographyId: 'scarf-wall' });
    toKickoff(engine, matchId);
    const loc = findMatch(engine.world, matchId)!;
    const cfg = engineConfig(data);
    const setup = liveSetupFor(engine.world, data, loc, true);
    expect(setup.panel).not.toBeNull();
    const straight = simulateLiveMatch(cfg, setup);
    let s = createLiveMatch(cfg, setup);
    for (let i = 0; i < 400 && s.period !== 'FT'; i++) {
      advanceLiveMatch(cfg, s, { minutes: 1 + (i % 7) });
      s = JSON.parse(JSON.stringify(s));
    }
    expect(JSON.stringify(s)).toBe(JSON.stringify(straight));
  });

  it('incidents show up over many matches', () => {
    const engine = GameEngine.newGame(45, data);
    const matchId = nearMatch(engine, 14);
    toKickoff(engine, matchId);
    const loc = findMatch(engine.world, matchId)!;
    const setup = liveSetupFor(engine.world, data, loc, true);
    let total = 0;
    for (let i = 0; i < 20; i++) {
      const s = simulateLiveMatch(engineConfig(data), { ...setup, seed: setup.seed + i });
      total += s.events.filter((e) => e.kind === 'curvaIncident').length;
    }
    expect(total).toBeGreaterThan(5);
    expect(total / 20).toBeLessThan(15);
  });
});

describe('settlement', () => {
  it('banners, protest and chants change relation, knowledge and flags; sanctions are deterministic', () => {
    const run = () => {
      const engine = GameEngine.newGame(51, data);
      const matchId = nearMatch(engine, 14);
      const group = plannerGroup(engine.world)!;
      const rel0 = engine.world.clubs[engine.world.followedClubId]!.relationWithGroups[group.id] ?? 0;
      const respect0 = group.stats.respect;
      plan(engine, matchId, {
        chantSetlist: ['never-alone'],
        banners: [{ kind: 'message', text: 'Società ascoltaci', topic: 'club' }],
        protest: 'strike',
      });
      toKickoff(engine, matchId);
      goToMatch(engine.world, matchId);
      engine.dispatch({ type: 'startLiveMatch', matchId });
      engine.dispatch({ type: 'advanceLiveMatch', minutes: 10 });
      act(engine, { action: 'chant', chantId: 'all-the-way' });
      engine.dispatch({ type: 'finishLiveMatch' });
      const w = engine.world;
      const p = w.matchdayPlans[matchId]!;
      expect(p.settled).toBe(true);
      expect(p.live!.chantsUsed).toEqual(['all-the-way']);
      expect(w.flags['mday.played']).toBe(1);
      const rel1 = w.clubs[w.followedClubId]!.relationWithGroups[group.id] ?? 0;
      // A protest (-6 at most) and a club banner that may have been stopped at the gate.
      expect(rel1).toBeLessThan(rel0);
      expect(plannerGroup(w)!.stats.respect).toBeGreaterThan(respect0);
      expect(w.chantKnowledge['never-alone']).toBeGreaterThan(data.content.chants.chants.find((c) => c.id === 'never-alone')!.initialKnowledge);
      expect(w.chantKnowledge['all-the-way']).toBeGreaterThan(55);
      return JSON.stringify([rel1, w.clubs[w.followedClubId]!.sanctions, w.inbox.map((m) => m.titleKey), p.prematch]);
    };
    expect(run()).toBe(run());
  });

  it('a heavy-risk plan ends in a club sanction (message, news, relation)', () => {
    const risky = open((d) => {
      d.balance.matchday.panel.actions.pyro.sanctionRisk = 1;
      d.balance.matchday.panel.pyroStewardChance = 0;
      d.balance.items.types.flare!.gateRisk = 0;
    });
    const engine = GameEngine.newGame(52, risky);
    const matchId = nearMatch(engine, 14);
    carryFlare(engine, matchId);
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 8 });
    expect(act(engine, { action: 'pyro' })).toEqual({ ok: true });
    engine.dispatch({ type: 'finishLiveMatch' });
    const w = engine.world;
    expect(w.clubs[w.followedClubId]!.sanctions.length).toBe(1);
    expect(w.inbox.some((m) => m.titleKey.startsWith('inbox.matchday.sanction'))).toBe(true);
    expect(w.news.some((n) => n.titleKey.startsWith('news.matchday.sanction'))).toBe(true);
    expect(w.flags['mday.sanctioned']).toBe(1);
  });

  it('a match played with Continue (no panel use) settles too, and old plans are pruned', () => {
    const engine = GameEngine.newGame(53, data);
    const matchId = nearMatch(engine, 14);
    plan(engine, matchId, { chantSetlist: ['never-alone'] });
    for (let i = 0; i < 40 && !engine.world.matchdayPlans[matchId]?.settled; i++) engine.advanceOneDay();
    expect(engine.world.matchdayPlans[matchId]!.settled).toBe(true);
    for (let i = 0; i < 60; i++) engine.advanceOneDay();
    expect(engine.world.matchdayPlans[matchId]).toBeUndefined();
  });
});

describe('plan view', () => {
  it('lists options, limits, the IT preview and the lock state', () => {
    const engine = GameEngine.newGame(61, data);
    const matchId = nearMatch(engine, 14);
    plan(engine, matchId, { choreographyId: 'scarf-wall' });
    const v = getMatchdayPlanView(engine.world, data, matchId);
    expect(v.match?.matchId).toBe(matchId);
    expect(v.lockedReason).toBeNull();
    expect(v.choreographies.map((c) => c.id)).toContain('card-mosaic');
    expect(v.it.planned).toBeGreaterThanOrEqual(v.it.base);
    expect(v.candidates.length).toBeGreaterThan(0);
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    expect(getMatchdayPlanView(engine.world, data, matchId).lockedReason).toBe('locked');
  });
});

describe('chronicle of the curva', () => {
  it('every action and incident has a text, with every param provided', () => {
    const engine = GameEngine.newGame(71, data);
    const matchId = nearMatch(engine, 14);
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    const lines: ChronicleLine[] = [];
    const push = () => {
      const v = getMatchChronicle(engine.world, data, matchId, 0);
      lines.length = 0;
      lines.push(...(v?.lines ?? []));
    };
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 6 });
    for (const action of ['chant', 'choreography', 'flags', 'clap', 'silence', 'protest', 'pyro'] as const) {
      engine.dispatch({ type: 'advanceLiveMatch', minutes: 3 });
      engine.world.liveMatch!.panel!.setup.choreographyId ??= 'scarf-wall';
      act(engine, { action, chantId: action === 'chant' ? 'against-the-silence' : undefined });
    }
    engine.world.liveMatch!.panel!.rivalChantUntil = engine.world.liveMatch!.minutesPlayed + 2;
    act(engine, { action: 'answer' });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 3 });
    act(engine, { action: 'banner', text: 'Forza ragazzi', topic: 'support' });
    // Incidents that did not happen by chance are forged for the text check.
    const s = engine.world.liveMatch!;
    for (const incident of ['tension', 'objects', 'steward', 'malaise', 'rivalChant'] as const)
      s.events.push({ seq: s.seq + 1, period: 'H1', minute: 20, added: 0, weight: 1, score: [0, 0], kind: 'curvaIncident', side: s.panel!.side, incident });
    s.seq += 5;
    push();
    const kinds = new Set(lines.map((l) => l.eventKind));
    expect(kinds.has('curvaAction')).toBe(true);
    expect(kinds.has('curvaIncident')).toBe(true);
    const text = data.text;
    for (const l of lines) {
      expect(l.key, l.id).not.toBe(FALLBACK_KEY);
      for (const p of text.params[l.key] ?? []) expect(l.params, `${l.key} {${p}}`).toHaveProperty(p);
    }
  });
});

describe('panel rules (review)', () => {
  function started(d: typeof data, seed: number, patch: Record<string, unknown> = {}) {
    const engine = GameEngine.newGame(seed, d);
    const matchId = nearMatch(engine, 14);
    if (Object.keys(patch).length > 0) plan(engine, matchId, patch);
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 10 });
    return { engine, matchId };
  }

  it('a chant that costs more than the base action is refused without changing any state', () => {
    const { engine } = started(data, 81, { chantSetlist: ['all-the-way'] });
    const s = engine.world.liveMatch!;
    const chant = data.content.chants.chants.find((c) => c.id === 'all-the-way')!;
    s[s.panel!.side].curva.energy = (data.balance.matchday.panel.actions.chant.energy + chant.energy) / 2;
    const before = JSON.stringify(s);
    expect(act(engine, { action: 'chant' })).toMatchObject({ errorKey: 'error.matchday.panel.noEnergy' });
    expect(act(engine, { action: 'chant', chantId: 'all-the-way' })).toMatchObject({ errorKey: 'error.matchday.panel.noEnergy' });
    expect(JSON.stringify(s)).toBe(before);
    const view = getCurvaPanelView(engine.world, data);
    expect(view.chants.find((c) => c.id === 'all-the-way')!.blocked).toBe('panel.noEnergy');
  });

  it('an illegal choreography that goes ahead brings heat and a sanction', () => {
    const illegal = open((d) => {
      const base = d.content.choreographies.choreographies[0]!;
      d.content.choreographies.choreographies.push({ ...base, id: 'forbidden-show', illegal: true, authorization: 'none', cost: 0 });
      d.balance.matchday.choreography.illegalConfiscation = 0;
      d.balance.matchday.choreography.illegalSanctionRisk = 1;
      d.balance.matchday.choreography.baseSuccess = 1;
      d.balance.matchday.choreography.maxSuccess = 1;
    });
    const engine = GameEngine.newGame(83, illegal);
    const matchId = nearMatch(engine, 14);
    plan(engine, matchId, { choreographyId: 'forbidden-show' });
    const heat0 = plannerGroup(engine.world)!.stats.heat;
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    engine.dispatch({ type: 'finishLiveMatch' });
    const w = engine.world;
    expect(w.matchdayPlans[matchId]!.prematch!.choreography!.cause).toBe('ok');
    expect(plannerGroup(w)!.stats.heat).toBeGreaterThan(heat0);
    expect(w.clubs[w.followedClubId]!.sanctions).toHaveLength(1);
    expect(w.flags['mday.sanctioned']).toBe(1);
  });
});

describe('real powers', () => {
  it('a level 0 protagonist is forbidden on the plan and on the panel', () => {
    const engine = GameEngine.newGame(91, real);
    const matchId = nearMatch(engine, 14);
    expect(plan(engine, matchId, { chantSetlist: [] })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    expect(plan(engine, matchId, { choreographyId: null })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    expect(plan(engine, matchId, { banners: [] })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    expect(plan(engine, matchId, { protest: null })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    expect(plan(engine, matchId, { arrival: 'early' })).toMatchObject({ errorKey: 'error.matchday.plan.forbidden' });
    const view = getMatchdayPlanView(engine.world, real, matchId);
    expect(view.access).toMatchObject({ choreography: 'none', setlist: 'none', banners: 'none', arrival: 'none' });
    toKickoff(engine, matchId);
    goToMatch(engine.world, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 5 });
    expect(act(engine, { action: 'clap' })).toMatchObject({ errorKey: 'error.matchday.panel.forbidden' });
    expect(getCurvaPanelView(engine.world, real).actions).toEqual([]);
  });
});
