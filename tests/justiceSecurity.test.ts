/** Informers, checks inside the group and searches at home (M7, block 7). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { ROLE } from '@/data/schemas/content';
import type { GameData } from '@/data/loader';
import type { InformerOp } from '@/data/schemas/justiceBalance';
import { applyEffect } from '@/sim/events/effects';
import { getDecision } from '@/sim/events/views';
import { policeChance } from '@/sim/clashes/resolve';
import { addItems, stockOf } from '@/sim/group/inventory';
import type { Group } from '@/sim/group/types';
import { checkChance } from '@/sim/law/check';
import { homeSearchChance, knockAtHome, weeklyHomeSearch } from '@/sim/law/homeSearch';
import { informerMonth, informerWeight, leakFactor, leakOf, noteLeak, policeTip } from '@/sim/law/informer';
import { searchStorage } from '@/sim/law/search';
import { answerSuspect } from '@/sim/law/suspect';
import { lawSystem } from '@/sim/law/system';
import { getJusticeView } from '@/sim/law/views';
import { getRelation } from '@/sim/members/relations';
import type { Member, Protagonist } from '@/sim/members/types';
import { as, send, staff } from './mediaHelpers';
import { realData, type TestContext } from './helpers';
import { accuse, justiceData, later, plainMembers, printed, setup, told } from './justiceHelpers';

const real = realData();
const { informer: cfg, check, homeSearch } = real.balance.justice;
const { suspicion } = cfg;
const OK = { ok: true };
const found = () => 0;
const error = (key: string) => ({ ok: false, errorKey: `error.law.${key}` });

/** Every check ends the way the test wants. */
const checkData = (how: 'right' | 'wrong' | 'nothing', clues: 'strong' | 'weak' = 'strong', more: (d: GameData) => void = () => undefined) =>
  justiceData({}, (d) => {
    const c = d.balance.justice.check;
    c.base = how === 'right' ? 5 : -5;
    c.wrong = how === 'wrong' ? 1 : 0;
    c.strong = clues === 'strong' ? { right: 1, wrong: 1 } : { right: 0, wrong: 0 };
    more(d);
  });

interface Scene {
  ctx: TestContext;
  p: Protagonist;
  group: Group;
  spy: Member;
}

/** Our group with somebody who talks, the protagonist in this role. */
function scene(data: GameData, role: string = ROLE.groupLeader, talks = true): Scene {
  const ctx = setup(data);
  const { p, group } = as(ctx, role);
  lawSystem.onDayStart!(ctx);
  const spy = plainMembers(ctx, group)[0]!;
  if (talks) ctx.world.law.security.informer = { memberId: spy.id, since: ctx.world.date };
  return { ctx, p, group, spy };
}

const pendingSuspect = ({ world }: TestContext) => world.events.pending.find((d) => d.eventId.startsWith('law-suspect-'));

/** Start, wait, and the name on the table. */
function runCheck({ ctx }: Scene): string | undefined {
  expect(send(ctx, 'startInnerCheck')).toEqual(OK);
  later(ctx, check.days);
  lawSystem.onDayStart!(ctx);
  return ctx.world.law.security.suspect?.memberId;
}

function decide({ ctx }: Scene, choiceId: InformerOp): void {
  const messageId = pendingSuspect(ctx)!.messageId;
  expect(send(ctx, 'resolveDecision', { messageId, choiceId })).toEqual(OK);
}

describe('who starts talking', () => {
  it('the inclined ones only, more often under pressure', () => {
    const { ctx, spy } = scene(justiceData(), 'card-holder', false);
    const weight = () => informerWeight(ctx.world, ctx.data, spy);
    spy.hidden.informantRisk = cfg.minRisk - 1;
    expect(weight()).toBe(0);
    spy.hidden.informantRisk = cfg.minRisk + 2;
    spy.status.morale = 80;
    expect(weight()).toBe(3);
    spy.status.morale = cfg.lowMorale - 1;
    expect(weight()).toBeCloseTo(3 * cfg.pressure.lowMorale);
    const trial = accuse(ctx, spy);
    expect(weight()).toBeCloseTo(3 * cfg.pressure.lowMorale * cfg.pressure.trial);
    trial.neglected = true;
    trial.stage = 'closed';
    expect(weight()).toBeCloseTo(3 * cfg.pressure.lowMorale * cfg.pressure.neglected);
  });

  it('never the protagonist or the leader, one at a time, with a rest in between', () => {
    const { ctx, p, group } = scene(justiceData({}, (d) => void (d.balance.justice.informer.monthlyChance = 100)), 'card-holder', false);
    const leader = group.roles[ROLE.groupLeader]![0]!;
    for (const id of group.memberIds) ctx.world.members[id]!.hidden.informantRisk = 1;
    p.hidden.informantRisk = 20;
    ctx.world.members[leader]!.hidden.informantRisk = 20;
    group.stats.heat = 50;
    informerMonth(ctx);
    expect(ctx.world.law.security.informer).toBeNull();
    const m = plainMembers(ctx, group)[0]!;
    m.hidden.informantRisk = 20;
    informerMonth(ctx);
    expect(ctx.world.law.security.informer).toMatchObject({ memberId: m.id });

    later(ctx, cfg.lifeDays);
    lawSystem.onDayStart!(ctx);
    expect(ctx.world.law.security).toMatchObject({ informer: null, lastInformerEnd: ctx.world.date });
    later(ctx, cfg.restDays - 1);
    informerMonth(ctx);
    expect(ctx.world.law.security.informer).toBeNull();
    later(ctx, 1);
    informerMonth(ctx);
    expect(ctx.world.law.security.informer).not.toBeNull();
    expect(told(ctx)).toEqual([]);
  });

  it('nobody talks in a group without heat', () => {
    const { ctx, group, spy } = scene(justiceData({}, (d) => void (d.balance.justice.informer.monthlyChance = 1)), 'card-holder', false);
    spy.hidden.informantRisk = 20;
    group.stats.heat = 0;
    informerMonth(ctx);
    expect(ctx.world.law.security.informer).toBeNull();
  });
});

describe('what he is worth to the questura', () => {
  it('more searches and police while he talks, the other way round while he is fed; nothing to the other groups', () => {
    const { ctx, group, spy } = scene(justiceData());
    const other = ctx.world.fanbases[group.clubId]!.groupIds.map((id) => ctx.world.groups[id]!).find((g) => g.id !== group.id);
    const tips = () => [false, true].map((ambush) => policeTip(ctx.world, ctx.data, group, ambush));
    expect(leakOf(ctx.world, group)).toBe(1);
    expect(leakFactor(cfg.searchFactor, 1)).toBe(cfg.searchFactor);
    expect(tips()).toEqual([cfg.police, cfg.police + cfg.ambush]);
    ctx.world.law.security.fed = { memberId: spy.id, name: 'x', until: '2099-01-01' };
    expect(leakOf(ctx.world, group)).toBe(-1);
    expect(leakFactor(cfg.searchFactor, -1)).toBe(1 / cfg.searchFactor);
    expect(tips()).toEqual([-cfg.police, -cfg.police - cfg.ambush]);
    if (other) expect(leakOf(ctx.world, other)).toBe(0);
  });

  it('the hint of a choice in a clash does not give him away', () => {
    const { ctx, group } = scene(justiceData());
    const context = { groupId: group.id, place: 'station', escort: false, opponentClubId: 'romula' } as never;
    const withHim = policeChance(ctx.world, ctx.data, context, 'fight' as never);
    ctx.world.law.security.informer = null;
    expect(policeChance(ctx.world, ctx.data, context, 'fight' as never)).toBe(withHim);
  });
});

describe('suspicion', () => {
  it('grows on bad signs, less by coincidence, fades with the months and warns who judges once', () => {
    const { ctx, group } = scene(justiceData());
    const { security } = ctx.world.law;
    noteLeak(ctx, group, 'bySearch');
    expect(security.suspicion).toBe(suspicion.bySearch);
    noteLeak(ctx, group, 'byPolice');
    expect(security.suspicion).toBe(suspicion.bySearch + suspicion.byPolice);
    expect(told(ctx)).toEqual(['hint']);
    informerMonth(ctx);
    expect(security.suspicion).toBe(suspicion.bySearch + suspicion.byPolice - suspicion.decay);
    Object.assign(security, { informer: null, suspicion: 0 });
    noteLeak(ctx, group, 'byPolice');
    expect(security.suspicion).toBeCloseTo(suspicion.byPolice * suspicion.coincidence);
  });

  it('police in a fight of ours counts, through the bus', () => {
    const { ctx, group } = scene(justiceData());
    ctx.world.clashes.history.push({ id: 'c1', date: ctx.world.date, context: { groupId: group.id }, resolution: 'police' } as never);
    ctx.bus.emit('clash:resolved', { clashId: 'c1', resolution: 'police' } as never);
    expect(ctx.world.law.security.suspicion).toBe(suspicion.byPolice);
  });

  it('only who judges sees it, and no view says who or whether', () => {
    const { ctx, spy } = scene(justiceData());
    const seen = () => getJusticeView(ctx.world, ctx.data).security;
    expect(seen()).toMatchObject({ suspicion: 'none', check: null, fed: null, blockKey: null });
    ctx.world.law.security.suspicion = suspicion.levels.some;
    expect(seen()?.suspicion).toBe('some');
    ctx.world.law.security.suspicion = suspicion.levels.strong;
    expect(seen()?.suspicion).toBe('strong');
    expect(JSON.stringify(seen())).not.toContain(spy.id);
    const member = scene(justiceData(), 'card-holder');
    expect(getJusticeView(member.ctx.world, member.ctx.data).security).toBeNull();
  });
});

describe('the check', () => {
  it('costs cohesion and morale, takes days, and one at a time', () => {
    const s = scene(checkData('nothing'));
    const { ctx, group, spy } = s;
    const [cohesion, morale] = [group.stats.cohesion, spy.status.morale];
    expect(send(ctx, 'startInnerCheck')).toEqual(OK);
    expect(group.stats.cohesion).toBeCloseTo(cohesion + check.cohesion);
    expect(spy.status.morale).toBeCloseTo(morale + check.morale);
    expect(send(ctx, 'startInnerCheck')).toEqual(error('checkOpen'));
    later(ctx, check.days);
    lawSystem.onDayStart!(ctx);
    expect(told(ctx)).toEqual(['checkNothing']);
    expect(send(ctx, 'startInnerCheck')).toEqual(error('checkPause'));
    later(ctx, check.pauseDays);
    expect(send(ctx, 'startInnerCheck')).toEqual(OK);
  });

  it('works better with more suspicion and a better man, never when nobody talks', () => {
    const { ctx, p, group } = scene(real);
    const { security } = ctx.world.law;
    const chance = () => checkChance(ctx.world, ctx.data, group, p);
    const low = chance();
    security.suspicion = 60;
    const mid = chance();
    Object.assign(p.attributes, { leadership: 20, composure: 20 });
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(chance());
    security.informer = null;
    expect(chance()).toBe(0);
  });

  it('gives the right name, or an innocent who is never the leader, the protagonist or the informer', () => {
    const right = scene(checkData('right'));
    expect(runCheck(right)).toBe(right.spy.id);
    expect(pendingSuspect(right.ctx)?.eventId).toBe('law-suspect-strong');
    expect(send(right.ctx, 'startInnerCheck')).toEqual(error('suspectOpen'));
    const wrong = scene(checkData('wrong', 'weak'));
    const name = runCheck(wrong)!;
    expect([wrong.spy.id, wrong.p.id]).not.toContain(name);
    expect(wrong.group.memberIds).toContain(name);
    expect(pendingSuspect(wrong.ctx)?.eventId).toBe('law-suspect-weak');
    const decision = getDecision(wrong.ctx.world, wrong.ctx.data, pendingSuspect(wrong.ctx)!.messageId)!;
    expect(decision.choices.map((c) => c.id)).toEqual(['expel', 'confront', 'feed', 'drop']);
  });

  it('only who judges can start it', () => {
    expect(send(setup(justiceData()), 'startInnerCheck')).toEqual(error('notMember'));
    expect(send(scene(justiceData(), 'card-holder').ctx, 'startInnerCheck')).toEqual(error('role'));
    expect(send(scene(justiceData(), ROLE.legalHead).ctx, 'startInnerCheck')).toEqual(OK);
  });

  it('a name whose member has left is dropped, with its decision', () => {
    const s = scene(checkData('right'));
    runCheck(s);
    s.group.memberIds = s.group.memberIds.filter((id) => id !== s.spy.id);
    later(s.ctx, 1);
    lawSystem.onDayStart!(s.ctx);
    expect(s.ctx.world.law.security).toMatchObject({ suspect: null, informer: null });
    expect(pendingSuspect(s.ctx)).toBeUndefined();
  });
});

describe('what is done with the name', () => {
  it('expel: the same message and the same price right or wrong, until the truth comes out', () => {
    const outcome = (how: 'right' | 'wrong') => {
      const s = scene(checkData(how));
      const { ctx, group } = s;
      const id = runCheck(s)!;
      const { cohesion } = group.stats;
      decide(s, 'expel');
      expect(ctx.world.members[id]!.groupId).toBeNull();
      const price = group.stats.cohesion - cohesion;
      const at = told(ctx);
      expect(ctx.world.law.security.expelled).toMatchObject([{ memberId: id, guilty: how === 'right' }]);
      later(ctx, check.truthDays.max);
      const { respect } = group.stats;
      lawSystem.onDayStart!(ctx);
      expect(ctx.world.law.security.expelled).toEqual([]);
      return { at, price, news: printed(ctx), last: told(ctx).at(-1), respect: group.stats.respect - respect, left: ctx.world.law.security.suspicion };
    };
    const [right, wrong] = [outcome('right'), outcome('wrong')];
    expect(right.at).toEqual(['suspectExpelled']);
    expect(wrong.at).toEqual(right.at);
    expect(right.news).toEqual(['informer']);
    expect(wrong.news).toEqual(right.news);
    expect([right.last, wrong.last]).toEqual(['proved', 'truth']);
    expect(right.respect).toBeCloseTo(check.gain.respect);
    expect(wrong.respect).toBeCloseTo(check.truth.respect);
    expect(right.left).toBe(0);
  });

  it('the legal head needs the board, which weighs the clues', () => {
    const kept = scene(checkData('right', 'weak', (d) => void (d.balance.career.discipline.expulsion.bar = 100)), ROLE.legalHead);
    const id = runCheck(kept)!;
    decide(kept, 'expel');
    expect(kept.ctx.world.members[id]!.groupId).toBe(kept.group.id);
    expect(told(kept.ctx).at(-1)).toBe('suspectKept');
    const out = scene(checkData('right', 'weak', (d) => void (d.balance.career.discipline.expulsion.bar = -100)), ROLE.legalHead);
    const other = runCheck(out)!;
    decide(out, 'expel');
    expect(out.ctx.world.members[other]!.groupId).toBeNull();
  });

  it('confront: he may admit it; denying says nothing and spoils the relation', () => {
    const confession = (base: number) => (d: GameData) => void (d.balance.justice.check.confront = { ...check.confront, base });
    const admits = scene(checkData('right', 'strong', confession(5)));
    const id = runCheck(admits)!;
    decide(admits, 'confront');
    expect(told(admits.ctx).at(-1)).toBe('confessed');
    expect(admits.ctx.world.members[id]!.groupId).toBeNull();
    expect(admits.ctx.world.law.security).toMatchObject({ informer: null, suspicion: 0 });
    for (const how of ['right', 'wrong'] as const) {
      const s = scene(checkData(how, 'strong', confession(-5)));
      const name = runCheck(s)!;
      const before = getRelation(s.ctx.world, s.p.id, name);
      decide(s, 'confront');
      expect(told(s.ctx)).toEqual(['denied']);
      expect(getRelation(s.ctx.world, s.p.id, name)).toBe(Math.max(-100, before - check.confront.wrong));
      expect(s.ctx.world.law.security.informer?.memberId).toBe(s.spy.id);
    }
  });

  it('feed: used for some months, then it is clear whether it was him', () => {
    for (const how of ['right', 'wrong'] as const) {
      const s = scene(checkData(how));
      const name = runCheck(s)!;
      decide(s, 'feed');
      const until = addDays(s.ctx.world.date, cfg.feedDays);
      expect(getJusticeView(s.ctx.world, s.ctx.data).security?.fed).toMatchObject({ until });
      expect(send(s.ctx, 'startInnerCheck')).toEqual(error('feeding'));
      expect(leakOf(s.ctx.world, s.group)).toBe(how === 'right' ? -1 : 1);
      s.ctx.setDate(until);
      lawSystem.onDayStart!(s.ctx);
      expect(told(s.ctx)).toEqual(['fedStarted', how === 'right' ? 'fedRight' : 'fedWrong']);
      expect(s.ctx.world.members[name]!.groupId).toBe(s.group.id);
      expect(s.ctx.world.law.security.informer === null).toBe(how === 'right');
    }
  });

  it('feed: if he leaves before the end somebody says so, with the same words right or wrong', () => {
    const last = (['right', 'wrong'] as const).map((how) => {
      const s = scene(checkData(how));
      const name = runCheck(s)!;
      decide(s, 'feed');
      s.group.memberIds = s.group.memberIds.filter((id) => id !== name);
      later(s.ctx, 1);
      lawSystem.onDayStart!(s.ctx);
      expect(s.ctx.world.law.security.fed).toBeNull();
      expect(told(s.ctx)).toEqual(['fedStarted', 'fedGone']);
      later(s.ctx, 1);
      lawSystem.onDayStart!(s.ctx);
      return told(s.ctx).length;
    });
    expect(last).toEqual([2, 2]);
  });

  it('feed: expelled in the meantime, the truth comes from there only', () => {
    const s = scene(checkData('right'));
    const name = runCheck(s)!;
    decide(s, 'feed');
    s.ctx.world.law.security.suspect = { memberId: name, clues: 'strong' };
    answerSuspect(s.ctx, 'expel', name);
    later(s.ctx, 1);
    lawSystem.onDayStart!(s.ctx);
    expect(told(s.ctx)).toEqual(['fedStarted', 'suspectExpelled']);
  });

  it('drop: less suspicion, he stays', () => {
    const s = scene(checkData('right'));
    s.ctx.world.law.security.suspicion = 60;
    runCheck(s);
    decide(s, 'drop');
    expect(s.ctx.world.law.security).toMatchObject({ suspicion: 60 - check.dropped, suspect: null });
    expect(s.spy.groupId).toBe(s.group.id);
  });
});

describe('without the protagonist', () => {
  it('who judges checks by himself from strong suspicion, and expels the right one', () => {
    const { ctx, group, spy } = scene(checkData('right'), 'card-holder');
    staff(ctx, group, ROLE.legalHead);
    spy.roles = ['card-holder'];
    ctx.world.law.security.suspicion = check.npcAt - 1 - suspicion.weekly;
    lawSystem.onWeekEnd!(ctx);
    expect(ctx.world.law.security.check).toBeNull();
    ctx.world.law.security.suspicion = check.npcAt;
    lawSystem.onWeekEnd!(ctx);
    const byId = ctx.world.law.security.check?.byId;
    expect(byId).toBeTruthy();
    if (ctx.world.law.security.informer!.memberId === byId) throw new Error('the informer checks himself');
    later(ctx, check.days);
    lawSystem.onDayStart!(ctx);
    expect(spy.groupId).toBeNull();
    expect(told(ctx)).toEqual(['checkStarted', 'informerFound']);
    expect(ctx.world.law.security).toMatchObject({ informer: null, suspicion: 0 });
  });

  it('a wrong name is let go', () => {
    const { ctx, group } = scene(checkData('wrong'), 'card-holder');
    const size = group.memberIds.length;
    ctx.world.law.security.suspicion = 80;
    lawSystem.onWeekEnd!(ctx);
    later(ctx, check.days);
    lawSystem.onDayStart!(ctx);
    expect(told(ctx)).toEqual(['checkStarted', 'checkNothing']);
    expect(group.memberIds).toHaveLength(size);
  });

  it('another group: everything starts again', () => {
    const { ctx, group, spy } = scene(justiceData(), 'card-holder');
    accuse(ctx, spy);
    ctx.world.law.security.suspicion = 70;
    const next = ctx.world.fanbases[group.clubId]!.groupIds.find((id) => id !== group.id)!;
    ctx.world.members[ctx.world.protagonistId]!.groupId = next;
    lawSystem.onDayStart!(ctx);
    expect(ctx.world.law.security).toMatchObject({ groupId: next, informer: null, suspicion: 0 });
    expect(ctx.world.law.trials).toEqual([]);
  });
});

describe('searches', () => {
  const scope = { actors: {}, params: {} };
  const homeEvent = ({ world }: TestContext) => world.events.pending.find((d) => d.eventId === 'lw-home-search');
  const stock = (ctx: TestContext, group: Group, storage: 'home' | 'hq') => {
    for (const i of group.inventory) if (i.illegal) i.quantity = 0;
    group.inventory = group.inventory.filter((i) => i.quantity > 0);
    addItems(ctx.data, group, 'flare', 4, storage);
  };

  it('what is found at home is on its keeper, with a trial, suspicion and news', () => {
    const { ctx, group } = scene(justiceData(), 'card-holder');
    stock(ctx, group, 'home');
    const keeper = staff(ctx, group, ROLE.materialsKeeper);
    for (const id of [...group.roles[ROLE.materialsKeeper]!]) if (id !== keeper) group.roles[ROLE.materialsKeeper] = [keeper];
    expect(searchStorage(ctx, group, 'home', found)).toHaveLength(1);
    expect(ctx.world.law.trials).toMatchObject([{ memberId: keeper, charge: 'search' }]);
    expect(ctx.world.law.security.suspicion).toBe(suspicion.bySearch);
    expect(printed(ctx)).toEqual(['home-searches']);
  });

  it('at the hub it is on who runs it, not always', () => {
    for (const hqCharge of [0, 1]) {
      const { ctx, group } = scene(justiceData({}, (d) => void (d.balance.justice.homeSearch.hqCharge = hqCharge)), 'card-holder');
      stock(ctx, group, 'hq');
      searchStorage(ctx, group, 'hq', found);
      expect(ctx.world.law.trials).toHaveLength(hqCharge);
    }
  });

  it('at the home of the protagonist: the real stacks when he keeps them, by the choice he makes', () => {
    const { ctx, p, group } = scene(justiceData(), ROLE.materialsKeeper);
    stock(ctx, group, 'home');
    expect(getJusticeView(ctx.world, ctx.data).home).toMatchObject({ units: 4, keeper: { own: true }, lastOwnSearch: null });
    knockAtHome(ctx);
    expect(homeEvent(ctx)).toBeTruthy();
    expect(stockOf(group, 'flare')).toBe(4);
    applyEffect(ctx, { type: 'homeSearch', factor: 100, found: [{ type: 'stat', key: 'morale', delta: -1 }], clean: [] }, scope);
    expect(stockOf(group, 'flare')).toBe(0);
    expect(ctx.world.law.trials).toMatchObject([{ memberId: p.id, charge: 'search', stage: 'investigation' }]);
    expect(p.legalRecord.at(-1)).toMatchObject({ kind: 'search', status: 'open' });
    expect(getJusticeView(ctx.world, ctx.data).home?.lastOwnSearch).toBe(ctx.world.date);
  });

  it('nothing leaves his home while they are at the door', () => {
    const { ctx, group } = scene(justiceData(), ROLE.groupLeader);
    group.hq ??= { level: 'garage' } as never;
    stock(ctx, group, 'home');
    addItems(ctx.data, group, 'flare', 3, 'hq');
    const [home, hq] = (['home', 'hq'] as const).map((storage) => group.inventory.find((i) => i.type === 'flare' && i.storage === storage)!);
    knockAtHome(ctx);
    const locked = { ok: false, errorKey: 'error.inventory.searchAtTheDoor' };
    expect(send(ctx, 'moveItems', { itemId: home!.id, storage: 'hq', quantity: 4 })).toEqual(locked);
    expect(send(ctx, 'discardItems', { itemId: home!.id, quantity: 4 })).toEqual(locked);
    expect(send(ctx, 'discardItems', { itemId: hq!.id, quantity: 1 })).toEqual(OK);
    send(ctx, 'resolveDecision', { messageId: homeEvent(ctx)!.messageId, choiceId: 'cooperate' });
    expect(homeEvent(ctx)).toBeUndefined();
    const left = group.inventory.find((i) => i.type === 'flare' && i.storage === 'home');
    if (left) expect(send(ctx, 'discardItems', { itemId: left.id, quantity: 1 })).toEqual(OK);
  });

  it('who does not keep the material has nothing to find', () => {
    const { ctx, group } = scene(justiceData(), 'card-holder');
    stock(ctx, group, 'home');
    const heat = group.stats.heat;
    applyEffect(ctx, { type: 'homeSearch', factor: 100, found: [{ type: 'groupImage', delta: -50 }], clean: [] }, scope);
    expect(stockOf(group, 'flare')).toBe(4);
    expect(ctx.world.law.trials).toEqual([]);
    expect(group.stats.heat).toBe(heat);
  });

  it('every choice of the event resolves, found or not', () => {
    for (const choiceId of ['cooperate', 'lawyer', 'refuse']) {
      const { ctx, p, group } = scene(justiceData(), ROLE.materialsKeeper);
      p.personalMoney = 500;
      stock(ctx, group, 'home');
      knockAtHome(ctx);
      expect(send(ctx, 'resolveDecision', { messageId: homeEvent(ctx)!.messageId, choiceId }), choiceId).toEqual(OK);
      expect(ctx.world.law.trials.length === 1).toBe(stockOf(group, 'flare') === 0);
    }
  });

  it('weekly chance: heat, an open investigation, what he keeps; then a pause', () => {
    const { ctx, p, group } = scene(real, 'card-holder', false);
    p.status.heat = 0;
    group.stats.heat = 0;
    expect(homeSearchChance(ctx.world, real)).toBe(0);
    group.stats.heat = 80;
    const bystander = homeSearchChance(ctx.world, real);
    as(ctx, ROLE.materialsKeeper);
    expect(homeSearchChance(ctx.world, real)).toBeCloseTo(bystander / homeSearch.bystander);
    p.status.heat = 90;
    const hot = homeSearchChance(ctx.world, real);
    accuse(ctx, p);
    expect(homeSearchChance(ctx.world, real)).toBeGreaterThan(hot);

    const sure = scene(justiceData({}, (d) => void (d.balance.justice.homeSearch.weekly = 100)), ROLE.groupLeader);
    sure.p.status.heat = 100;
    weeklyHomeSearch(sure.ctx);
    expect(sure.ctx.world.events.pending.filter((d) => d.eventId === 'lw-home-search')).toHaveLength(1);
    sure.ctx.world.events.pending = [];
    later(sure.ctx, homeSearch.minDaysBetween - 1);
    weeklyHomeSearch(sure.ctx);
    expect(sure.ctx.world.events.pending).toEqual([]);
    later(sure.ctx, 1);
    weeklyHomeSearch(sure.ctx);
    expect(sure.ctx.world.events.pending).toHaveLength(1);
  });
});
