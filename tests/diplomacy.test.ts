/**
 * Twinnings of the followed fanbase (M7, block 3): who proposes, how the board votes, what the
 * others answer, what a pact or a break changes, the motions of the NPCs. Numbers from the balance.
 */
import { describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays, diffDays } from '@/core/date';
import { RIVALRY_EVENT_KINDS } from '@/data/schemas/rivalsBalance';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { votersFor } from '@/sim/career/votes';
import { applyEffect } from '@/sim/events/effects';
import { resolveDecision } from '@/sim/events/engine';
import { clubDef } from '@/sim/football/defs';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { axisPosition, mirrorAxis } from '@/sim/ideology/math';
import { getProtagonist } from '@/sim/members/people';
import { getRelation, pairKey, setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { changeRivalry, driftRivalries, getRivalry, recordEpisode, setRivalry } from '@/sim/rivals/relations';
import { rivalsSystem } from '@/sim/rivals/system';
import { answerOdds, answerTerms, boardLeaning, refusalReason, tieConflict } from '@/sim/rivals/ties';
import { TIE_FACTORS, type TieAction } from '@/sim/rivals/types';
import { getFanbases } from '@/sim/rivals/views';
import { dataWith, realData, testContext, type TestContext } from './helpers';
import { giveRole } from './m3helpers';

const real = realData();
const cfg = real.balance.rivals.twinning;
const { thresholds, evolution } = real.balance.rivals;
const US = 'bolognia';
const THEM = 'atalanda';
const X = 'spetia';
const JUST_BELOW = thresholds.twinned - 0.1;
const PACT_VALUE = thresholds.twinned + evolution.turnMargin;
const MSG = ['rivalsMsg'].join('');

/** The four decisions as the content defines them, without texts. */
const TIE_EVENTS = (['twin', 'break'] as const).flatMap((action) =>
  (['motion', 'leader'] as const).map((who) =>
    eventDefSchema.parse({
      id: `tie-${who}-${action}`,
      phase: 'chain',
      repeatable: true,
      cooldownDays: 0,
      important: true,
      expiresInDays: 5,
      actors: { proposer: { pick: 'groupMember' } },
      choices: (who === 'motion' ? (['yes', 'no', 'abstain'] as const) : (['yes', 'no'] as const)).map((vote) => ({
        id: vote,
        effects: [{ type: 'tieVote', vote }],
      })),
      defaultChoice: who === 'motion' ? 'abstain' : 'no',
    }),
  ),
) as EventDef[];

/** Only the tie decisions as events, no random part in the ballots unless a test wants it. */
function tieData(mutate: (d: GameData) => void = () => undefined): GameData {
  return dataWith((d) => {
    d.events = structuredClone(TIE_EVENTS);
    d.balance.rivals.twinning.vote.noise = 0;
    mutate(d);
  });
}
const plain = tieData();
const theySay = (yes: boolean, more: (d: GameData) => void = () => undefined): GameData =>
  tieData((d) => {
    d.balance.rivals.twinning.answer.base = yes ? 50 : -50;
    more(d);
  });

function setup(data: GameData = plain, seed = 7): TestContext {
  const ctx = testContext(data, seed, { followedClubId: US });
  setRivalry(ctx.world, data, US, THEM, 45);
  return ctx;
}

/** The protagonist in a group with this role; the previous leader steps down for him. */
function as(ctx: TestContext, roleId: string): { p: Protagonist; group: Group } {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  grantProtagonistRole(ctx, 'card-holder');
  p.joinedOn = addDays(world.date, -3000);
  p.status.respect = 50;
  const group = world.groups[p.groupId!]!;
  for (const id of [...(group.roles[roleId] ?? [])]) {
    if (roleId !== ROLE.groupLeader && roleId !== ROLE.externalRelationsHead) break;
    removeRole(world, data, id, roleId);
  }
  grantProtagonistRole(ctx, roleId);
  return { p, group };
}

/** An NPC of the group as head of external relations, alone in the role. */
function npcHead(ctx: TestContext, group: Group): string {
  for (const id of [...(group.roles[ROLE.externalRelationsHead] ?? [])])
    removeRole(ctx.world, ctx.data, id, ROLE.externalRelationsHead);
  const id = group.memberIds.find(
    (m) => m !== ctx.world.protagonistId && ctx.world.members[m]!.roles.includes('card-holder') && !ctx.world.members[m]!.historic,
  )!;
  giveRole(ctx, id, ROLE.externalRelationsHead);
  return id;
}

const board = (ctx: TestContext, group: Group) => votersFor(ctx.world, ctx.data, group.id, ROLE.externalRelationsHead, 'board');
/** Every voter loves (or hates) the proposer. */
function feel(ctx: TestContext, group: Group, proposerId: string, value: number): void {
  for (const v of board(ctx, group)) setRelation(ctx.world, v.id, proposerId, value);
}
const propose = (ctx: TestContext, clubId = THEM) => executeCommand(ctx, { type: 'proposeTwinning', clubId });
const breakTie = (ctx: TestContext, clubId = THEM) => executeCommand(ctx, { type: 'breakTie', clubId });
const error = (key: string) => ({ ok: false, errorKey: `error.rivals.${key}` });
const pair = (ctx: { world: World }, a = US, b = THEM) => ctx.world.rivalries[pairKey(a, b)]!;
const motion = (ctx: { world: World }) => ctx.world.diplomacy?.motion ?? null;
const messages = (ctx: { world: World }) => ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${MSG}.`));
const named = (ctx: { world: World }) =>
  messages(ctx).map((m) => m.titleKey.slice(MSG.length + 1).replace(/\.title(\.v\d+)?$/, ''));

/** Moves on day by day, the rivals system only. */
function days(ctx: TestContext, n: number): void {
  for (let i = 0; i < n; i++) {
    ctx.setDate(addDays(ctx.world.date, 1));
    rivalsSystem.onDayStart!(ctx);
  }
}
const toAnswer = (ctx: TestContext) => days(ctx, diffDays(ctx.world.date, motion(ctx)!.dueOn));

/** A day after every pause: the next motion is allowed, also about the same fanbase. */
const later = (ctx: TestContext) => ctx.setDate(addDays(ctx.world.date, cfg.restDays + cfg.cooldownDays));

describe('who can propose', () => {
  it('only the head of external relations or the leader, for both actions', () => {
    const outsider = setup();
    expect(propose(outsider)).toEqual(error('notMember'));
    expect(breakTie(outsider)).toEqual(error('notMember'));
    for (const role of ['flag-waver', 'treasurer', ROLE.boardMember, ROLE.viceLeader]) {
      const ctx = setup();
      as(ctx, role);
      expect(propose(ctx), role).toEqual(error('role'));
      expect(breakTie(ctx), role).toEqual(error('role'));
    }
    for (const role of [ROLE.externalRelationsHead, ROLE.groupLeader]) {
      const ctx = setup();
      as(ctx, role);
      expect(propose(ctx), role).toEqual({ ok: true });
    }
    // As secondary role too.
    const ctx = setup();
    as(ctx, ROLE.externalRelationsHead);
    grantProtagonistRole(ctx, ROLE.boardMember);
    expect(getProtagonist(ctx.world).roles).toEqual([ROLE.boardMember, ROLE.externalRelationsHead]);
    expect(propose(ctx)).toEqual({ ok: true });
  });

  it('a wrong fanbase or a wrong relation has its own reason', () => {
    const ctx = setup();
    as(ctx, ROLE.externalRelationsHead);
    const value = (v: number) => setRivalry(ctx.world, plain, US, THEM, v);
    expect(propose(ctx, 'nobody')).toEqual(error('unknownFanbase'));
    expect(propose(ctx, US)).toEqual(error('unknownFanbase'));
    for (const v of [-90, -50]) {
      value(v);
      expect(propose(ctx)).toEqual(error('hostile'));
      expect(breakTie(ctx)).toEqual(error('hostile'));
    }
    value(0);
    expect(propose(ctx)).toEqual(error('notFriendly'));
    expect(breakTie(ctx)).toEqual(error('nothingToBreak'));
    value(85);
    expect(propose(ctx)).toEqual(error('alreadyTwinned'));
    value(45);
    const others = Object.keys(ctx.world.clubs).filter((id) => id !== US && id !== THEM).slice(0, cfg.maxOwn);
    for (const id of others) setRivalry(ctx.world, plain, US, id, 85);
    expect(propose(ctx)).toEqual(error('tooMany'));
    expect(ctx.world.diplomacy).toBeUndefined();
    // The limit is on new twinnings, not on breaking one.
    expect(breakTie(ctx)).toEqual({ ok: true });
  });

  it('one motion at a time, then a pause for the curva and a longer one for that fanbase', () => {
    const ctx = setup(theySay(false));
    as(ctx, ROLE.groupLeader);
    setRivalry(ctx.world, ctx.data, US, X, 45);
    const start = ctx.world.date;
    expect(propose(ctx)).toEqual({ ok: true });
    expect(propose(ctx, X)).toEqual(error('motionPending'));
    toAnswer(ctx);
    expect(motion(ctx)).toBeNull();
    const refusedOn = ctx.world.date;
    expect(propose(ctx, X)).toEqual(error('cooldown'));
    ctx.setDate(addDays(start, cfg.cooldownDays - 1));
    expect(propose(ctx, X)).toEqual(error('cooldown'));
    ctx.setDate(addDays(start, cfg.cooldownDays));
    expect(propose(ctx)).toEqual(error('rest'));
    expect(breakTie(ctx)).toEqual(error('rest'));
    expect(propose(ctx, X)).toEqual({ ok: true });
    toAnswer(ctx);
    ctx.setDate(addDays(refusedOn, cfg.restDays - 1));
    expect(propose(ctx)).toEqual(error('rest'));
    ctx.setDate(addDays(refusedOn, cfg.restDays));
    expect(propose(ctx)).toEqual({ ok: true });
  });
});

describe('the board votes the motion of the head', () => {
  it('friends of the proposer say yes: the motion waits for the answer', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, 100);
    const respect = p.status.respect;
    expect(propose(ctx)).toEqual({ ok: true });
    expect(motion(ctx)).toMatchObject({ action: 'twin', clubId: THEM, groupId: group.id, proposerId: p.id, stage: 'answer' });
    const wait = diffDays(ctx.world.date, motion(ctx)!.dueOn);
    expect(wait).toBeGreaterThanOrEqual(cfg.answerDays.min);
    expect(wait).toBeLessThanOrEqual(cfg.answerDays.max);
    expect(named(ctx)).toEqual(['boardYes.twin']);
    const voters = board(ctx, group).length;
    expect(messages(ctx)[0]!.params).toMatchObject({
      club: clubDef(real, THEM).name, group: group.name, proposer: `${p.firstName} ${p.lastName}`, yes: voters, no: 0,
    });
    expect(p.status.respect).toBe(respect);
    expect(pair(ctx).history).toEqual([]);
  });

  it('enemies of the proposer say no: he pays, the fanbase rests', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, -100);
    const respect = p.status.respect;
    expect(propose(ctx)).toEqual({ ok: true });
    expect(motion(ctx)).toBeNull();
    expect(named(ctx)).toEqual(['boardNo.twin']);
    expect(messages(ctx)[0]!.params).toMatchObject({ yes: 0, no: board(ctx, group).length });
    expect(p.status.respect).toBeCloseTo(respect + cfg.boardNo.proposerRespect, 5);
    expect(ctx.world.diplomacy!.restUntil[THEM]).toBe(addDays(ctx.world.date, cfg.restDays));
    expect(ctx.world.diplomacy!.nextMotionOn).toBe(addDays(ctx.world.date, cfg.cooldownDays));
  });

  it('a protagonist who sits in the board votes yes to his own motion', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    grantProtagonistRole(ctx, ROLE.boardMember);
    expect(board(ctx, group).some((v) => v.id === p.id)).toBe(true);
    feel(ctx, group, p.id, -100);
    propose(ctx);
    expect(messages(ctx)[0]!.params).toMatchObject({ yes: 1, no: board(ctx, group).length - 1 });
  });

  it('each term pushes the way it should', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    const { world } = ctx;
    const voter = board(ctx, group)[0]!.id;
    const u = (action: TieAction) =>
      boardLeaning(world, plain, { action, clubId: THEM, groupId: group.id, proposerId: p.id }).find((v) => v.id === voter)!.utility;
    const them = world.fanbases[THEM]!.aggregate;
    them.ideologyPosition = 2;
    them.ideology = { axis: 'far_right', intensity: 80 };
    world.members[voter]!.ideology = { axis: 'far_right', intensity: 80 };
    setRelation(world, voter, p.id, 0);
    const v = cfg.vote;
    expect(u('twin')).toBeCloseTo(v.twin + v.bond * 0.45, 5);
    expect(u('break')).toBeCloseTo(v.break - v.bond * 0.45, 5);
    setRelation(world, voter, p.id, 40);
    expect(u('twin')).toBeCloseTo(v.twin + v.bond * 0.45 + v.relation * 0.4, 5);
    expect(u('break')).toBeCloseTo(v.break - v.bond * 0.45 + v.relation * 0.4, 5);
    setRelation(world, voter, p.id, 0);
    world.members[voter]!.ideology = { axis: 'left', intensity: 20 };
    const friction = (3 / 4) * (Math.sqrt(80 * 20) / 100);
    expect(u('twin')).toBeCloseTo(v.twin + v.bond * 0.45 - v.ideology * friction, 5);
    expect(u('break')).toBeCloseTo(v.break - v.bond * 0.45 + v.ideology * friction, 5);
    // An enemy of ours who is their twin.
    setRivalry(world, plain, US, X, -50);
    setRivalry(world, plain, THEM, X, 85);
    expect(u('twin')).toBeCloseTo(v.twin + v.bond * 0.45 - v.ideology * friction - v.conflict * 0.5, 5);
    expect(u('break')).toBeCloseTo(v.break - v.bond * 0.45 + v.ideology * friction + v.conflict * 0.5, 5);
  });

  it('counts heads: more yes than no, a tie goes with the leader, without him it passes', () => {
    /** Outcome with `yes` friends of the proposer among the voters, the leader on this side (null = no leader). */
    const outcome = (voters: number, yes: number, leader: boolean | null) => {
      const ctx = setup();
      const { p, group } = as(ctx, ROLE.externalRelationsHead);
      const { world, data } = ctx;
      const leaderId = groupLeaderId(group)!;
      for (const id of group.memberIds) world.members[id]!.historic = false;
      for (const id of [...group.memberIds])
        for (const r of [...world.members[id]!.roles])
          if (data.content.roles.roles.find((x) => x.id === r)!.level >= 4 && (id !== leaderId || leader === null)) removeRole(world, data, id, r);
      const plainMembers = group.memberIds.filter((id) => id !== p.id && id !== leaderId);
      const ids = [...(leader === null ? [] : [leaderId]), ...plainMembers].slice(0, voters);
      const rest = ids.filter((id) => id !== leaderId || leader === null);
      const friends = new Set([...(leader ? [leaderId] : []), ...rest].slice(0, yes));
      // Friends count 1 and historic figures more in the other votes: not here.
      for (const id of rest) {
        if (friends.has(id)) giveRole(ctx, id, ROLE.boardMember);
        else world.members[id]!.historic = true;
      }
      expect(board(ctx, group).map((v) => v.id).sort()).toEqual([...ids].sort());
      for (const id of ids) setRelation(world, id, p.id, friends.has(id) ? 100 : -100);
      if (leader === false) expect(friends.has(leaderId)).toBe(false);
      propose(ctx);
      const { params } = messages(ctx)[0]!;
      expect([params.yes, params.no]).toEqual([yes, voters - yes]);
      return named(ctx)[0];
    };
    expect(outcome(5, 2, true)).toBe('boardNo.twin');
    expect(outcome(5, 3, false)).toBe('boardYes.twin');
    expect(outcome(4, 2, true)).toBe('boardYes.twin');
    expect(outcome(4, 2, false)).toBe('boardNo.twin');
    expect(outcome(4, 2, null)).toBe('boardYes.twin');
  });

  it('never moves the engine RNG with the ballots, and noise changes them', () => {
    const noisy = tieData((d) => {
      d.balance.rivals.twinning.vote.noise = 5;
    });
    const results = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const run = () => {
        const ctx = setup(noisy, seed);
        as(ctx, ROLE.externalRelationsHead);
        const rng = structuredClone(ctx.rng.getState());
        const texts = Object.keys(ctx.data.text.variants).filter((k) => k.startsWith(`${MSG}.`));
        propose(ctx);
        if (texts.length === 0) expect(ctx.rng.getState()).toEqual(rng);
        const { yes, no } = messages(ctx)[0]!.params;
        return `${yes}-${no}`;
      };
      const first = run();
      expect(run()).toBe(first);
      results.add(first);
    }
    expect(results.size).toBeGreaterThan(1);
  });
});

describe('the leader decides alone', () => {
  it('no vote; who was against resents it, by heads', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.groupLeader);
    group.stats.cohesion = 60;
    const others = board(ctx, group).filter((v) => v.id !== p.id);
    expect(others.length).toBeGreaterThan(1);
    others.forEach((v, i) => setRelation(ctx.world, v.id, p.id, i === 0 ? -100 : 80));
    expect(propose(ctx)).toEqual({ ok: true });
    expect(motion(ctx)).toMatchObject({ stage: 'answer', proposerId: p.id });
    expect(named(ctx)).toEqual([]);
    others.slice(1).forEach((v) => expect(getRelation(ctx.world, v.id, p.id)).toBe(80));
    expect(group.stats.cohesion).toBeCloseTo(60 + cfg.alone.cohesion / others.length, 1);
    // The relation drops from where it was (-100 is the floor).
    const second = setup();
    const leader = as(second, ROLE.groupLeader);
    feel(second, leader.group, leader.p.id, -60);
    leader.group.stats.cohesion = 60;
    propose(second);
    for (const v of board(second, leader.group))
      if (v.id !== leader.p.id) expect(getRelation(second.world, v.id, leader.p.id)).toBe(-60 + cfg.alone.relation);
    expect(leader.group.stats.cohesion).toBeCloseTo(60 + cfg.alone.cohesion, 5);
  });

  it('everybody agrees: no price', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.groupLeader);
    feel(ctx, group, p.id, 90);
    const cohesion = group.stats.cohesion;
    propose(ctx);
    expect(group.stats.cohesion).toBe(cohesion);
  });

  it('a break is immediate and has its message', () => {
    for (const [value, name] of [[85, 'broken.twinned'], [45, 'broken.friendly']] as const) {
      const ctx = setup();
      const { group } = as(ctx, ROLE.groupLeader);
      setRivalry(ctx.world, plain, US, THEM, value);
      expect(breakTie(ctx)).toEqual({ ok: true });
      expect(motion(ctx)).toBeNull();
      expect(named(ctx)).toEqual([name]);
      expect(messages(ctx)[0]!.params).toMatchObject({ club: clubDef(real, THEM).name, group: group.name });
    }
  });
});

describe('their answer', () => {
  function proposed(data: GameData, seed = 7) {
    const ctx = setup(data, seed);
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, 100);
    propose(ctx);
    return { ctx, p, group };
  }

  it('comes on the day, not before', () => {
    const { ctx } = proposed(theySay(true));
    days(ctx, diffDays(ctx.world.date, motion(ctx)!.dueOn) - 1);
    expect(motion(ctx)).not.toBeNull();
    expect(pair(ctx).type).toBe('friendly');
    days(ctx, 1);
    expect(motion(ctx)).toBeNull();
    expect(pair(ctx).type).toBe('twinned');
  });

  it('accepted: value, base, stats, morale, message, history, rest', () => {
    const { ctx, group } = proposed(theySay(true));
    const { world } = ctx;
    const them = world.fanbases[THEM]!.aggregate;
    them.ideologyPosition = 2;
    them.ideology = { axis: 'far_right', intensity: 100 };
    Object.assign(group.stats, { respect: 50, reputation: 50 });
    const [near, far] = group.memberIds.map((id) => world.members[id]!);
    near!.ideology = { axis: 'far_right', intensity: 100 };
    far!.ideology = { axis: 'far_left', intensity: 100 };
    near!.status.morale = 50;
    far!.status.morale = 50;
    toAnswer(ctx);
    expect(pair(ctx)).toMatchObject({ value: PACT_VALUE, base: PACT_VALUE, type: 'twinned' });
    expect(pair(ctx).history.at(-1)).toMatchObject({ date: world.date, kind: 'pact', change: { from: 'friendly', to: 'twinned' } });
    expect(group.stats.respect).toBeCloseTo(50 + cfg.pact.respect, 5);
    expect(group.stats.reputation).toBeCloseTo(50 + cfg.pact.reputation, 5);
    expect(near!.status.morale).toBeCloseTo(50 + cfg.pact.morale, 5);
    expect(far!.status.morale).toBeCloseTo(50 + cfg.pact.morale - cfg.pact.moraleFriction, 5);
    expect(named(ctx)).toEqual(['boardYes.twin', 'accepted']);
    expect(world.diplomacy!.restUntil[THEM]).toBe(addDays(world.date, cfg.restDays));
  });

  it('refused: a small price, the friendship stays, the reason is told', () => {
    const { ctx, p, group } = proposed(theySay(false));
    Object.assign(group.stats, { reputation: 50 });
    const respect = p.status.respect;
    toAnswer(ctx);
    expect(pair(ctx)).toMatchObject({ type: 'friendly', value: 45 + real.balance.rivals.events.refusal.value, base: 45 });
    expect(pair(ctx).history.at(-1)!.kind).toBe('refusal');
    expect(group.stats.reputation).toBeCloseTo(50 + cfg.refused.reputation, 5);
    expect(p.status.respect).toBeCloseTo(respect + cfg.refused.proposerRespect, 5);
    expect(named(ctx)).toEqual(['boardYes.twin', 'refused']);
    expect(messages(ctx).at(-1)!.params.reason).toBe(`$t(${MSG}.refused.reason.bond)`);
  });

  it('no longer friends when the day comes: refused whatever the odds, for the bond', () => {
    const { ctx } = proposed(theySay(true));
    setRivalry(ctx.world, ctx.data, US, THEM, 10);
    setRivalry(ctx.world, ctx.data, US, X, -80);
    setRivalry(ctx.world, ctx.data, THEM, X, 85);
    toAnswer(ctx);
    expect(pair(ctx).type).toBe('neutral');
    expect(named(ctx).at(-1)).toBe('refused');
    expect(messages(ctx).at(-1)!.params.reason).toBe(`$t(${MSG}.refused.reason.bond)`);
  });

  it('a group dissolved while waiting: the motion is dropped in silence', () => {
    const { ctx, group } = proposed(theySay(true));
    group.dissolvedOn = ctx.world.date;
    days(ctx, 1);
    expect(motion(ctx)).toBeNull();
    days(ctx, cfg.answerDays.max);
    expect(pair(ctx).type).toBe('friendly');
    expect(named(ctx)).toEqual(['boardYes.twin']);
  });

  it('the news is told the day after', () => {
    const { ctx } = proposed(theySay(true));
    const news = () => ctx.world.news.filter((n) => n.titleKey.includes('.better-twinned.'));
    toAnswer(ctx);
    expect(news()).toHaveLength(0);
    days(ctx, 1);
    expect(news()).toHaveLength(1);
    expect(news()[0]).toMatchObject({ important: true, params: { club: clubDef(real, US).name, other: clubDef(real, THEM).name } });
  });

  it('the odds follow the formula, and the reason of a refusal is the worst term', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    const { world } = ctx;
    const proposal = { action: 'twin' as const, clubId: THEM, groupId: group.id, proposerId: p.id };
    const them = world.fanbases[THEM]!.aggregate;
    const a = cfg.answer;
    const reset = () => {
      them.ideologyPosition = group.ideologyPosition;
      group.stats.reputation = 60;
      for (const id of world.fanbases[US]!.groupIds) world.groups[id]!.stats.respect = 40;
      p.attributes.negotiation = 12;
      p.attributes.contacts = 14;
      setRivalry(world, plain, US, THEM, 60);
      for (const id of Object.keys(world.clubs)) if (id !== US && id !== THEM) setRivalry(world, plain, THEM, id, 0);
    };
    reset();
    expect(tieConflict(world, plain, THEM)).toEqual({ value: 0, clubs: [] });
    const s = a.base + a.bond * 0.6 + a.reputation * 0.1 + a.negotiation * 0.3;
    expect(answerOdds(world, plain, proposal)).toBeCloseTo(1 / (1 + Math.exp(-a.slope * s)), 6);
    const terms = () => answerTerms(world, plain, proposal);
    expect(Object.keys(terms()).sort()).toEqual([...TIE_FACTORS].sort());
    expect(Object.values(terms()).reduce((x, y) => x + y, 0)).toBeCloseTo(s, 6);
    // Nothing against us: the bond is just not strong enough.
    expect(refusalReason(plain, terms())).toBe('bond');

    const cases: [string, () => void][] = [
      ['bond', () => setRivalry(world, plain, US, THEM, 31)],
      ['ideology', () => {
        group.ideology.intensity = 100;
        them.ideology.intensity = 100;
        them.ideologyPosition = group.ideologyPosition > 0 ? -2 : 2;
      }],
      ['conflict', () => {
        setRivalry(world, plain, US, X, 60);
        setRivalry(world, plain, THEM, X, -80);
      }],
      ['reputation', () => (group.stats.reputation = 5)],
      ['standing', () => {
        const other = world.fanbases[US]!.groupIds.find((id) => id !== group.id)!;
        group.stats.respect = 20;
        world.groups[other]!.stats.respect = 100;
      }],
      ['negotiation', () => (p.attributes.negotiation = p.attributes.contacts = 1)],
      ['twins', () => {
        for (const id of ['lazium', 'genuense', 'neapolis']) setRivalry(world, plain, THEM, id, 85);
        for (const id of ['lazium', 'genuense', 'neapolis']) setRivalry(world, plain, US, id, 0);
      }],
    ];
    const odds = answerOdds(world, plain, proposal);
    for (const [reason, worsen] of cases) {
      reset();
      const saved = [group.ideology.intensity, them.ideology.intensity];
      worsen();
      expect(refusalReason(plain, terms()), reason).toBe(reason);
      expect(answerOdds(world, plain, proposal), reason).toBeLessThan(odds);
      [group.ideology.intensity, them.ideology.intensity] = saved as [number, number];
    }
  });

  it('conflict: rivals count half, hatred one, both ways, at most 1', () => {
    const { world } = setup();
    for (const id of Object.keys(world.clubs)) {
      if (id !== THEM && id !== US) setRivalry(world, plain, THEM, id, 0);
      if (id !== THEM && id !== US) setRivalry(world, plain, US, id, 0);
    }
    const conflict = () => tieConflict(world, plain, THEM);
    setRivalry(world, plain, US, X, 40);
    setRivalry(world, plain, THEM, X, -40);
    expect(conflict()).toEqual({ value: 0.5, clubs: [X] });
    setRivalry(world, plain, THEM, X, -90);
    expect(conflict()).toEqual({ value: 1, clubs: [X] });
    setRivalry(world, plain, US, X, -40);
    setRivalry(world, plain, THEM, X, 85);
    expect(conflict()).toEqual({ value: 0.5, clubs: [X] });
    // Common enemies and common friends are not a problem.
    setRivalry(world, plain, THEM, X, -85);
    expect(conflict()).toEqual({ value: 0, clubs: [] });
    setRivalry(world, plain, US, 'lazium', -90);
    setRivalry(world, plain, THEM, 'lazium', 40);
    setRivalry(world, plain, US, 'romula', 40);
    setRivalry(world, plain, THEM, 'romula', -40);
    expect(conflict()).toEqual({ value: 1, clubs: ['lazium', 'romula'] });
  });
});

describe('what a pact does to the others', () => {
  it('the enemies of the new twin take it out on us, friends of ours twice as much', () => {
    const ctx = setup(theySay(true));
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, 100);
    const { world, data } = ctx;
    const clubs = Object.keys(world.clubs).filter((id) => id !== US && id !== THEM);
    for (const id of clubs) setRivalry(world, data, THEM, id, 0);
    const before = Object.fromEntries(clubs.map((id) => [id, getRivalry(world, data, US, id).value]));
    const cases = [
      ['lazium', -50, 0, cfg.sided.rival],
      ['romula', -90, 0, cfg.sided.hatred],
      ['triestinia', -50, 60, cfg.sided.rival * cfg.sided.ourFriend],
      ['genuense', -90, 85, cfg.sided.hatred * cfg.sided.ourFriend],
    ] as const;
    for (const [id, theirs, ours] of cases) {
      setRivalry(world, data, THEM, id, theirs);
      setRivalry(world, data, US, id, ours);
    }
    propose(ctx);
    toAnswer(ctx);
    const fx = real.balance.rivals.events.sided;
    for (const [id, , ours, scale] of cases) {
      const r = pair(ctx, US, id);
      expect(r.value, id).toBeCloseTo(ours + fx.value * scale, 1);
      // A twinning that ends this way leaves the base below the threshold too.
      const base = ours + fx.base * scale;
      expect(r.base, id).toBeCloseTo(ours === 85 ? Math.min(base, JUST_BELOW) : base, 1);
      expect(r.history.at(-1)!.kind).toBe('sided');
    }
    for (const id of clubs)
      if (!cases.some(([c]) => c === id)) expect(getRivalry(world, data, US, id).value, id).toBe(before[id]);
  });
});

describe('breaking', () => {
  it('goes one step at a time, with a smaller price for a mere friendship', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, 100);
    // The board lets go of a strong bond only for a good reason.
    setRivalry(ctx.world, plain, US, X, -80);
    setRivalry(ctx.world, plain, THEM, X, 85);
    for (const [value, base, type, scale] of [
      [85, 85, 'friendly', 1],
      [45, 40, 'neutral', cfg.breakup.friendlyScale],
    ] as const) {
      setRivalry(ctx.world, plain, US, THEM, value, base);
      Object.assign(group.stats, { respect: 50, reputation: 50 });
      const m = ctx.world.members[group.memberIds[0]!]!;
      m.status.morale = 50;
      ctx.world.inbox = [];
      expect(breakTie(ctx)).toEqual({ ok: true });
      expect(named(ctx)).toEqual(['boardYes.break']);
      expect(motion(ctx)).toBeNull();
      const threshold = type === 'friendly' ? thresholds.twinned : thresholds.friendly;
      const fx = real.balance.rivals.events.breakup;
      const expected = Math.min(value + fx.value, threshold - evolution.turnMargin);
      expect(pair(ctx)).toMatchObject({ type, value: expected, base: Math.min(base + fx.base, expected) });
      expect(pair(ctx).history.at(-1)).toMatchObject({ kind: 'breakup', change: { to: type } });
      expect(group.stats.respect).toBeCloseTo(50 + cfg.breakup.respect * scale, 5);
      expect(group.stats.reputation).toBeCloseTo(50 + cfg.breakup.reputation * scale, 5);
      expect(m.status.morale).toBeCloseTo(50 + cfg.breakup.morale * scale, 5);
      expect(breakTie(ctx)).toEqual(error(type === 'neutral' ? 'nothingToBreak' : 'cooldown'));
      later(ctx);
    }
  });

  it('the board can refuse to break', () => {
    const ctx = setup();
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    setRivalry(ctx.world, plain, US, THEM, 85);
    feel(ctx, group, p.id, -100);
    expect(breakTie(ctx)).toEqual({ ok: true });
    expect(named(ctx)).toEqual(['boardNo.break']);
    expect(pair(ctx)).toMatchObject({ value: 85, type: 'twinned', history: [] });
  });

  it('a deliberate change is always noted, also when the last one on record led there', () => {
    const { world } = setup();
    // Two other fanbases: for ours the end of a twinning is always noted anyway.
    setRivalry(world, plain, THEM, X, 85);
    const to = (kind: 'pact' | 'breakup' | 'insult', v: number) => recordEpisode(world, plain, THEM, X, kind, v, v);
    const change = () => pair({ world }, THEM, X).history.at(-1)!.change;
    to('breakup', 60);
    expect(change()).toEqual({ from: 'twinned', to: 'friendly' });
    // Back to twinned in silence (drift), then broken again.
    setRivalry(world, plain, THEM, X, 85);
    to('insult', 60);
    expect(change()).toBeUndefined();
    setRivalry(world, plain, THEM, X, 85);
    to('breakup', 60);
    expect(change()).toEqual({ from: 'twinned', to: 'friendly' });
    to('pact', 80);
    expect(change()).toEqual({ from: 'friendly', to: 'twinned' });
    setRivalry(world, plain, THEM, X, 60);
    to('pact', 80);
    expect(change()).toEqual({ from: 'friendly', to: 'twinned' });
    to('pact', 85);
    expect(change()).toBeUndefined();
  });
});

describe('our twinnings are made and unmade by acts', () => {
  const start = (value: number, base = value, a = US, b = THEM) => {
    const ctx = setup();
    setRivalry(ctx.world, plain, a, b, value, base);
    return ctx;
  };
  const drift = (ctx: TestContext, months: number) => {
    for (let i = 0; i < months; i++) driftRivalries(ctx.world, plain);
  };

  it('no event but a pact makes a twin: value and base stop just below', () => {
    for (const kind of RIVALRY_EVENT_KINDS) {
      const ctx = start(65, 69);
      for (let i = 0; i < 12; i++) changeRivalry(ctx.world, plain, US, THEM, kind, 3);
      const r = pair(ctx);
      if (kind === 'pact') expect(r.type).toBe('twinned');
      else {
        expect(r.type, kind).not.toBe('twinned');
        expect(r.value, kind).toBeLessThanOrEqual(JUST_BELOW);
        expect(r.base, kind).toBeLessThanOrEqual(JUST_BELOW);
        expect(r.history.every((h) => h.change?.to !== 'twinned')).toBe(true);
      }
    }
    const { world } = start(65, 60);
    changeRivalry(world, plain, THEM, US, 'favour', 2);
    expect(pair({ world })).toMatchObject({ value: JUST_BELOW, base: 66, type: 'friendly' });
    // From far away too, and with a rounding that would land on the threshold.
    setRivalry(world, plain, US, THEM, 0);
    changeRivalry(world, plain, US, THEM, 'favour', 6.996);
    expect(pair({ world })).toMatchObject({ value: JUST_BELOW, type: 'friendly' });
  });

  it('a twinned pair still gains and loses inside its type', () => {
    const { world } = start(85);
    changeRivalry(world, plain, US, THEM, 'favour');
    expect(pair({ world })).toMatchObject({ value: 95, base: 88 });
    changeRivalry(world, plain, US, THEM, 'snub');
    expect(pair({ world })).toMatchObject({ value: 87, base: 84, type: 'twinned' });
  });

  it('a twinning ended by an event does not come back with time', () => {
    const ctx = start(74, 90);
    changeRivalry(ctx.world, plain, US, THEM, 'snub');
    expect(pair(ctx)).toMatchObject({ value: 66, base: JUST_BELOW, type: 'friendly' });
    expect(pair(ctx).history.at(-1)!.change).toEqual({ from: 'twinned', to: 'friendly' });
    drift(ctx, 200);
    expect(pair(ctx).type).toBe('friendly');
    // Also when an older save left a base above the threshold.
    const old = start(60, 90);
    drift(old, 200);
    expect(pair(old)).toMatchObject({ value: JUST_BELOW, type: 'friendly' });
  });

  it('time never ends a twinning: the next event does, with its change and its news', () => {
    const ctx = start(80, 20);
    // The last change on record already led to a friendship (an older save).
    pair(ctx).history.push({ date: '2026-07-01', kind: 'snub', delta: -8, change: { from: 'twinned', to: 'friendly' } });
    drift(ctx, 200);
    expect(pair(ctx)).toMatchObject({ value: thresholds.twinned, type: 'twinned', base: 20 });
    expect(pair(ctx).history).toHaveLength(1);
    changeRivalry(ctx.world, plain, US, THEM, 'snub');
    expect(pair(ctx).type).toBe('friendly');
    expect(pair(ctx).history.at(-1)!.change).toEqual({ from: 'twinned', to: 'friendly' });
    days(ctx, 1);
    expect(ctx.world.news.filter((n) => n.titleKey.includes('.worse-friendly.'))).toHaveLength(1);
  });

  it('seeds, setRivalry and the pairs of the others are not touched', () => {
    expect(pair(start(75))).toMatchObject({ value: 75, base: 75, type: 'twinned' });
    const up = start(65, 69, THEM, X);
    changeRivalry(up.world, plain, THEM, X, 'favour');
    expect(pair(up, THEM, X)).toMatchObject({ value: 75, base: 72, type: 'twinned' });
    const down = start(80, 20, THEM, X);
    drift(down, 20);
    expect(pair(down, THEM, X).type).not.toBe('twinned');
    const back = start(60, 90, THEM, X);
    drift(back, 20);
    expect(pair(back, THEM, X).type).toBe('twinned');
  });
});

describe('motions of the NPCs', () => {
  const OCT = '2026-10-31';
  const npcData = (more: (d: GameData) => void = () => undefined): GameData =>
    theySay(true, (d) => {
      Object.assign(d.balance.rivals.twinning.npc, { months: [10], twinChance: 1, breakChance: 1 });
      more(d);
    });
  const sure = npcData();

  function october(data: GameData, role: string | null, action: TieAction = 'twin') {
    const ctx = setup(data);
    ctx.world.date = OCT;
    const joined = role ? as(ctx, role) : null;
    const group = joined?.group ?? ctx.world.groups[ctx.world.fanbases[US]!.hegemonGroupId!]!;
    const head = role === ROLE.externalRelationsHead ? null : npcHead(ctx, group);
    if (action === 'break') {
      setRivalry(ctx.world, data, US, THEM, 85);
      setRivalry(ctx.world, data, US, X, -80);
      setRivalry(ctx.world, data, THEM, X, 85);
    }
    if (head) feel(ctx, group, head, 100);
    const p = getProtagonist(ctx.world);
    return { ctx, group, head, p };
  }
  const decision = (ctx: TestContext) => ctx.world.events.pending.at(-1);
  const answer = (ctx: TestContext, choice: string) => resolveDecision(ctx, decision(ctx)!.messageId, choice);

  it('a mere member: the board votes at once and he reads about it', () => {
    const { ctx, group, head } = october(sure, 'flag-waver');
    rivalsSystem.onMonthEnd!(ctx);
    expect(ctx.world.events.pending).toEqual([]);
    expect(motion(ctx)).toMatchObject({ action: 'twin', clubId: THEM, groupId: group.id, proposerId: head, stage: 'answer' });
    expect(named(ctx)).toEqual(['boardYes.twin']);
    expect(messages(ctx)[0]!.people).toEqual([{ id: head, name: messages(ctx)[0]!.params.proposer }]);
  });

  it('in no group: the hegemon of the curva acts, he learns it from the news', () => {
    const { ctx, group } = october(sure, null);
    const p = getProtagonist(ctx.world);
    expect(p.groupId).toBeNull();
    p.career.affiliatedGroupId = null;
    rivalsSystem.onMonthEnd!(ctx);
    expect(motion(ctx)).toMatchObject({ groupId: group.id, stage: 'answer' });
    toAnswer(ctx);
    expect(pair(ctx).type).toBe('twinned');
    expect(messages(ctx)).toEqual([]);
    days(ctx, 1);
    expect(ctx.world.news.some((n) => n.titleKey.includes('.better-twinned.'))).toBe(true);
  });

  it('no head: the leader proposes', () => {
    const { ctx, group, head } = october(sure, 'flag-waver');
    removeRole(ctx.world, ctx.data, head!, ROLE.externalRelationsHead);
    feel(ctx, group, groupLeaderId(group)!, 100);
    rivalsSystem.onMonthEnd!(ctx);
    expect(motion(ctx)).toMatchObject({ proposerId: groupLeaderId(group) });
  });

  it.each(['twin', 'break'] as const)('a member of the board is asked for his vote (%s)', (action) => {
    const { ctx, group, head } = october(sure, ROLE.boardMember, action);
    rivalsSystem.onMonthEnd!(ctx);
    expect(decision(ctx)).toMatchObject({
      eventId: `tie-motion-${action}`,
      scope: { actors: { proposer: head }, params: { opponent: clubDef(real, THEM).name }, clubs: { opponent: THEM } },
    });
    expect(motion(ctx)).toMatchObject({ action, stage: 'vote', dueOn: decision(ctx)!.expiresOn });
    expect(named(ctx)).toEqual([]);
    expect(answer(ctx, 'yes')).toEqual({ ok: true });
    expect(messages(ctx)[0]!.params).toMatchObject({ yes: board(ctx, group).length, no: 0 });
    expect(named(ctx)).toEqual([`boardYes.${action}`]);
    if (action === 'twin') expect(motion(ctx)!.stage).toBe('answer');
    else expect([motion(ctx), pair(ctx).type]).toEqual([null, 'friendly']);
  });

  it('his vote counts as he gives it, an abstention does not count', () => {
    for (const [choice, yes, no] of [['yes', 1, 0], ['no', 0, 1], ['abstain', 0, 0]] as const) {
      const { ctx, group } = october(sure, ROLE.boardMember);
      const others = board(ctx, group).length - 1;
      rivalsSystem.onMonthEnd!(ctx);
      answer(ctx, choice);
      expect(messages(ctx)[0]!.params, choice).toMatchObject({ yes: others + yes, no });
    }
  });

  it('the day passes without an answer: the board votes without him, once', () => {
    const { ctx, group } = october(sure, ROLE.boardMember);
    rivalsSystem.onMonthEnd!(ctx);
    days(ctx, diffDays(ctx.world.date, motion(ctx)!.dueOn));
    expect(motion(ctx)!.stage).toBe('vote');
    days(ctx, 1);
    expect(motion(ctx)!.stage).toBe('answer');
    expect(messages(ctx)[0]!.params).toMatchObject({ yes: board(ctx, group).length - 1, no: 0 });
    // The decision expires later the same day: its default answer finds nothing to do.
    const before = structuredClone(ctx.world.diplomacy);
    resolveDecision(ctx, decision(ctx)!.messageId, null, true);
    expect(ctx.world.diplomacy).toEqual(before);
    expect(messages(ctx)).toHaveLength(1);
  });

  it('the event cannot fire: the board votes at once without him', () => {
    const { ctx, group } = october(npcData((d) => (d.events = [])), ROLE.boardMember);
    rivalsSystem.onMonthEnd!(ctx);
    expect(motion(ctx)!.stage).toBe('answer');
    expect(messages(ctx)[0]!.params).toMatchObject({ yes: board(ctx, group).length - 1, no: 0 });
  });

  it('the leader is asked by the head and his answer is final', () => {
    for (const action of ['twin', 'break'] as const) {
      const { ctx, group, head, p } = october(sure, ROLE.groupLeader, action);
      group.stats.cohesion = 60;
      for (const v of board(ctx, group)) setRelation(ctx.world, v.id, head!, -100);
      const [hostile] = board(ctx, group).filter((v) => v.id !== p.id && v.id !== head);
      const relation = getRelation(ctx.world, hostile!.id, p.id);
      const against = boardLeaning(ctx.world, sure, { action, clubId: THEM, groupId: group.id, proposerId: head! })
        .find((v) => v.id === hostile!.id)!.utility < 0;
      rivalsSystem.onMonthEnd!(ctx);
      expect(decision(ctx)!.eventId).toBe(`tie-leader-${action}`);
      answer(ctx, 'yes');
      if (action === 'twin') {
        expect(motion(ctx)).toMatchObject({ stage: 'answer', proposerId: head });
        expect(against).toBe(true);
        expect(named(ctx)).toEqual([]);
      } else {
        expect(pair(ctx).type).toBe('friendly');
        expect(named(ctx)).toEqual(['broken.twinned']);
      }
      if (against) {
        expect(getRelation(ctx.world, hostile!.id, p.id)).toBeCloseTo(relation + cfg.alone.relation, 5);
        expect(group.stats.cohesion).toBeLessThan(60);
      }
    }
  });

  it('the leader says no, or nothing: the matter is closed', () => {
    for (const how of ['no', 'expired', 'cannotFire'] as const) {
      const { ctx, group } = october(how === 'cannotFire' ? npcData((d) => (d.events = [])) : sure, ROLE.groupLeader);
      group.stats.cohesion = 60;
      rivalsSystem.onMonthEnd!(ctx);
      if (how === 'no') answer(ctx, 'no');
      if (how === 'expired') days(ctx, diffDays(ctx.world.date, motion(ctx)!.dueOn) + 1);
      expect(motion(ctx), how).toBeNull();
      expect(ctx.world.diplomacy!.restUntil[THEM]).toBe(addDays(ctx.world.date, cfg.restDays));
      expect(group.stats.cohesion).toBe(60);
      expect(pair(ctx).type).toBe('friendly');
    }
  });

  it('nobody proposes for him when he is the head, or the leader without a head', () => {
    const own = october(sure, ROLE.externalRelationsHead);
    rivalsSystem.onMonthEnd!(own.ctx);
    expect(own.ctx.world.diplomacy).toBeUndefined();
    const leader = october(sure, ROLE.groupLeader);
    removeRole(leader.ctx.world, sure, leader.head!, ROLE.externalRelationsHead);
    rivalsSystem.onMonthEnd!(leader.ctx);
    expect(leader.ctx.world.diplomacy).toBeUndefined();
  });

  it('a break when they stand with our enemies, a twinning only with a fair chance, else nothing', () => {
    const none = (data: GameData, prepare: (ctx: TestContext) => void = () => undefined) => {
      const { ctx } = october(data, 'flag-waver');
      prepare(ctx);
      rivalsSystem.onMonthEnd!(ctx);
      return motion(ctx);
    };
    expect(none(npcData((d) => (d.balance.rivals.twinning.answer.base = -50)))).toBeNull();
    expect(none(npcData((d) => (d.balance.rivals.twinning.npc.twinChance = 0)))).toBeNull();
    expect(none(npcData((d) => (d.balance.rivals.twinning.npc.months = [11])))).toBeNull();
    expect(none(sure, ({ world, data }) => setRivalry(world, data, US, THEM, 10))).toBeNull();
    const resting = (key: 'restUntil' | 'nextMotionOn') => (ctx: TestContext) => {
      ctx.world.diplomacy = { motion: null, nextMotionOn: null, restUntil: {} };
      if (key === 'restUntil') ctx.world.diplomacy.restUntil[THEM] = addDays(OCT, 1);
      else ctx.world.diplomacy.nextMotionOn = addDays(OCT, 1);
    };
    expect(none(sure, resting('restUntil'))).toBeNull();
    expect(none(sure, resting('nextMotionOn'))).toBeNull();
    // Two friends of ours: one stands with an enemy, the other is a good candidate. The break comes first.
    const { ctx } = october(sure, 'flag-waver', 'break');
    setRivalry(ctx.world, sure, US, 'lazium', 45);
    rivalsSystem.onMonthEnd!(ctx);
    expect(pair(ctx)).toMatchObject({ type: 'friendly', history: [{ kind: 'breakup' }] });
  });

  it('at most one a season, in a drawn month', () => {
    const data = theySay(false, (d) => {
      Object.assign(d.balance.rivals.twinning.npc, { twinChance: 1, minAnswer: 0 });
      Object.assign(d.balance.rivals.twinning, { cooldownDays: 0, restDays: 0 });
    });
    const months = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const ctx = setup(data, seed);
      as(ctx, 'flag-waver');
      const opened: string[] = [];
      for (const end of ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']) {
        ctx.world.date = end;
        setRivalry(ctx.world, data, US, THEM, 45);
        const known = ctx.world.inbox.length;
        rivalsSystem.onMonthEnd!(ctx);
        if (ctx.world.inbox.length > known) opened.push(end);
        if (ctx.world.diplomacy) ctx.world.diplomacy.motion = null;
      }
      expect(opened, `seed ${seed}`).toHaveLength(1);
      months.add(opened[0]!);
    }
    expect(months.size).toBeGreaterThan(2);
  });

  it('a vote on a tie that is gone by then changes nothing', () => {
    const { ctx } = october(sure, ROLE.boardMember, 'break');
    rivalsSystem.onMonthEnd!(ctx);
    setRivalry(ctx.world, sure, US, THEM, 0);
    answer(ctx, 'yes');
    expect(motion(ctx)).toBeNull();
    expect(pair(ctx)).toMatchObject({ value: 0, type: 'neutral', history: [] });
    expect(messages(ctx)).toEqual([]);
  });

  it('a yes to a twinning always reaches them, whatever happened to the relation meanwhile', () => {
    for (const [value, outcome, type] of [[85, 'accepted', 'twinned'], [10, 'refused', 'neutral'], [-50, 'refused', 'rival']] as const) {
      const { ctx } = october(sure, ROLE.groupLeader);
      rivalsSystem.onMonthEnd!(ctx);
      setRivalry(ctx.world, sure, US, THEM, value);
      answer(ctx, 'yes');
      expect(motion(ctx), outcome).toMatchObject({ action: 'twin', stage: 'answer' });
      toAnswer(ctx);
      expect(named(ctx)).toEqual([outcome]);
      expect(pair(ctx).type).toBe(type);
      if (outcome === 'refused') expect(messages(ctx)[0]!.params.reason).toBe(`$t(${MSG}.refused.reason.bond)`);
    }
  });

  it('tieVote without a motion to vote does nothing', () => {
    const ctx = setup();
    applyEffect(ctx, { type: 'tieVote', vote: 'yes' }, { actors: {}, params: {} });
    expect(ctx.world.diplomacy).toBeUndefined();
    as(ctx, ROLE.groupLeader);
    propose(ctx);
    const before = structuredClone(ctx.world.diplomacy);
    applyEffect(ctx, { type: 'tieVote', vote: 'no' }, { actors: {}, params: {} });
    expect(ctx.world.diplomacy).toEqual(before);
  });
});

describe('the shipped decisions', () => {
  it.each(TIE_EVENTS.map((e) => [e.id, e] as const))('%s', (id, model) => {
    const def = real.events.find((e) => e.id === id);
    expect(def).toMatchObject({ phase: 'chain', repeatable: true, cooldownDays: 0, important: true, defaultChoice: model.defaultChoice });
    expect(def!.actors.proposer).toBeDefined();
    const votes = (e: EventDef) =>
      e.choices.map((c) => [c.id, c.effects.flatMap((x) => (x.type === 'tieVote' ? [x.vote] : []))]);
    expect(votes(def!)).toEqual(votes(model));
  });
});

describe('getFanbases: what can be done about our ties', () => {
  const tie = (ctx: TestContext, other = THEM) =>
    getFanbases(ctx.world, ctx.data).pairs.find((p) => p.key === pairKey(US, other))!.tie!;

  it('actions by type, only for our pairs', () => {
    const ctx = setup();
    as(ctx, ROLE.externalRelationsHead);
    for (const p of getFanbases(ctx.world, ctx.data).pairs) if (!p.own) expect(p.tie).toBeNull();
    const actions = (value: number) => {
      setRivalry(ctx.world, plain, US, THEM, value);
      pair(ctx).history = [{ date: ctx.world.date, kind: 'visit', delta: 0 }];
      return tie(ctx).actions.map((a) => [a.action, a.blockedKey]);
    };
    expect(actions(85)).toEqual([['break', null]]);
    expect(actions(45)).toEqual([['twin', null], ['break', null]]);
    expect(actions(0)).toEqual([['twin', 'error.rivals.notFriendly']]);
    expect(actions(-50)).toEqual([]);
    expect(actions(-90)).toEqual([]);
  });

  it('the blocked reason is the error of the command, for everybody', () => {
    for (const [role, key] of [[null, 'notMember'], ['flag-waver', 'role'], [ROLE.externalRelationsHead, null]] as const) {
      const ctx = setup();
      if (role) as(ctx, role);
      const [twin] = tie(ctx).actions;
      expect(twin!.blockedKey).toBe(key && `error.rivals.${key}`);
      expect(propose(ctx)).toEqual(key ? error(key) : { ok: true });
    }
  });

  it('moods: alone or voted, low and high', () => {
    const ctx = setup(theySay(true));
    const { p, group } = as(ctx, ROLE.externalRelationsHead);
    feel(ctx, group, p.id, 100);
    expect(tie(ctx).actions[0]).toMatchObject({ alone: false, board: 'high', answer: 'high' });
    feel(ctx, group, p.id, -100);
    expect(tie(ctx).actions[0]).toMatchObject({ board: 'low' });
    expect(tie(ctx).actions[1]).toMatchObject({ action: 'break', answer: null, factors: [] });
    const never = setup(theySay(false));
    const leader = as(never, ROLE.groupLeader);
    feel(never, leader.group, leader.p.id, -100);
    expect(tie(never).actions[0]).toMatchObject({ alone: true, board: 'low', answer: 'low' });
  });

  it('who is not the proposer reads the chances of the one the group has', () => {
    const ctx = setup();
    const { group } = as(ctx, 'flag-waver');
    const head = npcHead(ctx, group);
    const weigh = (v: number) => {
      Object.assign(ctx.world.members[head]!.attributes, { negotiation: v, contacts: v });
      return tie(ctx).actions[0]!.factors.find((f) => f.key === 'negotiation');
    };
    expect(weigh(20)).toMatchObject({ good: true });
    expect(weigh(1)).toMatchObject({ good: false });
    expect(weigh(10)).toBeUndefined();
  });

  it('reasons from the heaviest, the conflict names the clubs, and who will take it badly', () => {
    const ctx = setup();
    as(ctx, ROLE.externalRelationsHead);
    const { world } = ctx;
    for (const id of Object.keys(world.clubs)) if (id !== US && id !== THEM) setRivalry(world, plain, THEM, id, 0);
    setRivalry(world, plain, US, X, 60);
    setRivalry(world, plain, THEM, X, -80);
    setRivalry(world, plain, THEM, 'lazium', -50);
    const [twin] = tie(ctx).actions;
    expect(twin!.factors.find((f) => f.key === 'conflict')).toMatchObject({ good: false, clubs: [{ id: X }] });
    for (const f of twin!.factors) if (f.key !== 'conflict') expect(f.clubs).toEqual([]);
    const terms = answerTerms(world, plain, { action: 'twin', clubId: THEM, groupId: getProtagonist(world).groupId!, proposerId: world.protagonistId });
    const weights = twin!.factors.map((f) => Math.abs(terms[f.key]));
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
    expect(weights.every((w) => w >= cfg.factorFrom)).toBe(true);
    expect(twin!.worsens.map((c) => c.id)).toEqual([X, 'lazium']);
  });

  it('shows the motion in progress on its pair, and reads without touching the world', () => {
    const ctx = setup();
    as(ctx, ROLE.groupLeader);
    setRivalry(ctx.world, plain, US, X, 45);
    propose(ctx);
    const before = JSON.stringify(ctx.world);
    expect(tie(ctx).pending).toEqual({ action: 'twin', stage: 'answer', dueOn: motion(ctx)!.dueOn });
    expect(tie(ctx).actions[0]!.blockedKey).toBe('error.rivals.motionPending');
    expect(tie(ctx, X).pending).toBeNull();
    expect(JSON.stringify(ctx.world)).toBe(before);
  });
});

describe('symmetry of the political orientation', () => {
  it('a mirrored world has the same ballots and the same answer', () => {
    const run = (mirror: boolean) => {
      const ctx = setup(plain);
      const { p, group } = as(ctx, ROLE.externalRelationsHead);
      const { world } = ctx;
      const sign = mirror ? -1 : 1;
      Object.values(world.members).forEach((m, i) => {
        const axis = (['far_left', 'left', 'right', 'far_right'] as const)[i % 4]!;
        m.ideology = { axis: mirror ? mirrorAxis(axis) : axis, intensity: (i * 37) % 101 };
      });
      const them = world.fanbases[THEM]!.aggregate;
      them.ideology = { axis: mirror ? 'left' : 'right', intensity: 70 };
      them.ideologyPosition = axisPosition('right') * 1.4 * sign;
      group.ideology.intensity = 60;
      group.ideologyPosition = -0.8 * sign;
      const proposal = { action: 'twin' as const, clubId: THEM, groupId: group.id, proposerId: p.id };
      return [boardLeaning(world, plain, proposal), answerTerms(world, plain, proposal), getFanbases(world, plain).pairs.find((x) => x.key === pairKey(US, THEM))!.tie];
    };
    expect(run(true)).toEqual(run(false));
  });
});

describe('a career with a motion in progress', () => {
  /** A game with a proposal waiting for its answer; no answer known in advance. */
  function waiting(seed: number): GameEngine {
    const engine = GameEngine.newGame(seed, tieData((d) => (d.balance.rivals.twinning.answer.slope = 0.0001)), {}, { followedClubId: US });
    const world = engine.world as World;
    setRivalry(world, engine.data, US, THEM, 45);
    // Same helpers as above, on the engine's world.
    const ctx = { ...testContext(engine.data, seed, { followedClubId: US }), world } as TestContext;
    as(ctx, ROLE.groupLeader);
    expect(engine.dispatch({ type: 'proposeTwinning', clubId: THEM })).toEqual({ ok: true });
    return engine;
  }
  const run = (engine: GameEngine) => {
    for (let i = 0; i <= cfg.answerDays.max; i++) engine.advanceOneDay();
    return engine.stateHash();
  };

  it('saved and loaded, it ends the same way', async () => {
    const outcomes = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const engine = waiting(seed);
      const file = await importSaveFile(await exportSaveFile(createSaveFile(engine.exportWorld())));
      const loaded = GameEngine.fromWorld(file.world, engine.data);
      expect(motion(loaded as { world: World })).toEqual(motion(engine as { world: World }));
      expect(run(loaded)).toBe(run(engine));
      expect(run(waiting(seed))).toBe(engine.stateHash());
      outcomes.add(getRivalry(engine.world as World, engine.data, US, THEM).type);
    }
    expect(outcomes.size).toBe(2);
  });

  it('an older save without diplomacy plays on and can propose', async () => {
    const before = GameEngine.newGame(5, plain, {}, { followedClubId: US });
    const world = before.exportWorld();
    expect(world).not.toHaveProperty('diplomacy');
    const file = await importSaveFile(await exportSaveFile(createSaveFile(world)));
    const engine = GameEngine.fromWorld(file.world, plain);
    getFanbases(engine.world as World, plain);
    for (let i = 0; i < 35; i++) engine.advanceOneDay();
    setRivalry(engine.world as World, plain, US, THEM, 45);
    as({ ...testContext(plain, 5, { followedClubId: US }), world: engine.world } as TestContext, ROLE.groupLeader);
    expect(engine.dispatch({ type: 'proposeTwinning', clubId: THEM })).toEqual({ ok: true });
  });
});
