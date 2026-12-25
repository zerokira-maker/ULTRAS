/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { createWorld } from '@/core/world';
import { migrateWorld } from '@/save/migrations';
import { v6ToV7 } from '@/save/migrations/v6-to-v7';
import { parseSaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { round1 } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { addItems, findItem, moveItems, removeItems, stockOf } from '@/sim/group/inventory';
import { protagonistGroupId } from '@/sim/group/queries';
import { decayHeat, driftQuestore } from '@/sim/law/heat';
import { arrestMember, assignDaspo, daspoMonths, expireDaspos } from '@/sim/law/justice';
import { searchStorage } from '@/sim/law/search';
import { getProtagonist, hasActiveDaspo } from '@/sim/members/people';
import { changeRivalry, driftRivalries, getRivalry, rivalryType, setRivalry } from '@/sim/rivals/relations';
import { itemConfiscationChance } from '@/sim/support/carried';
import { daysBetween, plannerGroup } from '@/sim/support/planBase';
import { getCurvaPanelView } from '@/sim/support/views';
import { dataWith, realData, testContext } from './helpers';

const real = realData();
const always = () => 0;
const never = () => 0.999;

describe('law: heat, DASPO, arrests, searches (sez. 19)', () => {
  it('heat decays every week for members and groups, never below 0', () => {
    const ctx = testContext(real, 21);
    const p = getProtagonist(ctx.world);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    p.status.heat = 10;
    g.stats.heat = 80;
    const { weeklyDecayMember, weeklyDecayGroup } = real.balance.law.heat;
    decayHeat(ctx.world, real);
    expect(p.status.heat).toBe(10 - weeklyDecayMember);
    expect(g.stats.heat).toBe(round1(80 - Math.max(weeklyDecayGroup.min, 80 * weeklyDecayGroup.rate)));
    p.status.heat = weeklyDecayMember / 2;
    g.stats.heat = weeklyDecayGroup.min / 2;
    decayHeat(ctx.world, real);
    expect(p.status.heat).toBe(0);
    expect(g.stats.heat).toBe(0);
  });

  it('DASPO length grows with gravity and repetition; it expires; DASPO holders stay out', () => {
    const ctx = testContext(real, 22);
    expect(daspoMonths(ctx.world, real, 1, false)).toBeGreaterThan(daspoMonths(ctx.world, real, 0, false));
    expect(daspoMonths(ctx.world, real, 0.5, true)).toBeGreaterThan(daspoMonths(ctx.world, real, 0.5, false));
    const p = getProtagonist(ctx.world);
    const res = assignDaspo(ctx, p.id, { gravity: 0.5, months: 12, reporting: true }, always)!;
    expect(res.months).toBe(12);
    expect(p.status.daspo).toMatchObject({ from: ctx.world.date, reporting: true });
    expect(daysBetween(ctx.world.date, p.status.daspo!.until)).toBeGreaterThanOrEqual(364);
    expect(hasActiveDaspo(p, ctx.world.date)).toBe(true);
    expect(p.legalRecord.at(-1)).toMatchObject({ kind: 'daspo', months: 12, status: 'open' });
    ctx.setDate(p.status.daspo!.until);
    expireDaspos(ctx);
    expect(p.status.daspo).not.toBeNull();
    ctx.setDate('2099-01-01');
    expireDaspos(ctx);
    expect(p.status.daspo).toBeNull();
    expect(p.legalRecord.at(-1)!.status).toBe('closed');
  });

  it('an arrest adds heat, uses the legal fund and may bring a DASPO', () => {
    const ctx = testContext(real, 23);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const m = ctx.world.members[g.memberIds.find((id) => id !== ctx.world.protagonistId)!]!;
    g.legalFund = 10_000;
    const heat0 = m.status.heat;
    const res = arrestMember(ctx, m.id, always);
    expect(m.status.heat).toBeGreaterThan(heat0);
    expect(g.legalFund).toBe(10_000 - real.balance.law.arrest.legalCost);
    expect(res.daspo).not.toBeNull();
    expect(hasActiveDaspo(m, ctx.world.date)).toBe(true);
    const m2 = ctx.world.members[g.memberIds.filter((id) => id !== ctx.world.protagonistId)[1]!]!;
    expect(arrestMember(ctx, m2.id, never).daspo).toBeNull();
  });

  it('a search takes the illegal stock of the searched place only', () => {
    const ctx = testContext(real, 24);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    g.hq = { level: 'garage' };
    addItems(real, g, 'flare', 4, 'home');
    addItems(real, g, 'smoke', 2, 'hq');
    const heat0 = g.stats.heat;
    const found = searchStorage(ctx, g, 'home', always);
    expect(found.map((f) => f.type)).toContain('flare');
    expect(findItem(g, 'flare@home')).toBeUndefined();
    expect(stockOf(g, 'smoke')).toBe(2);
    expect(stockOf(g, 'flag')).toBeGreaterThan(0);
    expect(g.stats.heat).toBeGreaterThan(heat0);
    expect(ctx.world.law.lastSearch[g.id]).toBe(ctx.world.date);
  });

  it('the questore drifts deterministically within bounds', () => {
    const a = testContext(real, 25);
    const b = testContext(real, 25);
    for (let i = 0; i < 40; i++) {
      a.setDate(`20${30 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-28`);
      b.setDate(a.world.date);
      driftQuestore(a.world, real);
      driftQuestore(b.world, real);
    }
    expect(a.world.law.questore.severity).toBe(b.world.law.questore.severity);
    expect(a.world.law.questore.severity).toBeGreaterThanOrEqual(real.balance.law.questore.min);
    expect(a.world.law.questore.severity).toBeLessThanOrEqual(real.balance.law.questore.max);
  });
});

describe('rivals (sez. 14)', () => {
  it('seed file pairs are stored with their type; unlisted pairs read the baseline', () => {
    const clubs = real.world.clubs.clubs;
    const [a, b] = [clubs[0]!.id, clubs[1]!.id];
    const data = dataWith((d) => {
      d.world.rivalries.rivalries = [{ a, b, type: 'twinned' }];
    });
    const w = createWorld(1, data);
    expect(getRivalry(w, data, b, a)).toMatchObject({ type: 'twinned', value: 85, stored: true });
    const sameCity = clubs.filter((c) => c.city === 'Milano');
    if (sameCity.length >= 2) {
      const v = getRivalry(w, data, sameCity[0]!.id, sameCity[1]!.id);
      expect(v.stored).toBe(false);
      expect(v.value).toBeLessThan(0);
    }
  });

  it('events move value and base, thresholds give the type, values drift back to base', () => {
    const ctx = testContext(real, 26);
    const [a, b] = [real.world.clubs.clubs[2]!.id, real.world.clubs.clubs[5]!.id];
    setRivalry(ctx.world, real, a, b, 0, 0);
    const d = changeRivalry(ctx.world, real, a, b, 'bannerStolen');
    const r = ctx.world.rivalries[[a, b].sort().join('|')]!;
    expect(d).toBe(real.balance.rivals.events.bannerStolen.value);
    expect(r.base).toBe(real.balance.rivals.events.bannerStolen.base);
    expect(r.type).toBe(rivalryType(real, r.value));
    expect(r.history.at(-1)).toMatchObject({ kind: 'bannerStolen', delta: d });
    const before = r.value;
    driftRivalries(ctx.world, real);
    expect(r.value).toBeGreaterThan(before);
    expect(r.value).toBeLessThanOrEqual(r.base);
    for (let i = 0; i < 30; i++) changeRivalry(ctx.world, real, a, b, 'insult');
    expect(r.history.length).toBe(real.balance.rivals.maxHistory);
    expect(r.value).toBeGreaterThanOrEqual(-100);
    expect(r.type).toBe('hatred');
  });
});

describe('inventory and carried material', () => {
  it('stacks by type and storage; move and remove keep the stock consistent', () => {
    const ctx = testContext(real, 27);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    expect(g.historicBanner.state).toBe('held');
    expect(stockOf(g, 'flare')).toBe(3);
    g.hq = null;
    g.inventory = [];
    addItems(real, g, 'flare', 3);
    expect(findItem(g, 'flare@home')?.quantity).toBe(3);
    expect(moveItems(real, g, 'flare@home', 'hq', 2)).toBe(0);
    g.hq = { level: 'small' };
    expect(moveItems(real, g, 'flare@home', 'hq', 2)).toBe(2);
    expect(findItem(g, 'flare@hq')?.quantity).toBe(2);
    expect(removeItems(g, 'flare@home', 5)).toBe(1);
    expect(findItem(g, 'flare@home')).toBeUndefined();
    expect(g.inventory.map((i) => i.id)).toEqual([...g.inventory.map((i) => i.id)].sort());
  });

  it('the gate risk grows with heat and falls with the club relation; legal material passes', () => {
    const flare = { type: 'flare', illegal: true };
    const p0 = itemConfiscationChance(real, flare, 0, 0, 1, false, false);
    expect(itemConfiscationChance(real, flare, 80, 0, 1, false, false)).toBeGreaterThan(p0);
    expect(itemConfiscationChance(real, flare, 0, 80, 1, false, false)).toBeLessThan(p0);
    expect(itemConfiscationChance(real, flare, 0, 0, 1, false, true)).toBeGreaterThan(p0);
    expect(itemConfiscationChance(real, { type: 'flag', illegal: false }, 100, -100, 2, true, true)).toBe(0);
  });

  /** Opens every plan part and the panel; flare gate risk set by the caller. */
  const matchData = (gateRisk: number) =>
    dataWith((d) => {
      for (const k of Object.keys(d.balance.matchday.access) as (keyof typeof d.balance.matchday.access)[])
        d.balance.matchday.access[k] = 0;
      d.balance.items.types.flare!.gateRisk = gateRisk;
      d.balance.items.gate.max = 1;
      d.balance.matchday.panel.pyroStewardChance = 0;
    });

  function toMatch(engine: GameEngine): string {
    for (let i = 0; i < 80; i++) {
      const e = engine.world.agenda.find((a) => a.kind === 'match' && a.refId);
      const loc = e?.refId ? findMatch(engine.world, e.refId) : null;
      if (loc && daysBetween(engine.world.date, loc.match.date) <= 14) return e!.refId!;
      engine.advanceOneDay();
    }
    throw new Error('no match');
  }

  function kickoff(engine: GameEngine, matchId: string): void {
    const date = findMatch(engine.world, matchId)!.match.date;
    while (engine.world.date < date) engine.advanceOneDay();
  }

  it('setCarried validates the stock; confiscated items are lost and leave no pyro', () => {
    const data = matchData(1);
    const engine = GameEngine.newGame(31, data);
    const matchId = toMatch(engine);
    const g = plannerGroup(engine.world)!;
    const flare = g.inventory.find((i) => i.type === 'flare')!;
    expect(engine.dispatch({ type: 'setCarried', matchId, carried: { nope: 1 } })).toMatchObject({ errorKey: 'error.matchday.carried.unknownItem' });
    expect(engine.dispatch({ type: 'setCarried', matchId, carried: { [flare.id]: 99 } })).toMatchObject({ errorKey: 'error.matchday.carried.tooMany' });
    expect(engine.dispatch({ type: 'setCarried', matchId, carried: { [flare.id]: 2 } })).toEqual({ ok: true });
    kickoff(engine, matchId);
    expect(engine.dispatch({ type: 'startLiveMatch', matchId })).toEqual({ ok: true });
    const plan = engine.world.matchdayPlans[matchId]!;
    expect(plan.prematch!.carried).toEqual([{ itemId: flare.id, type: 'flare', quantity: 2, confiscated: true }]);
    expect(stockOf(plannerGroup(engine.world)!, 'flare')).toBe(1);
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 5 });
    expect(engine.dispatch({ type: 'curvaAction', action: 'pyro' })).toMatchObject({ errorKey: 'error.matchday.panel.noPyro' });
  });

  it('pyro consumes a carried unit; the stock drops at the settlement', () => {
    const data = matchData(0);
    const engine = GameEngine.newGame(32, data);
    const matchId = toMatch(engine);
    const flare = plannerGroup(engine.world)!.inventory.find((i) => i.type === 'flare')!;
    engine.dispatch({ type: 'setCarried', matchId, carried: { [flare.id]: 2 } });
    kickoff(engine, matchId);
    engine.dispatch({ type: 'startLiveMatch', matchId });
    engine.dispatch({ type: 'advanceLiveMatch', minutes: 5 });
    expect(getCurvaPanelView(engine.world, data).pyroLeft).toBe(2);
    expect(engine.dispatch({ type: 'curvaAction', action: 'pyro' })).toEqual({ ok: true });
    expect(getCurvaPanelView(engine.world, data).pyroLeft).toBe(1);
    expect(stockOf(plannerGroup(engine.world)!, 'flare')).toBe(3);
    engine.dispatch({ type: 'finishLiveMatch' });
    expect(engine.world.matchdayPlans[matchId]!.settled).toBe(true);
    expect(stockOf(plannerGroup(engine.world)!, 'flare')).toBe(2);
  });
});

describe('save v6 -> v7', () => {
  it('adds rivalries, clashes, law, trips, inventory and pezza; old saves keep playing', () => {
    const w = createWorld(6, real) as unknown as Record<string, any>;
    for (const k of ['rivalries', 'clashes', 'law', 'trips']) delete w[k];
    for (const g of Object.values(w.groups) as any[]) {
      delete g.inventory;
      delete g.historicBanner;
      delete g.capturedBanners;
    }
    for (const fb of Object.values(w.fanbases) as any[]) for (const a of fb.aggregateGroups) delete a.bannerHeld;
    const migrated = migrateWorld(w, 6) as any;
    expect(migrated.clashes).toEqual({ pending: [], history: [] });
    expect(migrated.law.questore.severity).toBe(real.balance.law.questore.initial);
    expect(migrated.trips).toEqual({ history: [] });
    expect(Object.keys(migrated.rivalries)).toHaveLength(real.world.rivalries.rivalries.length);
    const g = Object.values(migrated.groups)[0] as any;
    expect(g.historicBanner.state).toBe('held');
    expect(g.inventory.length).toBeGreaterThan(0);
    expect(JSON.stringify(v6ToV7.migrate(w))).toBe(JSON.stringify(migrated));
    // Same shape as a fresh v7 world.
    expect(JSON.stringify(migrated)).toBe(JSON.stringify(createWorld(6, real)));
    const file = parseSaveFile({ format: 'ultras-save', version: 6, world: w });
    expect(file.version).toBe(CURRENT_SAVE_VERSION);
    const engine = GameEngine.fromWorld(file.world, real);
    for (let i = 0; i < 40; i++) engine.advanceOneDay();
    expect(engine.world.date > file.world.date).toBe(true);
  });
});
