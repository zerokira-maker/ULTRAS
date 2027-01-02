/** People outside the curva the group helps (sim/group/solidarity.ts): the occasions of a season, what they bring, what NPC leaders do. */
import { describe, expect, it } from 'vitest';
import itJson from '@/i18n/it.json';
import enJson from '@/i18n/en.json';
import { addDays } from '@/core/date';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { conditionSchema, effectSchema, type Condition, type Effect } from '@/data/schemas/events';
import { SOLIDARITY_KINDS, SOLIDARITY_MEANS } from '@/data/schemas/solidarityBalance';
import { paramsOfKeys } from '@/data/textCatalog';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { evaluateCondition } from '@/sim/events/conditions';
import { missingParams } from '@/sim/events/context';
import { applyEffect, applyEffects } from '@/sim/events/effects';
import { eventDef, fireEvent, prepareEvent, resolveDecision } from '@/sim/events/engine';
import { activeGroups, groupMembers } from '@/sim/group/queries';
import { occasionsOf, solidarityMonth } from '@/sim/group/solidarity';
import type { Group } from '@/sim/group/types';
import { getGroupDetail } from '@/sim/group/views';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry, setRivalry } from '@/sim/rivals/relations';
import { activeTruce } from '@/sim/rivals/truces';
import { whoCan, workOf } from '@/ui/guide/rules';
import { as, clubData, relation, setRelation, setup, US } from './clubHelpers';
import { realData, type TestContext } from './helpers';
import { autumn, movementData, pass, told } from './movementHelpers';

const real = realData();
const noScope = { actors: {}, params: {} };
const HELP: Effect = { type: 'solidarity', kind: 'family', means: 'volunteers' };
const MONEY: Effect = { type: 'solidarity', kind: 'hospital', means: 'money', amount: 250 };
const NO: Effect = { type: 'solidarity', kind: 'family', means: 'none' };

/** The two old events of the leader, no NPC initiative; one occasion a season unless a test wants two. */
const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  clubData((d) => {
    d.events = structuredClone(real.events.filter((e) => e.id === 'ld-ward' || e.id === 'ld-park'));
    d.balance.solidarity.twice = 0;
    Object.assign(d.balance.solidarity.npc, { base: 0, care: 0 });
    mutate(d);
  });
const plain = quiet();
const twice = quiet((d) => (d.balance.solidarity.twice = 1));
const cfg = plain.balance.solidarity;

/** 6 October, in a group with money, and everything else in the middle. */
function scene(data = plain, role: string = ROLE.groupLeader, seed = 7) {
  const ctx = setup(data, seed);
  ctx.setDate(`${ctx.world.season}-10-06`);
  const { p, group } = as(ctx, role);
  reset(ctx, group);
  return { ctx, p, group };
}

function reset(ctx: TestContext, group: Group): void {
  group.treasury = 2000;
  group.stats.publicImage = 50;
  setRelation(ctx, group, 0);
  for (const m of groupMembers(ctx.world, group)) m.status.morale = 50;
}

const later = (ctx: TestContext, n: number): void => ctx.setDate(addDays(ctx.world.date, n));
const holds = (ctx: TestContext, c: Condition): boolean => evaluateCondition(ctx, c, noScope);
const open = (ctx: TestContext): boolean => holds(ctx, { type: 'solidarity', open: true });
const honour = (group: Group) => (group.honour?.reasons ?? []).filter((r) => r.kind === 'solidarity');
const ready = (ctx: TestContext, id: string) => prepareEvent(ctx, eventDef(ctx.data, id)!);

/** What a deed moves, from the middle. */
function gains(ctx: TestContext, group: Group, e: Effect) {
  reset(ctx, group);
  const before = group.honour?.value ?? 50;
  applyEffect(ctx, e, noScope);
  return {
    image: group.stats.publicImage - 50,
    honour: (group.honour?.value ?? 50) - before,
    club: relation(ctx, group),
    morale: ctx.world.members[group.memberIds[0]!]!.status.morale - 50,
    cash: group.treasury - 2000,
  };
}

/** The old event comes out and gets this answer. */
function answer(ctx: TestContext, id: string, choice: string): void {
  fireEvent(ctx, eventDef(ctx.data, id)!, ready(ctx, id)!);
  expect(resolveDecision(ctx, ctx.world.events.pending.find((d) => d.eventId === id)!.messageId, choice)).toEqual({ ok: true });
}

describe('the occasions of a season', () => {
  it('one, or two some time apart; the next season starts again', () => {
    for (const [data, max] of [[plain, 1], [twice, 2]] as const) {
      const { ctx } = scene(data);
      for (let i = 0; i < max; i++) {
        expect(open(ctx)).toBe(true);
        applyEffect(ctx, HELP, noScope);
        expect(open(ctx)).toBe(false);
        later(ctx, cfg.gapDays - 1);
        expect(open(ctx)).toBe(false);
        later(ctx, 1);
      }
      expect(open(ctx)).toBe(false);
      ctx.world.season += 1;
      expect(open(ctx)).toBe(true);
    }
  });

  it('with the shipped number some seasons have one and some two', () => {
    const { ctx, group } = scene(real);
    const counts = new Set<number>();
    for (let i = 0; i < 40; i++) {
      counts.add(occasionsOf(ctx.world, real, group));
      ctx.world.season += 1;
    }
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('the ward and the park are among them', () => {
    const { ctx, group } = scene();
    expect([ready(ctx, 'ld-ward'), ready(ctx, 'ld-park')]).not.toContain(null);
    answer(ctx, 'ld-ward', 'fund');
    expect(group.treasury).toBe(1750);
    expect(group.solidarity).toMatchObject({ used: 1, deeds: [{ kind: 'hospital', means: 'money', show: false }] });
    later(ctx, 200);
    expect([ready(ctx, 'ld-ward'), ready(ctx, 'ld-park')]).toEqual([null, null]);
  });

  it('one already on the table is the occasion: no other comes out', () => {
    const { ctx } = scene(twice);
    fireEvent(ctx, eventDef(twice, 'ld-park')!, ready(ctx, 'ld-park')!);
    expect(ready(ctx, 'ld-ward')).toBeNull();
  });

  it('a no uses it, and nothing has been done', () => {
    for (const [id, choice] of [['ld-ward', 'other'], ['ld-park', 'no']] as const) {
      const { ctx, group } = scene();
      answer(ctx, id, choice);
      expect(group.solidarity).toMatchObject({ used: 1, deeds: [] });
      expect([group.treasury, group.stats.publicImage, relation(ctx, group), honour(group)]).toEqual([2000, 50, 0, []]);
      expect([open(ctx), holds(ctx, { type: 'solidarityDone', withinDays: 999 })]).toEqual([false, false]);
    }
  });
});

describe('what it brings', () => {
  it('money of the cash box, with its own line in the books; image, honour, club, morale', () => {
    const { ctx, group } = scene();
    const m = cfg.means.money;
    const g = gains(ctx, group, MONEY);
    expect(g.cash).toBe(-250);
    expect(group.ledger.at(-1)!.lines.solidarity).toBe(-250);
    expect(g.image).toBeCloseTo(m.image);
    expect(g.club).toBeCloseTo(m.club);
    expect(g.morale).toBeCloseTo(m.morale);
    expect(g.honour).toBe(plain.balance.honour.deeds.solidarity);
  });

  it('never below zero: with less it is worth less, and never nothing', () => {
    const { ctx, group } = scene();
    group.treasury = 100;
    applyEffect(ctx, MONEY, noScope);
    expect(group.treasury).toBe(0);
    expect(group.stats.publicImage - 50).toBeCloseTo(cfg.means.money.image * 0.4);
    later(ctx, 400);
    group.stats.publicImage = 50;
    applyEffect(ctx, MONEY, noScope);
    expect(group.treasury).toBe(0);
    expect(group.stats.publicImage - 50).toBeCloseTo(cfg.means.money.image * cfg.least);
  });

  it('people cost nothing; gone half well it is worth less', () => {
    const { ctx, group } = scene();
    const full = gains(ctx, group, HELP);
    expect(full.cash).toBe(0);
    later(ctx, 400);
    expect(gains(ctx, group, { ...HELP, scale: 0.35 }).image).toBeCloseTo(full.image * 0.35);
  });

  it('less and less when it is often; after a year it is new again', () => {
    const { ctx, group } = scene();
    const first = gains(ctx, group, HELP);
    const second = gains(ctx, group, HELP);
    const third = gains(ctx, group, HELP);
    expect(second.image).toBeCloseTo(first.image * cfg.returns.factor);
    expect(third.image).toBeCloseTo(first.image * cfg.returns.factor ** 2);
    expect(second.honour).toBeLessThan(first.honour);
    gains(ctx, group, HELP);
    const known = honour(group).length;
    // By now nobody thinks better of them for it.
    expect(gains(ctx, group, HELP).honour).toBe(0);
    expect(honour(group)).toHaveLength(known);
    later(ctx, cfg.returns.days + 1);
    expect(gains(ctx, group, HELP).image).toBeCloseTo(first.image);
  });

  it('to be seen: more image, no honour', () => {
    const shown = scene();
    const silent = scene();
    const a = gains(shown.ctx, shown.group, { ...MONEY, show: true } as Effect);
    const b = gains(silent.ctx, silent.group, MONEY);
    expect(a.image).toBeGreaterThan(b.image);
    expect(a.morale).toBeLessThan(b.morale);
    expect([a.honour, honour(shown.group)]).toEqual([0, []]);
    expect(b.honour).toBeGreaterThan(0);
  });

  it('the condition on what was done: kind, days, seen or not', () => {
    const { ctx, group } = scene();
    applyEffect(ctx, { type: 'solidarity', kind: 'calamity', means: 'material', amount: 100, show: true }, noScope);
    later(ctx, 10);
    const done = (more: Partial<Extract<Condition, { type: 'solidarityDone' }>>) => holds(ctx, { type: 'solidarityDone', withinDays: 10, ...more });
    expect([done({}), done({ withinDays: 9 })]).toEqual([true, false]);
    expect([done({ kinds: ['calamity', 'family'] }), done({ kinds: ['hospital'] })]).toEqual([true, false]);
    expect([done({ show: true }), done({ show: false })]).toEqual([true, false]);
    for (let i = 0; i < 20; i++) applyEffect(ctx, HELP, noScope);
    expect(group.solidarity!.deeds).toHaveLength(cfg.remember);
  });

  it('the schema refuses what makes no sense', () => {
    const bad = [{ ...NO, show: true }, { ...NO, amount: 100 }, { ...HELP, amount: 100 }, { ...HELP, show: false }, { ...HELP, kind: 'party' }];
    for (const e of bad) expect(effectSchema.safeParse(e).success, JSON.stringify(e)).toBe(false);
    for (const e of [NO, HELP, MONEY]) expect(effectSchema.safeParse(e).success).toBe(true);
    expect(conditionSchema.safeParse({ type: 'solidarity', open: false }).success).toBe(false);
  });
});

describe('with the people of a rival', () => {
  it('a van for their town and a request: rivals who have become a little less hostile still answer', () => {
    const data = movementData((d) => Object.assign(d.balance.movement.truce.answer, { min: 1, max: 1 }));
    const { ctx } = autumn(data, ROLE.groupLeader);
    const foe = real.world.clubs.clubs.find((c) => c.id !== US)!.id;
    setRivalry(ctx.world, data, US, foe, -35);
    applyEffects(ctx, [{ type: 'rivalry', kind: 'solidarity', opponent: 'match', scale: 0.6 }, { type: 'truce', op: 'offer' }], { ...noScope, clubs: { opponent: foe } });
    expect(getRivalry(ctx.world, data, US, foe).type).toBe('neutral');
    expect([ctx.world.truces?.ask?.clubId, told(ctx, 'truceMsg')]).toEqual([foe, []]);
    pass(ctx, data.balance.movement.truce.answerDays.max);
    expect([activeTruce(ctx.world)?.clubId, told(ctx, 'truceMsg')]).toEqual([foe, ['yes']]);
  });
});

describe('the leaders who are not him', () => {
  const sure = (mutate: (d: GameData) => void = () => undefined) => quiet((d) => {
    d.balance.solidarity.twice = 1;
    d.balance.solidarity.npc.base = 1;
    mutate(d);
  });
  const printed = (ctx: TestContext) => ctx.world.news.filter((n) => n.titleKey.startsWith(['news', 'solidarity', ''].join('.')));

  it('once a season each, told once in the local news', () => {
    const { ctx } = scene(sure(), 'card-holder');
    const groups = activeGroups(ctx.world).filter((g) => g.clubId === US);
    for (let i = 0; i < 6; i++) {
      solidarityMonth(ctx);
      later(ctx, 31);
    }
    for (const g of groups) expect(g.solidarity, g.name).toMatchObject({ used: 1, deeds: [{}] });
    const news = printed(ctx);
    expect(news).toHaveLength(groups.length);
    for (const n of news) {
      expect(n.scope).toBe('local');
      expect(missingParams(paramsOfKeys(real.text, [n.titleKey, n.bodyKey]), n.params ?? {}), n.bodyKey).toEqual([]);
    }
    ctx.world.season += 1;
    solidarityMonth(ctx);
    expect(printed(ctx)).toHaveLength(2 * groups.length);
  });

  it('not for a group the protagonist leads, nor while he has one on the table', () => {
    const led = scene(sure());
    solidarityMonth(led.ctx);
    expect(led.group.solidarity).toBeUndefined();
    const asked = scene(sure(), ROLE.viceLeader);
    fireEvent(asked.ctx, eventDef(asked.ctx.data, 'ld-park')!, { actors: {}, params: {} });
    solidarityMonth(asked.ctx);
    expect(asked.group.solidarity).toBeUndefined();
  });

  it('worth less than what he does himself, and what costs only with money to spare', () => {
    const { ctx, group } = scene(sure((d) => (d.balance.solidarity.npc.show = 0)), 'card-holder');
    const npc = cfg.npc;
    for (const g of activeGroups(ctx.world)) g.treasury = 0;
    for (let i = 0; i < 12; i++) {
      solidarityMonth(ctx);
      ctx.world.season += 1;
      later(ctx, 365);
    }
    for (const g of activeGroups(ctx.world)) {
      expect(g.treasury).toBe(0);
      expect((g.solidarity?.deeds ?? []).every((d) => d.means === 'volunteers')).toBe(true);
    }
    for (let i = 0; i < 12; i++) {
      reset(ctx, group);
      solidarityMonth(ctx);
      const { means } = group.solidarity!.deeds.at(-1)!;
      expect(group.treasury).toBe(means === 'volunteers' ? 2000 : 2000 - npc.cost);
      expect(group.stats.publicImage - 50).toBeLessThanOrEqual(cfg.means[means].image * npc.scale + 1e-9);
      ctx.world.season += 1;
      later(ctx, 365);
    }
  });

  it('same seed, same deeds', () => {
    const data = quiet((d) => Object.assign(d.balance.solidarity.npc, { base: 0.3, care: 0.2 }));
    const run = () => {
      const { ctx } = scene(data, 'card-holder');
      for (let i = 0; i < 10; i++) {
        solidarityMonth(ctx);
        later(ctx, 30);
      }
      return activeGroups(ctx.world).map((g) => g.solidarity ?? null);
    };
    expect(run()).toEqual(run());
  });
});

describe('older saves, views and texts', () => {
  it('a group that never had one has nothing written down, and nothing moves by itself', () => {
    const { ctx, group } = scene();
    expect(activeGroups(ctx.world).every((g) => g.solidarity === undefined)).toBe(true);
    const before = structuredClone(ctx.world);
    const rng = ctx.rng.getState();
    expect([open(ctx), holds(ctx, { type: 'solidarityDone', withinDays: 999 })]).toEqual([true, false]);
    solidarityMonth(ctx);
    expect(ctx.world).toEqual(before);
    expect(ctx.rng.getState()).toEqual(rng);
    expect(getGroupDetail(ctx.world, plain, group.id).solidarity).toBeNull();
  });

  it('what was done is in the save and on the page of the group', () => {
    const { ctx, group } = scene();
    applyEffect(ctx, MONEY, noScope);
    const parsed = parseSaveFile(JSON.parse(JSON.stringify(createSaveFile(ctx.world)))) as unknown as { world: typeof ctx.world };
    expect(parsed.world.groups[group.id]!.solidarity).toEqual(group.solidarity);
    expect(getGroupDetail(ctx.world, plain, group.id).solidarity).toEqual({ kind: 'hospital', means: 'money', date: ctx.world.date, show: false });
  });

  it('without a group there is no occasion', () => {
    const ctx = setup(plain);
    const p = getProtagonist(ctx.world);
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    expect([open(ctx), holds(ctx, { type: 'solidarityDone', withinDays: 999 })]).toEqual([false, false]);
    applyEffect(ctx, MONEY, noScope);
    expect(activeGroups(ctx.world).every((g) => g.solidarity === undefined)).toBe(true);
  });

  it('the vice sees to it, who leads a part of the group can propose it', () => {
    expect(whoCan('solidarity')).toEqual(['group-leader', 'vice-leader', 'section-head', 'communications-head', 'recruitment-head']);
    expect(workOf('vice-leader').directs).toContain('guide.area.solidarity');
    expect(workOf('section-head').asks).toContain('guide.area.solidarity');
  });

  it('every label is there in both languages', () => {
    for (const t of [itJson, enJson]) {
      expect(Object.keys(t.solidarityUi.kind)).toEqual([...SOLIDARITY_KINDS]);
      expect(Object.keys(t.solidarityUi.means)).toEqual([...SOLIDARITY_MEANS]);
      expect(Object.keys(t.news.solidarity)).toEqual([...SOLIDARITY_KINDS, 'shown']);
    }
  });
});
