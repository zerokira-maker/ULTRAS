/**
 * Twinnings of the followed fanbase (sez. 14): a motion is voted by the board or decided by the
 * leader, then the other fanbase answers. Rules and formulas: src/data/schemas/rivalsBalance.ts
 * (`twinning`) and ties.ts. State: world.diplomacy, one motion at a time.
 *
 *   proposeTie(ctx, group, action, clubId, alone)   the protagonist's command (commands.ts)
 *   answerTieVote(ctx, vote)                        his ballot on a motion of others (effect tieVote)
 *   settleMotion(ctx)                               day start: answers and ballots that are due
 *   npcMotion(ctx)                                  month end: at most one motion a season
 *
 * A twinning goes vote -> answer -> pact or refusal; a break is over with the vote. Every outcome
 * is a lot() of seed and date: the engine RNG only picks the wording of the messages.
 */
import { addDays, month } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { personParams, resolveText } from '@/core/text';
import type { MessagePerson, TextParams, World } from '@/core/world';
import { ROLE } from '@/data/schemas/content';
import { fireChainedEvent } from '@/sim/events/engine';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot, round1 } from '@/sim/football/math';
import { groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { changeRivalry, getRivalry, recordEpisode, thresholdBetween } from './relations';
import {
  actingGroup,
  activeGroup,
  answerOdds,
  answerTerms,
  boardLeaning,
  isFriend,
  memberFriction,
  protagonistLeads,
  refusalReason,
  sidedFanbases,
  tieBlock,
  tieConflict,
  tieProposer,
  type TieProposal,
} from './ties';
import type { DiplomacyState, TieAction, TieMotion } from './types';

export type TieVote = 'yes' | 'no' | 'abstain';

const MSG = 'rivalsMsg';

/* -------------------------------------------------------------- helpers */

function state(world: World): DiplomacyState {
  return (world.diplomacy ??= { motion: null, nextMotionOn: null, restUntil: {} });
}

const adjust = (v: number, d: number): number => round1(clamp(v + d, 0, 100));

function changeStats(group: Group, fx: { respect: number; reputation: number }, scale: number): void {
  group.stats.respect = adjust(group.stats.respect, fx.respect * scale);
  group.stats.reputation = adjust(group.stats.reputation, fx.reputation * scale);
}

function changeMorale(world: World, group: Group, delta: (memberId: string) => number): void {
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m) m.status.morale = adjust(m.status.morale, delta(id));
  }
}

/** The proposer pays, if he is still in the group. */
function changeProposerRespect(world: World, m: TieMotion, delta: number): void {
  const proposer = world.members[m.proposerId];
  if (proposer?.groupId === m.groupId) proposer.status.respect = adjust(proposer.status.respect, delta);
}

/** Tells the protagonist about the motions of the group he belongs to or frequents. */
function say(ctx: SimContext, m: TieMotion, name: string, params: TextParams = {}, people: MessagePerson[] = []): void {
  const { world, data } = ctx;
  if (protagonistGroupId(world) !== m.groupId) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { club: clubDef(data, m.clubId).name, group: world.groups[m.groupId]?.name ?? '', ...params },
    people,
    important: true,
  });
}

/** The motion is over: another one about the same fanbase has to wait. */
function close(ctx: SimContext, m: TieMotion): void {
  const d = state(ctx.world);
  d.motion = null;
  d.restUntil[m.clubId] = addDays(ctx.world.date, ctx.data.balance.rivals.twinning.restDays);
}

/** Opens a motion: from here the pause between two motions of the curva counts. */
function open(ctx: SimContext, p: TieProposal): TieMotion {
  const { world, data } = ctx;
  const d = state(world);
  d.nextMotionOn = addDays(world.date, data.balance.rivals.twinning.cooldownDays);
  d.motion = { ...p, stage: 'vote', dueOn: world.date };
  return d.motion;
}

/* ------------------------------------------------------------- decisions */

/**
 * The board votes, by heads: more yes than no; on a tie the leader's ballot decides, without one it
 * passes. The protagonist's ballot is `vote`, unless he is the proposer (always for).
 */
function boardDecides(ctx: SimContext, m: TieMotion, vote: TieVote): void {
  const { world, data } = ctx;
  const cfg = data.balance.rivals.twinning;
  const count = { yes: 0, no: 0 };
  const leaderId = groupLeaderId(world.groups[m.groupId]!);
  let leaderBallot: TieVote = 'yes';
  for (const v of boardLeaning(world, data, m)) {
    let ballot: TieVote;
    if (v.id === world.protagonistId && v.id !== m.proposerId) ballot = vote;
    else {
      const draw = lot(world.seed, world.date, lotKey('rivals', 'motionVote'), v.id);
      ballot = v.utility + (2 * draw - 1) * cfg.vote.noise >= 0 ? 'yes' : 'no';
    }
    if (ballot === 'abstain') continue;
    count[ballot] += 1;
    if (v.id === leaderId) leaderBallot = ballot;
  }
  const tie = count.yes === count.no;
  const approved = tie ? count.yes > 0 && leaderBallot === 'yes' : count.yes > count.no;

  const proposer = world.members[m.proposerId];
  const name = proposer ? fullName(proposer) : '';
  say(
    ctx,
    m,
    `${approved ? 'boardYes' : 'boardNo'}.${m.action}`,
    { ...(proposer && personParams('proposer', name, proposer.gender)), yes: count.yes, no: count.no },
    proposer && proposer.id !== world.protagonistId ? [{ id: proposer.id, name }] : [],
  );
  if (approved) carry(ctx, m);
  else {
    changeProposerRespect(world, m, cfg.boardNo.proposerRespect);
    close(ctx, m);
  }
}

/** The protagonist decides alone: who was against resents it. */
function leaderDecides(ctx: SimContext, m: TieMotion): void {
  const { world, data } = ctx;
  const cfg = data.balance.rivals.twinning.alone;
  const board = boardLeaning(world, data, m).filter((v) => v.id !== world.protagonistId);
  const against = board.filter((v) => v.utility < 0);
  for (const v of against) changeRelation(world, world.protagonistId, v.id, cfg.relation);
  const group = world.groups[m.groupId];
  if (group && against.length > 0)
    group.stats.cohesion = adjust(group.stats.cohesion, cfg.cohesion * (against.length / board.length));
  if (m.action === 'break') say(ctx, m, `broken.${getRivalry(world, data, world.followedClubId, m.clubId).type}`);
  carry(ctx, m);
}

/** Decided: a break happens now, a twinning waits for their answer. */
function carry(ctx: SimContext, m: TieMotion): void {
  const { world, data } = ctx;
  if (m.action === 'break') {
    breakUp(ctx, m);
    close(ctx, m);
    return;
  }
  const { min, max } = data.balance.rivals.twinning.answerDays;
  const draw = lot(world.seed, world.date, lotKey('rivals', 'answerDay'), m.clubId);
  m.stage = 'answer';
  m.dueOn = addDays(world.date, min + Math.floor(draw * (max - min + 1)));
}

/* -------------------------------------------------------------- outcomes */

/** One step down: twinned -> friendly -> neutral. */
function breakUp(ctx: SimContext, m: TieMotion): void {
  const { world, data } = ctx;
  const { events, evolution, twinning } = data.balance.rivals;
  const us = world.followedClubId;
  const { value, base, type } = getRivalry(world, data, us, m.clubId);
  if (!isFriend(type)) return;
  const scale = type === 'twinned' ? 1 : twinning.breakup.friendlyScale;
  const below = thresholdBetween(data, type, type === 'twinned' ? 'friendly' : 'neutral') - evolution.turnMargin;
  const nextValue = Math.min(value + events.breakup.value, below);
  recordEpisode(world, data, us, m.clubId, 'breakup', nextValue, Math.min(base + events.breakup.base, nextValue));
  const group = world.groups[m.groupId];
  if (!group) return;
  changeStats(group, twinning.breakup, scale);
  changeMorale(world, group, () => twinning.breakup.morale * scale);
}

function makePact(ctx: SimContext, m: TieMotion, group: Group): void {
  const { world, data } = ctx;
  const { thresholds, evolution, twinning } = data.balance.rivals;
  const us = world.followedClubId;
  const value = Math.max(getRivalry(world, data, us, m.clubId).value, thresholds.twinned + evolution.turnMargin);
  recordEpisode(world, data, us, m.clubId, 'pact', value, value);
  changeStats(group, twinning.pact, 1);
  changeMorale(
    world,
    group,
    (id) => twinning.pact.morale - twinning.pact.moraleFriction * memberFriction(world, id, m.clubId),
  );
  for (const { id, scale } of sidedFanbases(world, data, m.clubId)) changeRivalry(world, data, us, id, 'sided', scale);
  say(ctx, m, 'accepted');
}

function theyAnswer(ctx: SimContext, m: TieMotion, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.rivals.twinning;
  const us = world.followedClubId;
  const friends = isFriend(getRivalry(world, data, us, m.clubId).type);
  const draw = lot(world.seed, world.date, lotKey('rivals', 'answer'), m.clubId);
  if (friends && draw < answerOdds(world, data, m)) makePact(ctx, m, group);
  else {
    const reason = friends ? refusalReason(data, answerTerms(world, data, m)) : 'bond';
    changeRivalry(world, data, us, m.clubId, 'refusal');
    group.stats.reputation = adjust(group.stats.reputation, cfg.refused.reputation);
    changeProposerRespect(world, m, cfg.refused.proposerRespect);
    say(ctx, m, 'refused', { reason: `$t(${MSG}.refused.reason.${reason})` });
  }
  close(ctx, m);
}

/* --------------------------------------------------------------- entries */

/** Checked by the caller: tieAuthority() and tieBlock(). */
export function proposeTie(ctx: SimContext, group: Group, action: TieAction, clubId: string, alone: boolean): void {
  const m = open(ctx, { action, clubId, groupId: group.id, proposerId: ctx.world.protagonistId });
  if (alone) leaderDecides(ctx, m);
  else boardDecides(ctx, m, 'yes');
}

/** The protagonist answers the motion waiting for him. Without one, nothing happens. */
export function answerTieVote(ctx: SimContext, vote: TieVote): void {
  const { world, data } = ctx;
  const m = world.diplomacy?.motion;
  if (!m || m.stage !== 'vote') return;
  // Only a break can lose its object while he thinks. A twinning always goes on to their answer,
  // whatever happened to the relation: the text of his yes says that the proposal is on its way.
  const friends = isFriend(getRivalry(world, data, world.followedClubId, m.clubId).type);
  if (m.action === 'break' && !friends) state(world).motion = null;
  else if (!protagonistLeads(world, data, m.groupId)) boardDecides(ctx, m, vote);
  else if (vote === 'yes') leaderDecides(ctx, m);
  else close(ctx, m);
}

export function settleMotion(ctx: SimContext): void {
  const { world } = ctx;
  const m = world.diplomacy?.motion;
  if (!m) return;
  const group = activeGroup(world, m.groupId);
  if (!group) state(world).motion = null;
  else if (m.stage === 'vote') {
    if (world.date > m.dueOn) answerTieVote(ctx, 'abstain');
  } else if (world.date >= m.dueOn) theyAnswer(ctx, m, group);
}

/** What the group's own people would propose today, null = nothing. */
function npcProposal(ctx: SimContext, group: Group, proposerId: string): TieProposal | null {
  const { world, data } = ctx;
  const cfg = data.balance.rivals.twinning.npc;
  const us = world.followedClubId;
  const candidates = (action: TieAction): TieProposal[] =>
    Object.keys(world.clubs)
      .sort()
      .filter((clubId) => isFriend(getRivalry(world, data, us, clubId).type) && !tieBlock(world, data, action, clubId))
      .map((clubId) => ({ action, clubId, groupId: group.id, proposerId }));
  const best = (list: TieProposal[], score: (p: TieProposal) => number, from: number): TieProposal | null =>
    list
      .map((p) => ({ p, score: score(p) }))
      .filter((x) => x.score >= from)
      .sort((a, b) => b.score - a.score)[0]?.p ?? null;

  const drawn = (chance: number): boolean => lot(world.seed, world.date, lotKey('rivals', 'motionChance')) < chance;
  const toBreak = best(candidates('break'), (p) => tieConflict(world, data, p.clubId).value, cfg.breakConflict);
  if (toBreak) return drawn(cfg.breakChance) ? toBreak : null;
  const toTwin = best(candidates('twin'), (p) => answerOdds(world, data, p), cfg.minAnswer);
  return toTwin && drawn(cfg.twinChance) ? toTwin : null;
}

export function npcMotion(ctx: SimContext): void {
  const { world, data } = ctx;
  const { months } = data.balance.rivals.twinning.npc;
  const drawn = months[Math.floor(lot(world.seed, world.season, lotKey('rivals', 'motionMonth')) * months.length)];
  const group = actingGroup(world);
  if (drawn !== month(world.date) || !group) return;
  const p = getProtagonist(world);
  const proposerId = tieProposer(group);
  // His own job: he proposes with the command, when he wants.
  if (!proposerId || proposerId === p.id || (p.groupId === group.id && p.roles.includes(ROLE.externalRelationsHead))) return;
  const proposal = npcProposal(ctx, group, proposerId);
  if (!proposal) return;

  const m = open(ctx, proposal);
  const leads = protagonistLeads(world, data, group.id);
  const asked = leads || boardLeaning(world, data, m).some((v) => v.id === p.id);
  const eventId = `tie-${leads ? 'leader' : 'motion'}-${m.action}`;
  const fired =
    asked &&
    fireChainedEvent(
      ctx,
      eventId,
      {
        actors: { proposer: proposerId },
        params: { opponent: clubDef(data, m.clubId).name },
        clubs: { opponent: m.clubId },
      },
      0,
    );
  const decision = fired ? world.events.pending.findLast((d) => d.eventId === eventId) : undefined;
  if (decision) m.dueOn = decision.expiresOn;
  else answerTieVote(ctx, 'abstain');
}
