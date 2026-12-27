/** The accounts of a group and the treasurer who steals (M8, block 8): receipts, thefts, checks, the three answers, the protagonist, the other groups. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { SYSTEM_ORDER } from '@/core/systemOrder';
import type { World } from '@/core/world';
import { accountsBalanceSchema } from '@/data/schemas/accountsBalance';
import { ROLE } from '@/data/schemas/content';
import { paramsOfKeys } from '@/data/textCatalog';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { isEligible, revokeRole } from '@/sim/career/appointments';
import { MISCONDUCT_FLAG } from '@/sim/career/discipline';
import { applicationBlockers } from '@/sim/career/promotion';
import { assignRole } from '@/sim/career/roles';
import { mergeGroups } from '@/sim/curva/lifecycle';
import { followedGroups } from '@/sim/curva/queries';
import { checkBlock, foundChance, newAccounts, ownRestsUntil, receiptless, spentLately, theftToday, voicesDrift, withinReach } from '@/sim/economy/accounts';
import { accountsCondition, applyAccountsEffect } from '@/sim/economy/accountsEvents';
import { ACCOUNTS_MESSAGES } from '@/sim/economy/accountsMessages';
import { CAUGHT_EVENT, FOUND_EVENT, collectRates, dropStaleQuestions, finishCheck, forgetLeavers, reviewCovered, scare, settleWaiting, startCheck, steal } from '@/sim/economy/accountsMoves';
import { accountsSystem, reviewAccounts } from '@/sim/economy/accountsSystem';
import { applyGroupFinance, financeBreakdown } from '@/sim/economy/groupFinance';
import { sumOf } from '@/sim/economy/ledger';
import { getEconomy } from '@/sim/economy/views';
import { missingParams } from '@/sim/events/context';
import { resolveDecision } from '@/sim/events/engine';
import { rentOf } from '@/sim/group/hq';
import { groupLeaderId } from '@/sim/group/queries';
import { newHq, type Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRelation, setRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { as, clubData, engineDays, engineOf, send, setup, worldOf } from './clubHelpers';
import { dataWith, realData, type TestContext } from './helpers';

const data = realData();
/** No event of its own but the two questions of the accounts. */
const quiet = clubData((d) => {
  d.events.push(...data.events.filter((e) => e.id === FOUND_EVENT || e.id === CAUGHT_EVENT));
});
const cfg = quiet.balance.accounts;
const error = (key: string) => ({ ok: false, errorKey: `error.accounts.${key}` });
/** Thefts and checks always go one way. */
const surely = (found: number, leak = 0, quit = 0) =>
  dataWith((d) => {
    Object.assign(d, { events: quiet.events, tasks: quiet.tasks });
    const a = d.balance.accounts;
    Object.assign(a.theft, { perPoint: 1, maxChance: 1 });
    Object.assign(a.check, { base: found, perVoice: 0, skill: 0, min: found, max: found });
    a.silence.leak = leak;
    a.repay.quit = quit;
  });

/** Our group with the protagonist in this role, this cash, and a treasurer with this honesty. */
function led(role: string, { treasury = 3000, honesty = 2, d = quiet }: { treasury?: number; honesty?: number; d?: typeof quiet } = {}) {
  const ctx = setup(d);
  const { group } = as(ctx, role);
  Object.assign(group, { hq: newHq('small'), treasury, ledger: [], ledgerSeasons: [], accounts: newAccounts() });
  const own = role === ROLE.treasurer;
  let thief = own ? getProtagonist(ctx.world) : ctx.world.members[group.roles[ROLE.treasurer]?.[0] ?? ''];
  if (!thief) {
    const out = [getProtagonist(ctx.world).id, groupLeaderId(group)];
    thief = ctx.world.members[group.memberIds.find((id) => !out.includes(id) && ctx.world.members[id]!.roles.length > 0)!]!;
    assignRole(ctx.world, d, thief.id, ROLE.treasurer, group.id);
  }
  thief.hidden.honesty = honesty;
  thief.attributes.organization = 14;
  return { ctx, group, thief: thief as Member };
}
/** The morning of the next day of the month `day`. */
function morning(ctx: TestContext, day: number): void {
  do ctx.setDate(addDays(ctx.world.date, 1));
  while (Number(ctx.world.date.slice(8)) !== day);
  accountsSystem.onDayStart!(ctx);
}
/** Checked, and the answer is in. */
function checked(ctx: TestContext, group: Group, byId = ctx.world.protagonistId): void {
  startCheck(ctx, group, byId);
  ctx.setDate(group.accounts.check!.dueOn);
  finishCheck(ctx, group);
}
const lines = (group: Group) => group.ledger.at(-1)?.lines ?? {};
const others = (world: World, group: Group) => followedGroups(world).filter((g) => g.id !== group.id);
/** Bodies told by this system; every param their texts use must be there. */
function told({ world }: { world: World }): string[] {
  const list = world.inbox.filter((m) => m.titleKey.startsWith('accMsg.'));
  for (const m of list) expect(missingParams(paramsOfKeys(data.text, [m.titleKey, m.bodyKey]), m.params), m.bodyKey).toEqual([]);
  return list.map((m) => m.bodyKey.split('.').slice(1, 3).join('.'));
}
const decision = ({ world }: { world: World }, id: string) => world.events.pending.find((p) => p.eventId === id);
const news = ({ world }: { world: World }, name: string) => world.news.filter((n) => n.titleKey.startsWith(`news.accounts.${name}.`)).length;

describe('receipts', () => {
  it('a careless treasurer moves part of the material to its own line, and the sum does not change', () => {
    const { ctx, group, thief } = led('card-holder');
    const { material } = financeBreakdown(quiet, group, 10);
    thief.attributes.organization = 20;
    expect(receiptless(ctx.world, quiet, group, material)).toBe(0);
    thief.attributes.organization = 1;
    const lost = receiptless(ctx.world, quiet, group, material);
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(material);
    applyGroupFinance(ctx.world, quiet, 10);
    expect(lines(group).noReceipt).toBe(-lost);
    expect(lines(group).material! + lines(group).noReceipt!).toBeCloseTo(-material, 5);
    expect(spentLately(ctx.world, quiet, group).noReceipt).toBe(lost);
  });

  it('a mess is talked about a little, never as much as a theft', () => {
    const { ctx, group, thief } = led('card-holder');
    thief.attributes.organization = 1;
    for (let i = 0; i < 60; i++) group.accounts.voices += voicesDrift(ctx.world, quiet, group);
    expect(group.accounts.voices).toBeGreaterThan(cfg.voices.levels.some);
    expect(group.accounts.voices).toBeLessThanOrEqual(cfg.voices.mess.upTo);
    expect(cfg.voices.mess.upTo).toBeLessThan(cfg.check.npcAt);
    thief.attributes.organization = 20;
    expect(voicesDrift(ctx.world, quiet, group)).toBe(-cfg.voices.decay);
  });
});

describe('the months the clues look at', () => {
  it('are always three, this one included', () => {
    const { ctx, group } = led('card-holder');
    const id = (i: number) => `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
    for (let i = 12; i < 24; i++) {
      group.ledger = [4, 3, 2, 1, 0].map((back) => ({ month: id(i - back), lines: { noReceipt: -(10 ** back) }, legal: {} }));
      ctx.setDate(`${id(i)}-28`);
      expect(spentLately(ctx.world, quiet, group), id(i)).toEqual({ noReceipt: 111, spent: 111 });
    }
  });
});

describe('the theft', () => {
  it('an honest treasurer never steals, whatever happens', () => {
    const { ctx, group } = led('card-holder', { honesty: cfg.theft.honestFrom, treasury: 90000, d: surely(1) });
    for (let i = 0; i < 24; i++) morning(ctx, cfg.theft.day);
    expect(group.accounts.taken).toEqual([]);
    expect(lines(group).noReceipt).toBeUndefined();
  });

  it('is in the books to the euro, is noticed, and nobody is told', () => {
    const { ctx, group, thief } = led('card-holder', { d: surely(1) });
    const amount = (morning(ctx, cfg.theft.day), 3000 - group.treasury);
    expect(amount).toBeGreaterThanOrEqual(cfg.theft.least);
    expect(amount).toBeLessThanOrEqual(cfg.theft.most);
    expect(lines(group)).toEqual({ noReceipt: -amount });
    expect(group.accounts.taken).toEqual([expect.objectContaining({ memberId: thief.id, amount })]);
    expect(group.accounts.voices).toBeCloseTo(cfg.voices.perTheft + (cfg.voices.perShare * amount) / 3000, 0);
    expect(told(ctx)).toEqual([]);
  });

  it('never touches the rent money or the last euros, nor a group in debt', () => {
    const { ctx, group, thief } = led('card-holder', { d: surely(1) });
    const safe = cfg.theft.floor + cfg.theft.rentMonths * rentOf(quiet, 'small');
    group.treasury = safe + 100;
    expect(withinReach(quiet, group)).toBe(100);
    group.treasury = safe;
    morning(ctx, cfg.theft.day);
    expect(group.treasury).toBe(safe);
    Object.assign(group, { treasury: 9000, hq: { level: 'small', owed: 10 } });
    expect(theftToday(ctx.world, ctx.data, group)).toBe(0);
    // A warned one keeps his hands off for a while.
    group.hq = newHq('small');
    expect(theftToday(ctx.world, ctx.data, group)).toBeGreaterThan(0);
    scare(ctx, group, thief.id, 30);
    expect(theftToday(ctx.world, ctx.data, group)).toBe(0);
  });
});

describe('the check', () => {
  it('is for the leader or the vice-leader, one at a time, and not on himself', () => {
    expect(send(led('card-holder').ctx, 'checkAccounts', {})).toEqual(error('role'));
    expect(send(setup(quiet), 'checkAccounts', {})).toEqual(error('notMember'));
    expect(send(led(ROLE.treasurer).ctx, 'checkAccounts', {})).toEqual(error('role'));
    const { ctx, group } = led(ROLE.groupLeader);
    expect(send(ctx, 'checkAccounts', {})).toEqual({ ok: true });
    expect(send(ctx, 'checkAccounts', {})).toEqual(error('checkOpen'));
    ctx.setDate(group.accounts.check!.dueOn);
    finishCheck(ctx, group);
    expect(send(ctx, 'checkAccounts', {})).toEqual(error('tooSoon'));
    expect(checkBlock(ctx.world, quiet, { ...group, roles: { ...group.roles, treasurer: [] }, accounts: newAccounts() })).toBe('noTreasurer');
    expect(send(led(ROLE.viceLeader).ctx, 'checkAccounts', {})).toEqual({ ok: true });
  });

  it('finds nothing on an honest one, and says the same of a careless one and of a lucky thief', () => {
    const honest = led(ROLE.groupLeader, { honesty: 20, d: surely(1) });
    honest.group.accounts.voices = 90;
    expect(foundChance(honest.ctx.world, honest.ctx.data, honest.group, honest.ctx.world.protagonistId)).toBe(0);
    checked(honest.ctx, honest.group);
    expect(told(honest.ctx)).toEqual(['checkResult.body']);
    expect(honest.group.accounts).toMatchObject({ caught: null, voices: 90 - cfg.check.dropped, lastCheck: { outcome: 'nothing' } });
    expect(getRelation(honest.ctx.world, honest.ctx.world.protagonistId, honest.thief.id)).toBeLessThan(0);
    const lucky = led(ROLE.groupLeader, { d: surely(0) });
    steal(lucky.ctx, lucky.group, lucky.thief, 100);
    checked(lucky.ctx, lucky.group);
    expect(told(lucky.ctx)).toEqual(['checkResult.bodyUnclear']);
    expect(lucky.group.accounts.taken).toHaveLength(1);
    const careless = led(ROLE.groupLeader, { honesty: 20, d: surely(1) });
    careless.group.ledger = [{ month: careless.ctx.world.date.slice(0, 7), lines: { noReceipt: -100 }, legal: {} }];
    checked(careless.ctx, careless.group);
    expect(told(careless.ctx)).toEqual(['checkResult.bodyUnclear']);
  });

  it('with nobody keeping the cash the answer depends on the books, not on what was taken', () => {
    const { ctx, group, thief } = led(ROLE.groupLeader);
    group.roles[ROLE.treasurer] = [];
    thief.roles = ['card-holder'];
    group.accounts.taken = [{ memberId: thief.id, name: 'x', amount: 90, lastOn: ctx.world.date }];
    expect(checkBlock(ctx.world, quiet, group)).toBe('noTreasurer');
    group.ledger = [{ month: ctx.world.date.slice(0, 7), lines: { noReceipt: -5 }, legal: {} }];
    group.accounts.taken = [];
    expect(checkBlock(ctx.world, quiet, group)).toBeNull();
  });

  it('gives its answer also when who ordered it has left', () => {
    const { ctx, group, thief } = led('card-holder', { d: surely(1) });
    steal(ctx, group, thief, 60);
    const by = group.memberIds.find((id) => id !== thief.id && id !== ctx.world.protagonistId && id !== groupLeaderId(group))!;
    startCheck(ctx, group, by);
    delete ctx.world.members[by];
    group.memberIds = group.memberIds.filter((id) => id !== by);
    ctx.setDate(group.accounts.check!.dueOn);
    finishCheck(ctx, group);
    expect(group.accounts).toMatchObject({ check: null, caught: null, taken: [{ amount: 60 }], lastCheck: { outcome: 'nothing' } });
  });

  it('is likelier to find with more voices and a better checker', () => {
    const { ctx, group, thief } = led(ROLE.groupLeader);
    const p = getProtagonist(ctx.world);
    steal(ctx, group, thief, 50);
    group.accounts.voices = 0;
    const chance = () => foundChance(ctx.world, quiet, group, p.id);
    Object.assign(p.attributes, { organization: 10, moneyManagement: 10 });
    expect(chance()).toBeCloseTo(cfg.check.base, 5);
    group.accounts.voices = 60;
    const more = chance();
    expect(more).toBeGreaterThan(cfg.check.base);
    Object.assign(p.attributes, { organization: 18, moneyManagement: 18 });
    expect(chance()).toBeGreaterThan(more);
  });
});

describe('found out', () => {
  const caught = (d = surely(1)) => {
    const s = led(ROLE.groupLeader, { d });
    steal(s.ctx, s.group, s.thief, 120);
    checked(s.ctx, s.group);
    return { ...s, answer: (choice: string) => resolveDecision(s.ctx, decision(s.ctx, FOUND_EVENT)!.messageId, choice) };
  };

  it('the leader is asked, with the name and the sum', () => {
    const { ctx, group, thief } = caught();
    expect(decision(ctx, FOUND_EVENT)).toMatchObject({ scope: { actors: { thief: thief.id }, params: { stolen: 120 } } });
    expect(group.accounts).toMatchObject({ caught: { memberId: thief.id, amount: 120 }, taken: [], lastCheck: { outcome: 'found' } });
    expect(theftToday(ctx.world, ctx.data, group)).toBe(0);
  });

  it('expel: out, and the money with him', () => {
    const { ctx, group, thief, answer } = caught();
    const before = group.treasury;
    answer('expel');
    expect(thief.groupId).toBeNull();
    expect(group.treasury).toBe(before);
    expect(group.accounts.caught).toBeNull();
    expect(told(ctx)).toContain('settled.body');
    expect(news(ctx, 'expelled')).toBe(1);
  });

  it('repay: some at once, the rest in rates, and never the treasurer again', () => {
    const { ctx, group, thief, answer } = caught();
    const before = group.treasury;
    answer('repay');
    expect(thief.groupId).toBe(group.id);
    expect(thief.roles).toEqual(['card-holder']);
    expect(isEligible(ctx.world, ctx.data, thief.id, ROLE.treasurer)).toBe(false);
    expect(group.treasury).toBe(before + 120 * cfg.repay.now);
    // Not on the day of the agreement, even when it is the day of the rates.
    collectRates(ctx, group);
    expect(group.treasury).toBe(before + 120 * cfg.repay.now);
    for (let i = 0; i < cfg.repay.months + 1; i++) morning(ctx, 1);
    expect(group.treasury).toBe(before + 120);
    expect(group.accounts.repaying).toEqual([]);
    const repaid = group.ledger.reduce((sum, m) => sum + (m.lines.repaid ?? 0), 0);
    expect(repaid).toBe(120);
    expect(told(ctx)).toEqual(['settled.bodyRepay', 'repaid.body']);
  });

  it('repay: he may leave with what is left', () => {
    const { ctx, group, thief, answer } = caught(surely(1, 0, 1));
    answer('repay');
    morning(ctx, 1);
    expect(thief.groupId).toBeNull();
    expect(group.accounts.repaying).toEqual([]);
    expect(told(ctx)).toContain('repaid.bodyGone');
  });

  it('silence: he stays, scared; if it comes out the one who kept quiet pays', () => {
    const { ctx, group, thief, answer } = caught(surely(1, 1));
    answer('silence');
    expect(group.roles[ROLE.treasurer]).toEqual([thief.id]);
    morning(ctx, cfg.theft.day);
    expect(group.accounts.taken).toEqual([]);
    const p = getProtagonist(ctx.world);
    const { respect } = p.status;
    reviewCovered(ctx, group);
    expect(p.status.respect).toBeCloseTo(respect + cfg.settle.coverer.respect, 5);
    expect(ctx.world.flags[MISCONDUCT_FLAG]).toBe(cfg.settle.coverer.misconduct);
    expect(group.accounts.covered).toEqual([]);
    expect(thief.roles).toEqual(['card-holder']);
    expect(told(ctx)).toEqual(['settled.bodyKept', 'leaked.bodyMine']);
    expect(news(ctx, 'covered')).toBe(1);
  });

  it('silence twice for the same one is one secret, and the screen says who knows', () => {
    const { ctx, group, thief, answer } = caught();
    answer('silence');
    expect(getEconomy(ctx.world, ctx.data).accounts?.lastCheck?.outcome).toBe('kept');
    steal(ctx, group, thief, 40);
    checked(ctx, group);
    answer('silence');
    expect(group.accounts.covered).toEqual([expect.objectContaining({ memberId: thief.id, amount: 160, byId: ctx.world.protagonistId, since: ctx.world.date })]);
  });

  it('a protagonist who has left is not asked any more: the leader decides', () => {
    const { ctx, group } = caught();
    const p = getProtagonist(ctx.world);
    p.groupId = null;
    group.memberIds = group.memberIds.filter((id) => id !== p.id);
    accountsSystem.onDayStart!(ctx);
    expect(group.accounts.caught).toBeNull();
    expect(decision(ctx, FOUND_EVENT)).toBeUndefined();
  });

  it('a group that joins another takes its cash along, and its open questions end there', () => {
    const { ctx, group } = caught();
    const into = others(ctx.world, group)[0]!;
    startCheck(ctx, into, groupLeaderId(into)!);
    const cash = group.treasury + into.treasury;
    mergeGroups(ctx, group, into);
    accountsSystem.onDayStart!(ctx);
    expect(into.treasury).toBeCloseTo(cash, 1);
    expect(into.accounts).toMatchObject({ caught: null, taken: [], check: { byId: groupLeaderId(into) } });
    expect(decision(ctx, FOUND_EVENT)).toBeUndefined();
  });

  it('the answer falls back to the leader when nobody is asked any more, and is dropped with who has left', () => {
    const { ctx, group, thief } = caught();
    ctx.world.events.pending = [];
    settleWaiting(ctx, group);
    expect(group.accounts.caught).toBeNull();
    const gone = caught();
    gone.thief.groupId = null;
    forgetLeavers(gone.ctx, gone.group);
    dropStaleQuestions(gone.ctx);
    expect(gone.group.accounts.caught).toBeNull();
    expect(decision(gone.ctx, FOUND_EVENT)).toBeUndefined();
    expect(thief).toBeDefined();
  });
});

describe('the other leaders', () => {
  it('have the accounts checked once there is enough talk, and settle it themselves', () => {
    const { ctx, group, thief } = led('card-holder', { d: surely(1) });
    steal(ctx, group, thief, 140);
    group.accounts.voices = cfg.check.npcAt - 1;
    reviewAccounts(ctx, group);
    expect(group.accounts.check).toBeNull();
    group.accounts.voices = cfg.check.npcAt;
    reviewAccounts(ctx, group);
    const { byId } = group.accounts.check!;
    expect([thief.id, ctx.world.protagonistId]).not.toContain(byId);
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    leader.hidden.honesty = 20;
    ctx.setDate(group.accounts.check!.dueOn);
    finishCheck(ctx, group);
    expect(decision(ctx, FOUND_EVENT)).toBeUndefined();
    expect(group.accounts.caught).toBeNull();
    expect(told(ctx)[0]).toBe('checkStarted.body');
    expect(told(ctx)[1]).toMatch(/^settled\.body(Repay)?$/);
  });

  it('a dishonest friend keeps quiet, and the protagonist hears that nothing came out', () => {
    const { ctx, group, thief } = led('card-holder', { d: surely(1) });
    const leader = ctx.world.members[groupLeaderId(group)!]!;
    leader.hidden.honesty = 2;
    steal(ctx, group, thief, 140);
    setRelation(ctx.world, leader.id, thief.id, cfg.npc.friend);
    checked(ctx, group, leader.id);
    expect(told(ctx).at(-1)).toBe('checkResult.bodyUnclear');
    expect(group.accounts).toMatchObject({ lastCheck: { outcome: 'nothing' }, covered: [{ memberId: thief.id, byId: leader.id }] });
    expect(getEconomy(ctx.world, ctx.data).accounts?.lastCheck?.outcome).toBe('nothing');
  });

  it('what can be seen of a cover-up is what can be seen of a lucky thief', () => {
    const run = (cover: boolean) => {
      const { ctx, group, thief } = led('card-holder', { d: surely(cover ? 1 : 0) });
      const leader = ctx.world.members[groupLeaderId(group)!]!;
      const by = ctx.world.members[group.memberIds.find((id) => ![leader.id, thief.id, ctx.world.protagonistId].includes(id))!]!;
      leader.hidden.honesty = 2;
      steal(ctx, group, thief, 140);
      setRelation(ctx.world, leader.id, thief.id, cfg.npc.friend);
      setRelation(ctx.world, by.id, thief.id, 0);
      group.accounts.voices = 60;
      checked(ctx, group, by.id);
      expect(group.accounts.covered).toHaveLength(cover ? 1 : 0);
      return { screen: getEconomy(ctx.world, ctx.data).accounts, relation: getRelation(ctx.world, by.id, thief.id), told: told(ctx) };
    };
    expect(run(true)).toEqual(run(false));
  });

  it('groups of the curva: the same thefts and checks, and never a message to us', () => {
    const { ctx, group } = led('card-holder', { honesty: 20, d: surely(1) });
    const other = others(ctx.world, group)[0]!;
    Object.assign(other, { treasury: 5000, hq: null, ledger: [] });
    const holder = other.roles[ROLE.treasurer]?.[0] ?? other.memberIds.find((id) => id !== groupLeaderId(other))!;
    if (!other.roles[ROLE.treasurer]?.length) assignRole(ctx.world, quiet, holder, ROLE.treasurer, other.id);
    ctx.world.members[holder]!.hidden.honesty = 1;
    for (let i = 0; i < 8; i++) {
      morning(ctx, cfg.check.npcDay);
      morning(ctx, cfg.check.npcDay + cfg.check.days);
      morning(ctx, cfg.theft.day);
    }
    expect(other.ledger.reduce((sum, m) => sum - (m.lines.noReceipt ?? 0), 0)).toBeGreaterThan(100);
    expect(other.accounts.lastCheck?.outcome).toBe('found');
    expect(told(ctx)).toEqual([]);
  });
});

describe('the protagonist as treasurer', () => {
  const mine = (d = quiet) => led(ROLE.treasurer, { honesty: 15, d });

  it('takes a step at a time: his pocket, the books, the talk, his honesty', () => {
    const { ctx, group } = mine();
    const p = getProtagonist(ctx.world);
    const before = p.personalMoney;
    expect(send(ctx, 'takeCash', { amount: 33 })).toEqual(error('outOfReach'));
    expect(send(ctx, 'takeCash', { amount: 50 })).toEqual({ ok: true });
    expect(p.personalMoney).toBe(before + 50);
    expect(group.treasury).toBe(2950);
    expect(lines(group)).toEqual({ noReceipt: -50 });
    expect(p.hidden.honesty).toBe(15 - cfg.own.honesty);
    expect(send(ctx, 'takeCash', { amount: 50 })).toEqual(error('takenLately'));
    ctx.setDate(ownRestsUntil(ctx.world, quiet, group)!);
    expect(send(ctx, 'takeCash', { amount: 100 })).toEqual({ ok: true });
    group.treasury = cfg.theft.floor;
    ctx.setDate(ownRestsUntil(ctx.world, quiet, group)!);
    expect(send(ctx, 'takeCash', { amount: 20 })).toEqual(error('outOfReach'));
    expect(send(led('card-holder').ctx, 'takeCash', { amount: 20 })).toEqual(error('notTreasurer'));
  });

  it('cannot put it back once somebody is looking, and what he took stays his when he loses the role', () => {
    const { ctx, group } = mine(surely(1));
    const p = getProtagonist(ctx.world);
    send(ctx, 'takeCash', { amount: 100 });
    group.accounts.voices = cfg.check.npcAt;
    reviewAccounts(ctx, group);
    p.personalMoney = 500;
    expect(send(ctx, 'returnCash', {})).toEqual(error('checkOpen'));
    revokeRole(ctx, p.id, ROLE.treasurer);
    expect(getEconomy(ctx.world, ctx.data).accounts?.own).toBeNull();
    ctx.setDate(group.accounts.check!.dueOn);
    finishCheck(ctx, group);
    expect(decision(ctx, CAUGHT_EVENT)).toBeDefined();
  });

  it('found out once, he does not get the cash box back in that group', () => {
    const s = mine(surely(1));
    const p = getProtagonist(s.ctx.world);
    steal(s.ctx, s.group, p, 100);
    checked(s.ctx, s.group, groupLeaderId(s.group)!);
    p.personalMoney = 400;
    resolveDecision(s.ctx, decision(s.ctx, CAUGHT_EVENT)!.messageId, 'payBack');
    expect(s.group.roles[ROLE.treasurer] ?? []).toEqual([]);
    assignRole(s.ctx.world, quiet, p.id, 'merchandising', s.group.id);
    p.status.respect = 80;
    expect(applicationBlockers(s.ctx.world, quiet, ROLE.treasurer)).toEqual(['barred']);
    expect(send(s.ctx, 'applyForRole', { roleId: ROLE.treasurer })).toMatchObject({ ok: false, errorKey: 'error.career.barred' });
    s.group.accounts.barred = [];
    expect(applicationBlockers(s.ctx.world, quiet, ROLE.treasurer)).toEqual([]);
  });

  it('expelled, he is not told of a change in the cash of the group he follows next', () => {
    const s = mine(surely(1));
    const p = getProtagonist(s.ctx.world);
    const leader = groupLeaderId(s.group)!;
    for (const g of others(s.ctx.world, s.group)) g.treasury = 1200;
    steal(s.ctx, s.group, p, cfg.npc.small + 40);
    setRelation(s.ctx.world, leader, p.id, cfg.npc.repay - 20);
    checked(s.ctx, s.group, leader);
    resolveDecision(s.ctx, decision(s.ctx, CAUGHT_EVENT)!.messageId, 'submit');
    expect(p.groupId).toBeNull();
    expect(told(s.ctx).at(-1)).toBe('settled.bodyOwn');
    expect(s.ctx.world.inbox.filter((m) => m.money)).toEqual([]);
  });

  it('is believed less, the more he took', () => {
    const { base, per100, most } = cfg.own.misconduct;
    const denied = (amount: number) => {
      const s = mine(surely(1));
      steal(s.ctx, s.group, getProtagonist(s.ctx.world), amount);
      checked(s.ctx, s.group, groupLeaderId(s.group)!);
      resolveDecision(s.ctx, decision(s.ctx, CAUGHT_EVENT)!.messageId, 'deny');
      return s.ctx.world.flags[MISCONDUCT_FLAG];
    };
    expect(denied(20)).toBeCloseTo(base + per100 * 0.2, 5);
    expect(denied(900)).toBe(most);
  });

  it('puts everything back, and the talk stays', () => {
    const { ctx, group } = mine();
    const p = getProtagonist(ctx.world);
    expect(send(ctx, 'returnCash', {})).toEqual(error('nothingTaken'));
    send(ctx, 'takeCash', { amount: 100 });
    const { voices } = group.accounts;
    p.personalMoney = 99;
    expect(send(ctx, 'returnCash', {})).toEqual(error('noMoney'));
    p.personalMoney = 130;
    expect(send(ctx, 'returnCash', {})).toEqual({ ok: true });
    expect(p.personalMoney).toBe(30);
    expect(group.treasury).toBe(3000);
    expect(sumOf(lines(group))).toBe(0);
    expect(group.accounts).toMatchObject({ taken: [], voices });
  });

  it('runs the same risk: the check, the question, and each answer', () => {
    const run = (choice: string, money: number) => {
      const s = mine(surely(1));
      const p = getProtagonist(s.ctx.world);
      send(s.ctx, 'takeCash', { amount: 100 });
      s.group.accounts.voices = cfg.check.npcAt;
      reviewAccounts(s.ctx, s.group);
      expect(s.group.accounts.check?.byId).not.toBe(p.id);
      s.ctx.setDate(s.group.accounts.check!.dueOn);
      finishCheck(s.ctx, s.group);
      p.personalMoney = money;
      const respect = p.status.respect;
      resolveDecision(s.ctx, decision(s.ctx, CAUGHT_EVENT)!.messageId, choice);
      expect(p.status.respect).toBeLessThan(respect);
      expect(s.group.accounts.caught).toBeNull();
      expect(p.roles).not.toContain(ROLE.treasurer);
      expect(p.personalMoney).toBeGreaterThanOrEqual(0);
      return { ...s, p };
    };
    const paid = run('payBack', 400);
    expect(paid.p.personalMoney).toBe(300);
    expect(paid.group.treasury).toBe(3000);
    expect(told(paid.ctx).at(-1)).toBe('settled.bodyPaid');
    expect(told(run('submit', 10).ctx).at(-1)).toMatch(/^settled\.bodyOwn(Repay|Kept)?$/);
    const denied = run('deny', 10);
    expect(told(denied.ctx).at(-1)).toMatch(/^settled\.(bodyOwn|bodyDoubt)$/);
    expect(denied.ctx.world.flags[MISCONDUCT_FLAG]).toBeCloseTo(cfg.own.misconduct.base + cfg.own.misconduct.per100, 5);
  });

  it('pays the rates with what he has, never below zero', () => {
    const { ctx, group, thief } = mine();
    const p = getProtagonist(ctx.world);
    group.accounts.repaying = [{ memberId: thief.id, name: 'x', left: 60, rate: 40, since: '2026-06-01' }];
    p.personalMoney = 15;
    collectRates(ctx, group);
    expect(p.personalMoney).toBe(0);
    expect(group.accounts.repaying[0]!.left).toBe(45);
    p.personalMoney = 500;
    collectRates(ctx, group);
    collectRates(ctx, group);
    expect(p.personalMoney).toBe(455);
    expect(group.accounts.repaying).toEqual([]);
    expect(told(ctx)).toContain('repaid.bodyOwn');
  });
});

describe('events, screen, save', () => {
  it('conditions and effects', () => {
    const { ctx, group, thief } = led(ROLE.groupLeader);
    const has = (c: object) => accountsCondition(ctx, group, { type: 'accounts', ...c } as Parameters<typeof accountsCondition>[2]);
    expect(has({ voices: 1 })).toBe(false);
    expect(has({ checkable: true, own: false, caught: 'nobody' })).toBe(true);
    steal(ctx, group, thief, 80);
    expect(has({ voices: 5, noReceipt: 80 })).toBe(true);
    expect(has({ noReceipt: 81 })).toBe(false);
    expect(has({ takeable: 50 })).toBe(false);
    applyAccountsEffect(ctx, group, { type: 'accounts', op: 'warn' });
    expect(group.accounts.scared?.memberId).toBe(thief.id);
    applyAccountsEffect(ctx, group, { type: 'accounts', op: 'check' });
    expect(group.accounts.check?.byId).toBe(ctx.world.protagonistId);
    // Nobody has been found out: nothing to settle.
    applyAccountsEffect(ctx, group, { type: 'accounts', op: 'expel' });
    expect(thief.groupId).toBe(group.id);
  });

  it('the screen shows the clues, never that somebody is stealing', () => {
    const { ctx, group, thief } = led(ROLE.groupLeader);
    steal(ctx, group, thief, 80);
    const { accounts } = getEconomy(ctx.world, ctx.data);
    expect(accounts).toMatchObject({ treasurer: { id: thief.id }, noReceipt: 80, spent: 80, voices: 'none', access: 'checker', blockedKey: null, own: null });
    expect(JSON.stringify(accounts)).not.toContain('taken');
  });

  it('every text of the inbox is there, in the numbers of the plan', () => {
    const keys = Object.entries(ACCOUNTS_MESSAGES).flatMap(([name, bodies]) => [`accMsg.${name}.title`, ...bodies.map((b) => `accMsg.${name}.${b}`)]);
    for (const key of keys) expect(paramsOfKeys(data.text, [key]), key).toBeDefined();
    expect(data.events.filter((e) => e.id.startsWith('acc-'))).toHaveLength(5);
  });

  it('the numbers are valid and the system runs after the merchandise', () => {
    expect(accountsBalanceSchema.parse(cfg)).toEqual(cfg);
    const order = SYSTEM_ORDER.map((s) => s.id);
    expect(order.indexOf('economy.accounts')).toBe(order.indexOf('economy.merch') + 1);
  });

  it('months of thefts and checks: cash and books agree, nothing below zero, and a saved game goes on the same way', async () => {
    const { ctx, group } = led('card-holder', { d: surely(0.5) });
    const engine = engineOf(ctx);
    const opened = new Map(followedGroups(worldOf(engine)).map((g) => [g.id, g.treasury - g.ledger.reduce((sum, e) => sum + sumOf(e.lines), 0)]));
    const half = addDays(engine.world.date, 75);
    engineDays(engine, half);
    const loaded = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
    const again = engineOf({ world: loaded.world, data: ctx.data } as TestContext);
    const end = addDays(half, 75);
    for (const e of [engine, again]) engineDays(e, end);
    expect(again.stateHash()).toBe(engine.stateHash());
    for (const g of followedGroups(worldOf(engine))) {
      if (!opened.has(g.id)) continue;
      expect(g.treasury, g.name).toBeCloseTo(opened.get(g.id)! + g.ledger.reduce((sum, e) => sum + sumOf(e.lines), 0), 1);
      expect(g.treasury).toBeGreaterThanOrEqual(0);
      // A thief never costs a group its place.
      expect(g.hq?.owed ?? 0, g.name).toBe(0);
    }
    expect(-(worldOf(engine).groups[group.id]!.ledger.reduce((sum, e) => sum + (e.lines.noReceipt ?? 0), 0))).toBeGreaterThan(0);
  });
});
