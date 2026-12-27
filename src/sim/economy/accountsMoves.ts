/**
 * Money leaves the cash box of a group by the hand of its treasurer, is noticed, looked for and answered for, here only.
 * Rules in accounts.ts, numbers in balance/accounts.json, the same for every group of the curva. Draws are lots: no
 * engine RNG. Every euro moves through moveCash(): the books add up whether anybody has noticed or not.
 *
 *   steal(ctx, group, thief, amount)       a theft; theftToday() or takeBlock() has said it can be done
 *   takeOwn / putBack(ctx, group)          the protagonist who is the treasurer
 *   startCheck / finishCheck(ctx, group)   the accounts are looked into
 *   settle(ctx, group, op)                 what is done with who was found out
 *   answerForSelf(ctx, group, op)          the protagonist who was found out
 *   collectRates / reviewCovered(ctx, …)   once a month: what is given back, what comes out
 *   forgetLeavers(ctx, group)              who is no longer in the group
 *   dropStaleQuestions(ctx)                what nobody has to answer any more
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { MISCONDUCT_FLAG, expelMember, expulsionVote } from '@/sim/career/discipline';
import { revokeRole } from '@/sim/career/appointments';
import { assignRole } from '@/sim/career/roles';
import { shift, shiftMorale } from '@/sim/club/stats';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { triggerEvent, withdrawDecision } from '@/sim/events/engine';
import { clamp, lot, round1 } from '@/sim/football/math';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { groupLeaderId, protagonistLeads } from '@/sim/group/queries';
import type { Group, Shortfall } from '@/sim/group/types';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation, getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { biggest, foundChance, ownShortfall, spentLately, treasurerOf } from './accounts';
import { accountsNews, tellAccounts } from './accountsMessages';
import { moveCash } from './ledger';

export const FOUND_EVENT = 'acc-found';
export const CAUGHT_EVENT = 'acc-caught';
const QUESTIONS: readonly string[] = [FOUND_EVENT, CAUGHT_EVENT];

export type Verdict = 'expel' | 'repay' | 'silence';

const VOICES_MAX = 100;
const DAYS_PER_MONTH = 30;

export function moveVoices(group: Group, delta: number): void {
  group.accounts.voices = round1(clamp(group.accounts.voices + delta, 0, VOICES_MAX));
}

/* --------------------------------------------------------------- the theft */

/** Returns the euro taken. */
export function steal(ctx: SimContext, group: Group, thief: Member, amount: number): number {
  const { world, data } = ctx;
  const { perTheft, perShare } = data.balance.accounts.voices;
  const before = group.treasury;
  const taken = -moveCash(world, data, group, 'noReceipt', -amount);
  if (taken <= 0) return 0;
  moveVoices(group, perTheft + (perShare * taken) / before);
  const known = group.accounts.taken.find((s) => s.memberId === thief.id);
  if (known) {
    known.amount = round1(known.amount + taken);
    known.lastOn = world.date;
  } else group.accounts.taken.push({ memberId: thief.id, name: fullName(thief), amount: taken, lastOn: world.date });
  return taken;
}

export function takeOwn(ctx: SimContext, group: Group, amount: number): void {
  const p = getProtagonist(ctx.world);
  p.personalMoney = round1(p.personalMoney + steal(ctx, group, p, amount));
  p.hidden.honesty = Math.max(1, p.hidden.honesty - ctx.data.balance.accounts.own.honesty);
}

/** Everything he had taken is there again, and nobody knows. */
export function putBack(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const own = ownShortfall(world, group);
  if (!own) return;
  p.personalMoney = round1(p.personalMoney - own.amount);
  moveCash(world, data, group, 'repaid', own.amount);
  group.accounts.taken = group.accounts.taken.filter((s) => s !== own);
}

/** He knows that somebody is watching: hands off for a while. */
export function scare(ctx: SimContext, group: Group, memberId: string, days: number): void {
  const until = addDays(ctx.world.date, days);
  const { scared } = group.accounts;
  if (scared?.memberId === memberId && scared.until >= until) return;
  group.accounts.scared = { memberId, until };
}

/* --------------------------------------------------------------- the check */

export function startCheck(ctx: SimContext, group: Group, byId: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.accounts.check;
  const dueOn = addDays(world.date, cfg.days);
  group.accounts.check = { byId, dueOn };
  shift(group, { cohesion: cfg.cohesion });
  const member = world.members[byId];
  if (byId !== world.protagonistId) tellAccounts(ctx, group, 'checkStarted', { member, params: { due: dueOn } });
}

/** The same words, and the same things to be seen, for a careless treasurer, for a lucky thief and for one covered up. */
function nothingFound(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { dropped, relation } = data.balance.accounts.check;
  const { byId = '', noReceipt = 0 } = group.accounts.lastCheck ?? {};
  moveVoices(group, -dropped);
  const treasurer = treasurerOf(world, group);
  if (treasurer && world.members[byId] && treasurer.id !== byId) changeRelation(world, byId, treasurer.id, relation);
  tellAccounts(ctx, group, 'checkResult', { params: { noReceipt }, body: noReceipt > 0 ? 'bodyUnclear' : 'body' });
}

export function finishCheck(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { accounts } = group;
  if (!accounts.check || accounts.check.dueOn > world.date) return;
  const { byId } = accounts.check;
  accounts.check = null;
  const { noReceipt } = spentLately(world, data, group);
  const found = lot(world.seed, world.date, lotKey('accounts', 'check'), group.id) < foundChance(world, data, group, byId);
  accounts.lastCheck = { on: world.date, byId, noReceipt, outcome: found ? 'found' : 'nothing' };
  const thief = found ? biggest(group, byId) : null;
  if (!thief) {
    nothingFound(ctx, group);
    return;
  }
  accounts.taken = accounts.taken.filter((s) => s !== thief);
  accounts.caught = thief;
  askWhoDecides(ctx, group, thief);
}

/** The protagonist answers for himself, or decides as the leader; else the leader does it now. */
function askWhoDecides(ctx: SimContext, group: Group, thief: Shortfall): void {
  const { world, data } = ctx;
  if (thief.memberId === world.protagonistId) {
    if (triggerEvent(ctx, CAUGHT_EVENT, { force: true })) return;
  } else if (protagonistLeads(world, data, group.id)) {
    if (triggerEvent(ctx, FOUND_EVENT, { force: true, actors: { thief: thief.memberId } })) return;
  }
  settle(ctx, group, npcVerdict(ctx, group, thief));
}

/** Day start: a decision nobody has to take any more falls back to the leader. */
export function settleWaiting(ctx: SimContext, group: Group): void {
  const { world } = ctx;
  const { caught } = group.accounts;
  const mine = getProtagonist(world).groupId === group.id;
  if (!caught || (mine && world.events.pending.some((d) => QUESTIONS.includes(d.eventId)))) return;
  settle(ctx, group, npcVerdict(ctx, group, caught));
}

/** A question about somebody who was found out in a group that is no longer his, or is no longer there. */
export function dropStaleQuestions({ world }: SimContext): void {
  if (world.groups[getProtagonist(world).groupId ?? '']?.accounts.caught) return;
  for (const id of QUESTIONS) withdrawDecision(world, id);
}

/* ------------------------------------------------------------- the verdict */

function npcVerdict({ world, data }: SimContext, group: Group, thief: Shortfall): Verdict {
  const { npc, theft } = data.balance.accounts;
  const leaderId = groupLeaderId(group);
  const leader = leaderId && leaderId !== thief.memberId ? world.members[leaderId] : undefined;
  if (!leader) return 'repay';
  const relation = getRelation(world, leader.id, thief.memberId);
  if (relation >= npc.friend && leader.hidden.honesty < theft.honestFrom) return 'silence';
  return thief.amount <= npc.small || relation >= npc.repay ? 'repay' : 'expel';
}

/** The cash box is taken from him for good. */
function dropRole(ctx: SimContext, group: Group, memberId: string): void {
  const { world, data } = ctx;
  if (!group.accounts.barred.includes(memberId)) group.accounts.barred.push(memberId);
  revokeRole(ctx, memberId, ROLE.treasurer);
  const member = world.members[memberId];
  if (member?.groupId === group.id && member.roles.length === 0) assignRole(world, data, memberId, ROLE.cardHolder, group.id);
}

/** What he could not give back at once. */
function owe(world: World, data: GameData, group: Group, thief: Shortfall, left: number): void {
  if (left <= 0) return;
  const rate = Math.ceil(left / data.balance.accounts.repay.months);
  group.accounts.repaying.push({ memberId: thief.memberId, name: thief.name, left, rate, since: world.date });
}

/** Takes the rate from who owes it; the protagonist pays what he can. Returns the euro that came back. */
function payRate(ctx: SimContext, group: Group, memberId: string, rate: number): number {
  const { world, data } = ctx;
  let paid = rate;
  if (memberId === world.protagonistId) {
    const p = getProtagonist(world);
    paid = round1(Math.min(rate, Math.max(0, p.personalMoney)));
    p.personalMoney = round1(p.personalMoney - paid);
  }
  return moveCash(world, data, group, 'repaid', paid);
}

/** `byId`: who decides, the leader if not said. */
export function settle(ctx: SimContext, group: Group, verdict: Verdict, byId = groupLeaderId(group)): void {
  const { world, data } = ctx;
  const cfg = data.balance.accounts;
  const { caught } = group.accounts;
  const thief = caught && world.members[caught.memberId];
  group.accounts.caught = null;
  if (!caught || !thief || thief.groupId !== group.id) return;
  const own = thief.id === world.protagonistId;
  const mine = byId === world.protagonistId && !own;
  const change = cfg.settle[verdict];
  shift(group, { cohesion: change.cohesion, respect: change.respect, publicImage: change.publicImage });
  shiftMorale(world, group, change.morale);
  // Another leader who keeps quiet: nothing came out, and nothing shows it.
  if (verdict !== 'silence' || own || mine) group.accounts.voices = 0;
  const tell = (body: 'body' | 'bodyRepay' | 'bodyKept' | 'bodyOwn' | 'bodyOwnRepay' | 'bodyOwnKept', params = {}): void =>
    tellAccounts(ctx, group, 'settled', { member: thief, params: { amount: Math.round(caught.amount), ...params }, body });
  switch (verdict) {
    case 'expel':
      tell(own ? 'bodyOwn' : 'body');
      expelMember(ctx, thief.id);
      accountsNews(ctx, group, 'expelled', { amount: Math.round(caught.amount) });
      return;
    case 'repay': {
      const now = Math.round(caught.amount * cfg.repay.now);
      dropRole(ctx, group, thief.id);
      if (byId && byId !== thief.id) changeRelation(world, byId, thief.id, cfg.settle.relation.repay);
      const back = payRate(ctx, group, thief.id, now);
      const left = round1(caught.amount - back);
      owe(world, data, group, caught, left);
      return tell(own ? 'bodyOwnRepay' : 'bodyRepay', { now: Math.round(back), left: Math.round(left) });
    }
    case 'silence':
      scare(ctx, group, thief.id, cfg.theft.scaredDays);
      if (byId && byId !== thief.id) changeRelation(world, byId, thief.id, cfg.settle.relation.silence);
      if (byId) cover(world, group, caught, byId);
      if (group.accounts.lastCheck) group.accounts.lastCheck.outcome = own || mine ? 'kept' : 'nothing';
      if (own) return tell('bodyOwnKept');
      if (mine) return tell('bodyKept');
      return nothingFound(ctx, group);
  }
}

/** One secret for each thief: what he took again is added to it. */
function cover({ date }: World, group: Group, thief: Shortfall, byId: string): void {
  const before = group.accounts.covered.find((s) => s.memberId === thief.memberId)?.amount ?? 0;
  group.accounts.covered = group.accounts.covered.filter((s) => s.memberId !== thief.memberId);
  group.accounts.covered.push({ ...thief, amount: round1(before + thief.amount), byId, since: date });
}

/** The protagonist found out: 'payBack' everything now, 'submit' to the leader, 'deny' and let the board vote. */
export function answerForSelf(ctx: SimContext, group: Group, op: 'payBack' | 'submit' | 'deny'): void {
  const { world, data } = ctx;
  const cfg = data.balance.accounts;
  const { caught } = group.accounts;
  if (!caught || caught.memberId !== world.protagonistId) return;
  const p = getProtagonist(world);
  p.status.respect = round1(clamp(p.status.respect + cfg.settle.shame, 0, 100));
  if (op === 'submit') return settle(ctx, group, npcVerdict(ctx, group, caught));
  group.accounts.caught = null;
  group.accounts.voices = 0;
  const amount = Math.round(caught.amount);
  if (op === 'payBack') {
    const back = payRate(ctx, group, p.id, caught.amount);
    owe(world, data, group, caught, round1(caught.amount - back));
    dropRole(ctx, group, p.id);
    shift(group, { cohesion: cfg.settle.repay.cohesion });
    return tellAccounts(ctx, group, 'settled', { params: { amount }, body: 'bodyPaid' });
  }
  // The board votes with its own luck: the engine RNG does not move.
  const rng = Rng.fromSeed(lot(world.seed, world.date, lotKey('accounts', 'board'), p.id) * 2 ** 32);
  const { base, per100, most } = cfg.own.misconduct;
  world.flags[MISCONDUCT_FLAG] = (world.flags[MISCONDUCT_FLAG] ?? 0) + Math.min(most, base + (per100 * caught.amount) / 100);
  if (expulsionVote({ ...ctx, rng }, p.id, world.flags[MISCONDUCT_FLAG]).expelled) {
    tellAccounts(ctx, group, 'settled', { params: { amount }, body: 'bodyOwn' });
    expelMember(ctx, p.id);
    accountsNews(ctx, group, 'expelled', { amount });
    return;
  }
  dropRole(ctx, group, p.id);
  tellAccounts(ctx, group, 'settled', { params: { amount }, body: 'bodyDoubt' });
}

/* ------------------------------------------------------------ once a month */

export function collectRates(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  for (const debt of [...group.accounts.repaying]) {
    if (debt.since === world.date) continue;
    const own = debt.memberId === world.protagonistId;
    const member = world.members[debt.memberId];
    const drop = (): void => {
      group.accounts.repaying = group.accounts.repaying.filter((d) => d !== debt);
    };
    if (!own && lot(world.seed, world.date, lotKey('accounts', 'quit'), debt.memberId) < data.balance.accounts.repay.quit) {
      drop();
      tellAccounts(ctx, group, 'repaid', { member, params: { left: Math.round(debt.left) }, body: 'bodyGone' });
      removeMemberFromGroup(ctx, debt.memberId, 'quit');
      continue;
    }
    const pay = (): void => {
      debt.left = round1(debt.left - payRate(ctx, group, debt.memberId, Math.min(debt.rate, debt.left)));
    };
    // The others' rates are a line in the books; his own he sees leave.
    if (own) withCashNotice(ctx, null, pay);
    else pay();
    if (debt.left > 0) continue;
    drop();
    tellAccounts(ctx, group, 'repaid', { member, body: own ? 'bodyOwn' : 'body' });
  }
}

/** Month end: the secrets of a group last, or do not. */
export function reviewCovered(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { silence, settle: changes } = data.balance.accounts;

  group.accounts.covered = group.accounts.covered.filter((s) => diffDays(s.since, world.date) <= silence.months * DAYS_PER_MONTH);
  for (const secret of [...group.accounts.covered]) {
    if (lot(world.seed, world.date, lotKey('accounts', 'leak'), secret.memberId) >= silence.leak) continue;
    group.accounts.covered = group.accounts.covered.filter((s) => s !== secret);
    const { cohesion, respect, publicImage, morale } = changes.leak;
    shift(group, { cohesion, respect, publicImage });
    shiftMorale(world, group, morale);
    const by = world.members[secret.byId];
    if (by) by.status.respect = round1(clamp(by.status.respect + changes.coverer.respect, 0, 100));
    const mine = secret.byId === world.protagonistId;
    if (mine) world.flags[MISCONDUCT_FLAG] = (world.flags[MISCONDUCT_FLAG] ?? 0) + changes.coverer.misconduct;
    dropRole(ctx, group, secret.memberId);
    const own = secret.memberId === world.protagonistId;
    tellAccounts(ctx, group, 'leaked', {
      member: world.members[secret.memberId],
      params: { amount: Math.round(secret.amount), ...(by && { by: fullName(by) }) },
      body: mine ? 'bodyMine' : own ? 'bodyOwn' : 'body',
    });
    accountsNews(ctx, group, 'covered', { amount: Math.round(secret.amount) });
  }
}

/** Who has left owes nothing any more, and nobody asks about him; the cash box stays closed to him if he comes back. */
export function forgetLeavers(ctx: SimContext, group: Group): void {
  const { world } = ctx;
  const { accounts } = group;
  const here = (s: { memberId: string }): boolean => world.members[s.memberId]?.groupId === group.id;
  accounts.taken = accounts.taken.filter(here);
  accounts.repaying = accounts.repaying.filter(here);
  accounts.covered = accounts.covered.filter((s) => here(s) && here({ memberId: s.byId }));
  accounts.barred = accounts.barred.filter((id) => world.members[id] !== undefined);
  if (accounts.scared && !here(accounts.scared)) accounts.scared = null;
  if (accounts.caught && !here(accounts.caught)) accounts.caught = null;
}
