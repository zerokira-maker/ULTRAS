import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { Rng } from '@/core/rng';
import { executeCommand } from '@/core/commands';
import type { GameData } from '@/data/loader';
import enJson from '@/i18n/en.json';
import itJson from '@/i18n/it.json';
import { CLASH_FACTORS, CLASH_PHASES, CLASH_PLACES, type ClashPlace } from '@/data/schemas/clashesBalance';
import { buildClashContext, openClash } from '@/sim/clashes/open';
import { clashPower, effectiveNumbers, sidePowers } from '@/sim/clashes/power';
import { drawOutcome, policeChance } from '@/sim/clashes/resolve';
import { playPhases } from '@/sim/clashes/phases';
import { clashesSystem } from '@/sim/clashes/system';
import type { ClashContext } from '@/sim/clashes/types';
import { getDecision } from '@/sim/events/views';
import { protagonistGroupId } from '@/sim/group/queries';
import { stockOf } from '@/sim/group/inventory';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry } from '@/sim/rivals/relations';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const real = realData();

/** No police, unless a test wants it. */
const calm = (mutate: (d: GameData) => void = () => undefined): GameData =>
  dataWith((d) => {
    for (const p of Object.values(d.balance.clashes.places)) p.police = 0;
    d.balance.clashes.police.escort = 0;
    d.balance.clashes.police.heatWeight = 0;
    mutate(d);
  });

function opponentOf(ctx: TestContext): string {
  const other = ctx.data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId && (ctx.world.fanbases[c.id]?.aggregate.numbers ?? 0) > 0);
  return (other ?? ctx.data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!).id;
}

function context(ctx: TestContext, extra: Partial<ClashContext> = {}): ClashContext {
  const groupId = protagonistGroupId(ctx.world)!;
  return { ...buildClashContext(ctx, { place: 'station', opponentClubId: opponentOf(ctx) }, groupId), ...extra };
}

describe('clash power and outcome (sez. 18.3)', () => {
  it('power follows the formula: N_eff = n^0.8, weights /20, modifiers multiply', () => {
    const side = { numbers: 100, physique: 10, courage: 10, organization: 10, cohesion: 50, morale: 50 };
    const mods = { morale: 1, terrain: 1, surprise: 1, items: 1 };
    const q = (0.4 * 10 + 0.25 * 10 + 0.2 * 10 + 0.15 * 10) / 20;
    expect(clashPower(real, side, mods)).toBeCloseTo(100 ** 0.8 * q, 6);
    expect(clashPower(real, side, { ...mods, terrain: 1.15, surprise: 1.3 })).toBeCloseTo(100 ** 0.8 * q * 1.15 * 1.3, 6);
    expect(effectiveNumbers(real, 200) / effectiveNumbers(real, 100)).toBeLessThan(2);
  });

  it('the stronger side wins more often, never surely; police come first', () => {
    const data = calm();
    const ctx = testContext(data, 3);
    const c = context(ctx);
    const winRate = (ratio: number): number => {
      const rng = Rng.fromSeed(99);
      let wins = 0;
      for (let i = 0; i < 2000; i++) {
        const o = drawOutcome(ctx.world, data, c, 'confront', ratio, 1, rng);
        if (o === 'win' || o === 'decisiveWin') wins += 1;
      }
      return wins / 2000;
    };
    const weak = winRate(0.6);
    const even = winRate(1);
    const strong = winRate(1.5);
    expect(weak).toBeLessThan(even);
    expect(even).toBeLessThan(strong);
    expect(strong).toBeLessThan(1);
    expect(weak).toBeGreaterThan(0);
    // Police always: the fight never gets to the logistic.
    const police = calm((d) => {
      d.balance.clashes.places.station.police = 1;
      d.balance.clashes.police.max = 1;
    });
    const pctx = testContext(police, 3);
    expect(drawOutcome(pctx.world, police, context(pctx), 'confront', 10, 1, Rng.fromSeed(1))).toBe('police');
  });

  it('police chance depends on the place, the escort and the heat', () => {
    const ctx = testContext(real, 4);
    const at = (extra: Partial<ClashContext>) => policeChance(ctx.world, real, context(ctx, extra), 'confront');
    expect(at({ place: 'outflow' })).toBeGreaterThan(at({ place: 'serviceArea' }));
    expect(at({ place: 'station', escort: true })).toBeGreaterThan(at({ place: 'station' }));
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const before = at({ place: 'city' });
    g.stats.heat = 100;
    expect(at({ place: 'city' })).toBeGreaterThan(before);
    expect(at({ place: 'march', escort: true })).toBeLessThanOrEqual(real.balance.clashes.police.max);
  });

  it('more people and surprise raise our power', () => {
    const ctx = testContext(real, 5);
    const small = sidePowers(ctx.world, real, context(ctx, { ownNumbers: 20 }), 'confront');
    const big = sidePowers(ctx.world, real, context(ctx, { ownNumbers: 80 }), 'confront');
    const ambush = sidePowers(ctx.world, real, context(ctx, { ownNumbers: 20, canAmbush: true }), 'ambush');
    expect(big.own).toBeGreaterThan(small.own);
    expect(ambush.own).toBeGreaterThan(small.own);
    expect(small.opponent).toBeCloseTo(big.opponent, 9);
  });
});

describe('clash flow', () => {
  it('without the protagonist it resolves at once: record, stats, rivalry, determinism', () => {
    const run = () => {
      const ctx = testContext(calm(), 7);
      const opp = opponentOf(ctx);
      const res = openClash(ctx, { place: 'station', opponentClubId: opp, protagonistPresent: false, ownNumbers: 60 });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error('no clash');
      expect(res.pending).toBe(false);
      expect(ctx.world.clashes.history).toHaveLength(1);
      const r = ctx.world.clashes.history[0]!;
      if (['decisiveWin', 'win', 'draw', 'defeat', 'flight', 'police'].includes(r.resolution))
        expect(getRivalry(ctx.world, ctx.data, ctx.world.followedClubId, opp).stored).toBe(true);
      return JSON.stringify([ctx.world.clashes, ctx.world.groups, ctx.world.rivalries, ctx.world.members]);
    };
    expect(run()).toBe(run());
  });

  it('the protagonist is there by default unless injured; a DASPO keeps him away from the stadium only', () => {
    const ctx = testContext(calm(), 8);
    const opp = opponentOf(ctx);
    const groupId = ctx.world.fanbases[ctx.world.followedClubId]!.groupIds[0]!;
    const present = (place: ClashPlace): boolean => buildClashContext(ctx, { place, opponentClubId: opp }, groupId).protagonistPresent;
    const p = getProtagonist(ctx.world);
    for (const place of CLASH_PLACES) expect(present(place)).toBe(true);
    p.status.daspo = { from: ctx.world.date, until: addDays(ctx.world.date, 365), reporting: false };
    for (const place of ['march', 'prematch', 'outflow'] as const) expect(present(place)).toBe(false);
    for (const place of ['station', 'serviceArea', 'city'] as const) expect(present(place)).toBe(true);
    // An explicit value still wins.
    expect(buildClashContext(ctx, { place: 'outflow', opponentClubId: opp, protagonistPresent: true }, groupId).protagonistPresent).toBe(true);
    // Absent: resolved at once, no decision, no personal effects.
    const res = openClash(ctx, { place: 'outflow', opponentClubId: opp, groupId, ownNumbers: 60 });
    expect(res.ok && !res.pending && res.record?.protagonist === null).toBe(true);
    expect(ctx.world.inbox.some((m) => m.kind === 'decision')).toBe(false);
    p.status.daspo = null;
    p.status.injuryUntil = addDays(ctx.world.date, 10);
    for (const place of CLASH_PLACES) expect(present(place)).toBe(false);
  });

  it('a low-level protagonist answers with his stance through resolveDecision', () => {
    const ctx = testContext(calm(), 8);
    const res = openClash(ctx, { place: 'station', opponentClubId: opponentOf(ctx), ownNumbers: 400, opponentNumbers: 10 });
    expect(res.ok && res.pending).toBe(true);
    const pending = ctx.world.clashes.pending[0]!;
    expect(pending.stage).toBe('stance');
    const view = getDecision(ctx.world, ctx.data, pending.messageId)!;
    expect(view.choices.map((c) => c.id)).toEqual(['front', 'rear', 'protect', 'flee']);
    expect(ctx.interrupts.some((i) => i.reason === 'decision')).toBe(true);
    expect(executeCommand(ctx, { type: 'resolveDecision', messageId: pending.messageId, choiceId: 'front' })).toEqual({ ok: true });
    expect(ctx.world.clashes.pending.filter((c) => c.stage !== 'loot')).toHaveLength(0);
    const record = ctx.world.clashes.history.at(-1) ?? null;
    const lootPending = ctx.world.clashes.pending.find((c) => c.stage === 'loot');
    expect(record?.protagonist?.stance ?? lootPending?.record?.protagonist?.stance).toBe('front');
  });

  it('the protagonist who leads takes the group choice; withdrawing means no fight', () => {
    const data = calm((d) => {
      d.balance.clashes.decision.groupLevel = 0;
    });
    const ctx = testContext(data, 9);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const respect0 = g.stats.respect;
    openClash(ctx, { place: 'serviceArea', opponentClubId: opponentOf(ctx) });
    const pending = ctx.world.clashes.pending[0]!;
    expect(pending.stage).toBe('group');
    const view = getDecision(ctx.world, data, pending.messageId)!;
    expect(view.choices.find((c) => c.id === 'ambush')?.available).toBe(false);
    expect(view.choices.find((c) => c.id === 'confront')?.riskHint).not.toBeNull();
    expect(executeCommand(ctx, { type: 'resolveDecision', messageId: pending.messageId, choiceId: 'ambush' })).toMatchObject({
      ok: false,
      errorKey: 'error.events.choiceUnavailable',
    });
    expect(executeCommand(ctx, { type: 'resolveDecision', messageId: pending.messageId, choiceId: 'withdraw' })).toEqual({ ok: true });
    const r = ctx.world.clashes.history.at(-1)!;
    expect(r.resolution).toBe('withdrawn');
    expect(r.injured + r.arrested).toBe(0);
    expect(g.stats.respect).toBeLessThan(respect0);
  });

  it('illegal loot waits for keep / discard; kept items go to the stock', () => {
    const data = calm((d) => {
      d.balance.clashes.resolution.bands.decisiveWin = 0;
      d.balance.clashes.outcomes.decisiveWin.loot = 1;
      for (const [id, t] of Object.entries(d.balance.items.types)) t.lootWeight = id === 'firecracker' ? 1 : 0;
    });
    const ctx = testContext(data, 10);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    openClash(ctx, { place: 'city', opponentClubId: opponentOf(ctx), ownNumbers: 300, opponentNumbers: 5 });
    const stance = ctx.world.clashes.pending[0]!;
    executeCommand(ctx, { type: 'resolveDecision', messageId: stance.messageId, choiceId: 'rear' });
    const loot = ctx.world.clashes.pending[0]!;
    expect(loot.stage).toBe('loot');
    expect(loot.record!.resolution).toBe('decisiveWin');
    const units = loot.loot.reduce((a, e) => a + e.quantity, 0);
    expect(units).toBeGreaterThan(0);
    const before = stockOf(g, 'firecracker');
    executeCommand(ctx, { type: 'resolveDecision', messageId: loot.messageId, choiceId: 'keep' });
    expect(stockOf(g, 'firecracker')).toBe(before + units);
    expect(ctx.world.clashes.history.at(-1)!.loot).toEqual([{ type: 'firecracker', quantity: units }]);
  });

  it('a rout with the pezza there can cost the pezza: burned at once, holder, rivalry, the group is about to end', () => {
    const data = calm((d) => {
      d.balance.clashes.resolution.bands = { decisiveWin: 1, win: 1, draw: 1, defeat: 1 };
      d.balance.clashes.outcomes.flight.pezzaLoss = 1;
    });
    const ctx = testContext(data, 11);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const opp = opponentOf(ctx);
    openClash(ctx, { place: 'march', opponentClubId: opp, protagonistPresent: false, pezzaPresent: true, ambushed: true });
    const r = ctx.world.clashes.history.at(-1)!;
    expect(r.resolution).toBe('flight');
    expect(r.pezzaLost).toBe(true);
    expect(g.historicBanner.state).toBe('lost');
    expect(g.historicBanner.holder?.clubId).toBe(opp);
    expect(getRivalry(ctx.world, data, ctx.world.followedClubId, opp).value).toBeLessThan(0);
    expect(ctx.world.banners!.ending).toEqual([g.id]);
    expect(ctx.world.banners!.thefts.at(-1)).toMatchObject({ byClubId: opp, fromGroupId: g.id, burnedOn: ctx.world.date });
  });

  it('an unanswered decision takes its default the next day', () => {
    const ctx = testContext(calm(), 12);
    openClash(ctx, { place: 'station', opponentClubId: opponentOf(ctx), ownNumbers: 400, opponentNumbers: 10 });
    expect(ctx.world.clashes.pending).toHaveLength(1);
    ctx.setDate('2099-01-01');
    clashesSystem.onDayStart!(ctx);
    const left = ctx.world.clashes.pending.filter((c) => c.stage !== 'loot');
    expect(left).toHaveLength(0);
    const msg = ctx.world.inbox.find((m) => m.kind === 'decision')!;
    expect(msg.resolution).toMatchObject({ choiceId: 'rear', auto: true });
  });
});

describe('a clash in three phases', () => {
  it('each factor weighs in its own moment, and the story names it', () => {
    const data = calm((d) => {
      for (const p of ['approach', 'contact', 'hold'] as const) d.balance.clashes.phases[p].noise = 0;
      d.balance.clashes.phases.carry = 0;
    });
    const ahead = playPhases(data, { organization: 0.4 }, Rng.fromSeed(1)).phases;
    expect(ahead.map((p) => [p.phase, p.side, p.reason])).toEqual([
      ['approach', 'own', 'organization'],
      ['contact', 'even', 'even'],
      ['hold', 'even', 'even'],
    ]);
    const frayed = playPhases(data, { cohesion: -0.4 }, Rng.fromSeed(1)).phases;
    expect(frayed.at(-1)).toMatchObject({ phase: 'hold', side: 'opponent', reason: 'cohesion' });
    // Broken before the end: the last phase is not played.
    expect(playPhases(data, { numbers: 5 }, Rng.fromSeed(1)).phases).toHaveLength(1);
  });

  it('every reason that can come up has its line in both languages', () => {
    const missing: string[] = [];
    for (const [lng, tree] of Object.entries({ it: itJson, en: enJson })) {
      const lines = tree.clashStory.reason as Record<string, Record<string, unknown>>;
      for (const phase of CLASH_PHASES)
        for (const f of [...CLASH_FACTORS.filter((k) => real.balance.clashes.phases[phase].weights[k] > 0), 'chance'])
          for (const side of ['own', 'opponent'])
            if (!(lines[phase]?.[f] as Record<string, string> | undefined)?.[side]) missing.push(`${lng}.${phase}.${f}.${side}`);
    }
    expect(missing).toEqual([]);
  });
});
