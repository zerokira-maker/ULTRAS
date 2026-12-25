/** Trials and lawyers (M7, block 7): opening, dates, verdicts and their price, who pays and who decides. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '@/core/date';
import { LAWYERS, TRIAL_CHARGES } from '@/data/schemas/justiceBalance';
import { ROLE } from '@/data/schemas/content';
import { applyEffect } from '@/sim/events/effects';
import { accusedAmong, lawCondition } from '@/sim/law/eventEffects';
import { addMonths, arrestMember, stopMember } from '@/sim/law/justice';
import { npcLawyers } from '@/sim/law/lawyers';
import { dismissalChance, guiltyChance, priorsOf } from '@/sim/law/odds';
import { lawSystem } from '@/sim/law/system';
import { openTrials } from '@/sim/law/trials';
import { getJusticeView } from '@/sim/law/views';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { as, send } from './mediaHelpers';
import { realData, type TestContext } from './helpers';
import { accuse, isWorkingDay, justiceData, later, onItsDay, plainMembers, printed, setup, told } from './justiceHelpers';

const real = realData();
const cfg = real.balance.justice.trials;
const { lawyers } = real.balance.justice;
const plain = justiceData();
const OK = { ok: true };
const never = () => 0.999;
const error = (key: string) => ({ ok: false, errorKey: `error.law.${key}` });
const hire = (ctx: TestContext, trialId: string, lawyer: string) => send(ctx, 'chooseLawyer', { trialId, lawyer });

describe('how a trial starts', () => {
  it('every arrest opens one, a stop only when it is charged, both on a working day in the span', () => {
    const always = setup(justiceData({}, (d) => void (d.balance.justice.trials.chargedStop = 1)));
    const lucky = setup(justiceData({}, (d) => void (d.balance.justice.trials.chargedStop = 0)));
    for (const [ctx, opened] of [[always, true], [lucky, false]] as const) {
      const { group } = as(ctx, 'card-holder');
      const [a, b] = plainMembers(ctx, group);
      stopMember(ctx, a!.id, never);
      expect(openTrials(ctx.world)).toHaveLength(opened ? 1 : 0);
      arrestMember(ctx, b!.id, never);
      const trial = openTrials(ctx.world).find((t) => t.memberId === b!.id)!;
      expect(trial).toMatchObject({ charge: 'arrest', stage: 'investigation', lawyer: 'appointed', outcome: null });
      expect(isWorkingDay(trial.nextOn)).toBe(true);
      const wait = diffDays(ctx.world.date, trial.nextOn);
      expect(wait).toBeGreaterThanOrEqual(cfg.investigationDays.min);
      expect(wait).toBeLessThanOrEqual(cfg.investigationDays.max + 2);
    }
  });

  it('only for the protagonist and the members of our group', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'card-holder');
    const other = Object.values(ctx.world.members).find((m) => m.groupId && m.groupId !== group.id)!;
    arrestMember(ctx, other.id, never);
    expect(ctx.world.law.trials).toEqual([]);
    arrestMember(ctx, ctx.world.protagonistId, never);
    expect(ctx.world.law.trials).toHaveLength(1);
  });

  it('a new charge makes the open one heavier, never lighter', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'card-holder');
    const m = plainMembers(ctx, group)[0]!;
    const trial = accuse(ctx, m, 'stop');
    arrestMember(ctx, m.id, never);
    expect(ctx.world.law.trials).toEqual([trial]);
    expect(trial.charge).toBe('arrest');
    stopMember(ctx, m.id, never);
    expect(trial.charge).toBe('arrest');
  });

  it('the record of the protagonist stays open until the verdict', () => {
    const ctx = setup(justiceData({ dismissed: false, guilty: true, convicted: false }));
    const p = getProtagonist(ctx.world);
    arrestMember(ctx, p.id, never);
    expect(p.legalRecord).toMatchObject([{ kind: 'arrest', status: 'open' }]);
    const trial = ctx.world.law.trials[0]!;
    onItsDay(ctx, trial);
    expect(trial.stage).toBe('hearing');
    expect(p.legalRecord[0]!.status).toBe('open');
    onItsDay(ctx, trial);
    expect(p.legalRecord[0]).toMatchObject({ status: 'closed', outcome: 'fined', fine: trial.fine });
    expect(told(ctx)).toEqual(['ownOpened', 'ownHearing', 'ownFined']);
  });

  it('a member who leaves takes his trial with him; the closed ones stay', () => {
    const ctx = setup(justiceData({ dismissed: true }));
    const { group } = as(ctx, 'card-holder');
    const [a, b] = plainMembers(ctx, group);
    onItsDay(ctx, accuse(ctx, a!));
    accuse(ctx, b!);
    for (const m of [a!, b!]) {
      group.memberIds = group.memberIds.filter((id) => id !== m.id);
      m.groupId = null;
    }
    lawSystem.onDayStart!(ctx);
    expect(ctx.world.law.trials).toMatchObject([{ memberId: a!.id, stage: 'closed', outcome: 'dismissed' }]);
  });
});

describe('chances', () => {
  it('better lawyers, a clean past and lighter charges help', () => {
    const ctx = setup(real);
    const { group } = as(ctx, 'card-holder');
    const m = plainMembers(ctx, group)[0]!;
    const trial = accuse(ctx, m);
    const guilty = LAWYERS.map((l) => guiltyChance(ctx.world, real, trial, l));
    expect(guilty[0]! - guilty[1]!).toBeCloseTo(lawyers.trusted.skill);
    expect(guilty[1]! - guilty[2]!).toBeCloseTo(lawyers.renowned.skill - lawyers.trusted.skill);
    const before = guiltyChance(ctx.world, real, trial);
    ctx.world.law.trials.push({ ...trial, id: 'old', stage: 'closed', outcome: 'fined' });
    expect(priorsOf(ctx.world, m.id)).toBe(1);
    expect(guiltyChance(ctx.world, real, trial)).toBeCloseTo(before + cfg.prior);
    for (const charge of TRIAL_CHARGES) {
      const t = { ...trial, charge };
      expect(dismissalChance(ctx.world, real, t)).toBeGreaterThan(0);
      if (charge !== 'arrest') expect(guiltyChance(ctx.world, real, t)).toBeLessThan(guiltyChance(ctx.world, real, trial));
    }
  });

  it('a harsher questore and a bad public image weigh', () => {
    const ctx = setup(real);
    const { group } = as(ctx, 'card-holder');
    const trial = accuse(ctx, plainMembers(ctx, group)[0]!);
    ctx.world.law.questore.severity = 50;
    group.stats.publicImage = real.balance.media.neutralImage;
    const neutral = guiltyChance(ctx.world, real, trial);
    ctx.world.law.questore.severity = 80;
    const harsh = guiltyChance(ctx.world, real, trial);
    group.stats.publicImage = 0;
    expect(harsh).toBeGreaterThan(neutral);
    expect(guiltyChance(ctx.world, real, trial)).toBeGreaterThan(harsh);
  });

  it('events move the odds within the cap, and nothing once it is closed', () => {
    const ctx = setup(justiceData({ dismissed: true }));
    const trial = accuse(ctx, getProtagonist(ctx.world));
    const scope = { actors: {}, params: {} };
    applyEffect(ctx, { type: 'trialOdds', delta: 0.25 }, scope);
    applyEffect(ctx, { type: 'trialOdds', delta: 0.25 }, scope);
    expect(trial.odds).toBe(cfg.oddsCap);
    onItsDay(ctx, trial);
    applyEffect(ctx, { type: 'trialOdds', delta: -0.2 }, scope);
    expect(trial.odds).toBe(cfg.oddsCap);
  });
});

describe('verdicts', () => {
  it('fine: from the legal fund, then his own money, and a debt never blocks him', () => {
    const ctx = setup(justiceData({ dismissed: false, guilty: true, convicted: false }));
    const { p, group } = as(ctx, 'card-holder');
    group.legalFund = 100;
    p.personalMoney = 50;
    const trial = accuse(ctx, p);
    onItsDay(ctx, trial);
    onItsDay(ctx, trial);
    expect(trial.outcome).toBe('fined');
    expect(trial.fine).toBe(Math.round(cfg.fine.min + (cfg.fine.max - cfg.fine.min) * cfg.gravity.arrest));
    expect([group.legalFund, p.personalMoney]).toEqual([0, 0]);
    expect(p.status.daspo).toBeNull();
    expect(printed(ctx)).toContain('sentence');
  });

  it('conviction: DASPO with obbligo di firma after the one he has, never beyond the cap', () => {
    const ctx = setup(justiceData({ dismissed: false, guilty: true, convicted: true }));
    const { p, group } = as(ctx, 'card-holder');
    const before = { standing: p.job.standing, pressure: p.personalLife.familyPressure };
    const trial = accuse(ctx, p);
    onItsDay(ctx, trial);
    const until = addDays(trial.nextOn, 100);
    p.status.daspo = { from: ctx.world.date, until, reporting: false };
    const heat = p.status.heat;
    const { cohesion } = group.stats;
    onItsDay(ctx, trial);
    const { min, max } = cfg.convictionDaspo;
    const months = Math.round(min + (max - min) * cfg.gravity.arrest);
    expect(trial.months).toBe(months);
    expect(p.status.daspo).toMatchObject({ until: addDays(addMonths(addDays(until, 1), months), -1), reporting: true });
    expect(p.status.heat).toBe(Math.min(100, heat + cfg.effects.convicted.heat));
    expect(p.job.standing).toBe(before.standing + cfg.effects.convicted.job);
    expect(p.personalLife.familyPressure).toBe(before.pressure + cfg.effects.convicted.family);
    expect(p.legalRecord.at(-1)).toMatchObject({ status: 'closed', outcome: 'convicted', months, reporting: true });
    expect(group.stats.cohesion).toBe(cohesion + cfg.effects.convicted.cohesion);

    // Again and again: the end never goes beyond the cap from today.
    for (let i = 0; i < 12; i++) {
      const next = accuse(ctx, p);
      onItsDay(ctx, next);
      onItsDay(ctx, next);
      const cap = addDays(addMonths(ctx.world.date, real.balance.law.daspo.capMonths), -1);
      expect(p.status.daspo!.until <= cap).toBe(true);
    }
    expect(told(ctx).filter((x) => x === 'ownConvicted')).toHaveLength(13);
  });

  it('dismissed and acquitted leave no prior and cool him down', () => {
    for (const [fate, outcome, message] of [
      [{ dismissed: true }, 'dismissed', 'memberDismissed'],
      [{ dismissed: false, guilty: false }, 'acquitted', 'memberAcquitted'],
    ] as const) {
      const ctx = setup(justiceData(fate));
      const { group } = as(ctx, 'card-holder');
      const m = plainMembers(ctx, group)[0]!;
      const trial = accuse(ctx, m);
      m.status.heat = 60;
      onItsDay(ctx, trial);
      if (outcome === 'acquitted') onItsDay(ctx, trial);
      expect(trial.outcome).toBe(outcome);
      expect(priorsOf(ctx.world, m.id)).toBe(0);
      expect(m.status.heat).toBe(60 + cfg.effects[outcome].heat);
      expect(m.status.daspo).toBeNull();
      expect(told(ctx).at(-1)).toBe(message);
      expect(printed(ctx)).toContain('cleared');
    }
  });

  it('a protagonist outside the groups goes through it alone', () => {
    const ctx = setup(justiceData({ dismissed: false, guilty: true, convicted: true }));
    const p = getProtagonist(ctx.world);
    p.personalMoney = 0;
    p.career.affiliatedGroupId = null;
    const trial = accuse(ctx, p);
    expect(getJusticeView(ctx.world, ctx.data).trials).toMatchObject([{ own: true, decides: true }]);
    onItsDay(ctx, trial);
    onItsDay(ctx, trial);
    expect(trial.outcome).toBe('convicted');
  });

  it('closed trials are kept up to a number, oldest dropped', () => {
    const ctx = setup(justiceData({ dismissed: true }, (d) => void (d.balance.justice.trials.kept = 3)));
    const { group } = as(ctx, 'card-holder');
    const ids = plainMembers(ctx, group)
      .slice(0, 5)
      .map((m) => {
        const t = accuse(ctx, m);
        onItsDay(ctx, t);
        return t.id;
      });
    expect(ctx.world.law.trials.map((t) => t.id)).toEqual(ids.slice(2));
  });
});

describe('lawyers', () => {
  it('own trial: the legal fund up to its cap, then his pocket; later only the difference', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, 'card-holder');
    group.legalFund = 5000;
    p.personalMoney = 2000;
    const trial = accuse(ctx, p);
    expect(hire(ctx, trial.id, 'trusted')).toEqual(OK);
    expect(group.legalFund).toBe(5000 - Math.min(lawyers.ownFundCap, lawyers.trusted.cost));
    expect(p.personalMoney).toBe(2000 - Math.max(0, lawyers.trusted.cost - lawyers.ownFundCap));
    expect(hire(ctx, trial.id, 'renowned')).toEqual(OK);
    expect(trial).toMatchObject({ lawyer: 'renowned', paid: lawyers.renowned.cost, paidByFund: lawyers.ownFundCap });
    expect(group.legalFund).toBe(5000 - lawyers.ownFundCap);
    expect(p.personalMoney).toBe(2000 - (lawyers.renowned.cost - lawyers.ownFundCap));
  });

  it('trial of a member: legal fund, then the treasury up to its share', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, ROLE.legalHead);
    const m = plainMembers(ctx, group)[0]!;
    const trial = accuse(ctx, m);
    expect(told(ctx)).toEqual(['memberOpened']);
    group.legalFund = 300;
    group.treasury = (lawyers.trusted.cost - 300) / real.balance.law.maxTreasuryShare - 10;
    expect(hire(ctx, trial.id, 'trusted')).toEqual(error('noMoney'));
    expect(group.legalFund).toBe(300);
    group.treasury = 10_000;
    const relation = getRelation(ctx.world, p.id, m.id);
    const money = p.personalMoney;
    expect(hire(ctx, trial.id, 'renowned')).toEqual(OK);
    expect(group.legalFund).toBe(0);
    expect(group.treasury).toBe(10_000 - (lawyers.renowned.cost - 300));
    expect(p.personalMoney).toBe(money);
    expect(getRelation(ctx.world, p.id, m.id)).toBe(relation + lawyers.care.renowned);
  });

  it('says why he cannot be hired', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'card-holder');
    const m = plainMembers(ctx, group)[0]!;
    const trial = accuse(ctx, m);
    expect(hire(ctx, 'nope', 'trusted')).toEqual(error('noTrial'));
    expect(hire(ctx, trial.id, 'trusted')).toEqual(error('role'));
    as(ctx, ROLE.viceLeader);
    group.legalFund = 5000;
    expect(hire(ctx, trial.id, 'appointed')).toEqual(error('notWorse'));
    expect(hire(ctx, trial.id, 'renowned')).toEqual(OK);
    expect(hire(ctx, trial.id, 'trusted')).toEqual(error('notWorse'));
    const late = accuse(ctx, plainMembers(ctx, group).find((x) => x.id !== m.id)!);
    ctx.setDate(addDays(late.nextOn, 1 - lawyers.prepareDays));
    expect(hire(ctx, late.id, 'trusted')).toEqual(error('tooLate'));
    const { trials } = getJusticeView(ctx.world, ctx.data);
    expect(trials.find((t) => t.id === late.id)!.options.map((o) => o.blockKey)).toEqual(
      ['notWorse', 'tooLate', 'tooLate'].map((k) => `error.law.${k}`),
    );
  });

  it('left with the appointed one although the group could pay: he remembers it', () => {
    const run = (fund: number) => {
      const ctx = setup(justiceData({ dismissed: false, guilty: false }));
      const { p, group } = as(ctx, ROLE.legalHead);
      Object.assign(group, { legalFund: fund, treasury: 0 });
      const m = plainMembers(ctx, group)[0]!;
      const trial = accuse(ctx, m);
      onItsDay(ctx, trial);
      const [relation, attachment] = [getRelation(ctx.world, p.id, m.id), m.status.attachment];
      Object.assign(group, { legalFund: fund, treasury: 0 });
      onItsDay(ctx, trial);
      return { trial, relation: getRelation(ctx.world, p.id, m.id) - relation, attachment: m.status.attachment - attachment };
    };
    const { relation, attachment } = lawyers.care.neglected;
    expect(run(5000)).toMatchObject({ trial: { neglected: true }, relation, attachment });
    expect(run(0)).toMatchObject({ trial: { neglected: false }, relation: 0, attachment: 0 });
  });

  it('without the protagonist the group hires by itself after some days, as far as it can pay', () => {
    for (const [charge, fund, lawyer] of [
      ['arrest', 5000, 'renowned'],
      ['stop', 5000, 'trusted'],
      ['arrest', 600, 'trusted'],
      ['arrest', 0, 'appointed'],
    ] as const) {
      const ctx = setup(plain);
      const { group } = as(ctx, 'card-holder');
      Object.assign(group, { legalFund: fund, treasury: 0 });
      const trial = accuse(ctx, plainMembers(ctx, group)[0]!, charge);
      npcLawyers(ctx);
      expect(trial.lawyer).toBe('appointed');
      later(ctx, lawyers.npc.days);
      npcLawyers(ctx);
      expect(trial.lawyer, `${charge} ${fund}`).toBe(lawyer);
      expect(told(ctx)).toEqual(lawyer === 'appointed' ? [] : ['lawyerPaid']);
    }
  });

  it('nobody hires for the protagonist, nor for the members when it is up to him', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, ROLE.groupLeader);
    group.legalFund = 9000;
    const trials = [accuse(ctx, p), accuse(ctx, plainMembers(ctx, group)[0]!)];
    later(ctx, lawyers.npc.days);
    npcLawyers(ctx);
    expect(trials.map((t) => t.lawyer)).toEqual(['appointed', 'appointed']);
  });
});

describe('legal fund', () => {
  it('who judges and the treasurer move the steps from the treasury', () => {
    const [step] = real.balance.justice.fundSteps as [number];
    for (const role of [ROLE.legalHead, ROLE.viceLeader, ROLE.groupLeader, ROLE.treasurer]) {
      const ctx = setup(plain);
      const { group } = as(ctx, role);
      Object.assign(group, { legalFund: 10, treasury: step });
      expect(send(ctx, 'moveToLegalFund', { amount: step }), role).toEqual(OK);
      expect([group.legalFund, group.treasury]).toEqual([10 + step, 0]);
      expect(send(ctx, 'moveToLegalFund', { amount: step })).toEqual(error('noMoney'));
      expect(send(ctx, 'moveToLegalFund', { amount: step + 1 }).ok).toBe(false);
      const view = getJusticeView(ctx.world, ctx.data);
      expect(view.fund?.[0]).toEqual({ amount: step, blockKey: 'error.law.noMoney' });
      expect(view.security === null).toBe(role === ROLE.treasurer);
    }
    const ctx = setup(plain);
    expect(send(ctx, 'moveToLegalFund', { amount: step })).toEqual(error('notMember'));
    as(ctx, 'card-holder');
    expect(send(ctx, 'moveToLegalFund', { amount: step })).toEqual(error('role'));
    expect(getJusticeView(ctx.world, ctx.data).fund).toBeNull();
  });
});

describe('conditions of the events', () => {
  it('own and member trials, by stage, charge and days left; the accused satisfies them', () => {
    const ctx = setup(justiceData({ dismissed: false }));
    const { p, group } = as(ctx, 'card-holder');
    const [a, b] = plainMembers(ctx, group) as [typeof p, typeof p];
    const is = (c: object, actors = {}) => lawCondition(ctx.world, ctx.data, { type: 'trial', ...c } as never, actors);
    expect(is({ who: 'own' }) || is({ who: 'member' })).toBe(false);
    accuse(ctx, a, 'search');
    const second = accuse(ctx, b, 'arrest');
    expect(is({ who: 'own' })).toBe(false);
    expect(is({ who: 'member', charges: ['arrest'] })).toBe(true);
    expect(is({ who: 'member', charges: ['arrest'] }, { accused: a.id })).toBe(false);
    expect(accusedAmong(ctx.world, group.memberIds, { charges: ['arrest'] })).toBe(b.id);
    expect(is({ who: 'member', stage: 'hearing' })).toBe(false);
    expect(is({ who: 'member', maxDays: 1 })).toBe(false);
    ctx.setDate(addDays(second.nextOn, -1));
    expect(is({ who: 'member', maxDays: 1, charges: ['arrest'] })).toBe(true);
    accuse(ctx, p, 'stop');
    expect(is({ who: 'own', stage: 'investigation' })).toBe(true);
  });

  it('the legal fund never goes below zero', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'card-holder');
    group.legalFund = 50;
    const scope = { actors: {}, params: {} };
    applyEffect(ctx, { type: 'legalFund', delta: 40 }, scope);
    expect(group.legalFund).toBe(90);
    applyEffect(ctx, { type: 'legalFund', delta: -500 }, scope);
    expect(group.legalFund).toBe(0);
  });
});

it('the numbers in the file are in order: a better lawyer costs more and is worth more', () => {
  const { appointed, trusted, renowned } = lawyers;
  expect(appointed.cost).toBeLessThan(trusted.cost);
  expect(trusted.cost).toBeLessThan(renowned.cost);
  // Each step up is worth at least one step of the outlook shown.
  const steps = lawyers.outlook.slice(1).map((from, i) => from - lawyers.outlook[i]!);
  expect(steps.every((s) => s > 0)).toBe(true);
  expect(trusted.skill - appointed.skill).toBeGreaterThanOrEqual(Math.max(...steps) - 1e-9);
  expect(renowned.skill - trusted.skill).toBeGreaterThanOrEqual(Math.max(...steps) - 1e-9);
});
