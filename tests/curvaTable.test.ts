/**
 * The curva decides together (M7, block 4): the protagonist's voice, common decisions and what they
 * change, the NPC hegemon, mediation, June confirmation, events about the groups of the curva.
 */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays, diffDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { eventTextKeys } from '@/data/contentRefs';
import type { GameData } from '@/data/loader';
import curvaLife from '@/data/events/curva-life.json';
import { ROLE } from '@/data/schemas/content';
import { COMMON_KINDS, type CommonKind } from '@/data/schemas/curvaBalance';
import { templateParams } from '@/data/textCatalog';
import { registerFormatters, resources } from '@/i18n';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { commonShare, commonTravellers, curvaVoice } from '@/sim/curva/common';
import { confirmCurvaRoles } from '@/sim/curva/confirmation';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { getCurvaRelation, setCurvaRelation } from '@/sim/curva/relations';
import { curvaState } from '@/sim/curva/state';
import { npcCommon, settleCommon } from '@/sim/curva/table';
import type { PhaseKind } from '@/sim/curva/types';
import { getCurvaLife } from '@/sim/curva/views';
import { evaluateCondition } from '@/sim/events/conditions';
import { peopleNamed } from '@/sim/events/context';
import { applyEffects } from '@/sim/events/effects';
import { eventDef, fireChainedEvent, prepareEvent, triggerEvent } from '@/sim/events/engine';
import type { EffectScope } from '@/sim/events/types';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRelation, pairKey, setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { choreographyOdds } from '@/sim/support/choreography';
import { supportTermsFor } from '@/sim/support';
import { panelSetupFor, sealPrematch, settleMatchday } from '@/sim/support/matchday';
import { clubRelation, planOf } from '@/sim/support/planBase';
import { ensureTripPlan } from '@/sim/trips/plan';
import { tripsSystem } from '@/sim/trips/system';
import { pickCurvaGroups } from '@/sim/curva/picks';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const real = realData();
const cfg = real.balance.curva;
const US = 'bolognia';
/** The worst relation that is not an open conflict: they vote, against. */
const SOUR = real.balance.group.curva.relations.thresholds.tension;
const MSG = ['curvaMsg'].join('');

const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  dataWith((d) => {
    d.balance.curva.common.vote.noise = 0;
    d.balance.trips.plan.minLevel = 0;
    d.balance.events.noEventsDays = 0;
    mutate(d);
  });
const plain = quiet();

/** The protagonist in the hegemon group (or another one) with these roles, alone in them. */
function setup(roles: string[] = [ROLE.groupLeader], opts: { data?: GameData; hegemon?: boolean } = {}): {
  ctx: TestContext;
  p: Protagonist;
  mine: Group;
  others: Group[];
} {
  const data = opts.data ?? plain;
  const ctx = testContext(data, 7, { followedClubId: US });
  const { world } = ctx;
  const p = getProtagonist(world);
  const hegemon = world.fanbases[US]!.hegemonGroupId!;
  if (opts.hegemon === false) p.career.affiliatedGroupId = followedGroups(world).find((g) => g.id !== hegemon)!.id;
  grantProtagonistRole(ctx, ROLE.cardHolder);
  p.joinedOn = addDays(world.date, -3000);
  p.status.respect = 95;
  const mine = world.groups[p.groupId!]!;
  for (const roleId of roles) {
    for (const id of [...(mine.roles[roleId] ?? [])]) removeRole(world, data, id, roleId);
    grantProtagonistRole(ctx, roleId);
  }
  const others = followedGroups(world).filter((g) => g !== mine);
  for (const g of others) feel(ctx, mine, g, 30);
  return { ctx, p, mine, others };
}

/** Relation between two groups; the leaders have no opinion of the protagonist. */
function feel(ctx: TestContext, a: Group, b: Group, value: number): void {
  setCurvaRelation(ctx.world, ctx.data, US, a.id, b.id, value);
  for (const g of [a, b]) {
    const leader = groupLeaderId(g);
    if (leader && leader !== ctx.world.protagonistId) setRelation(ctx.world, leader, ctx.world.protagonistId, 0);
  }
}
const between = (ctx: TestContext, a: Group, b: Group) => getCurvaRelation(ctx.world, US, a.id, b.id)!;

/** Goes `days` before the next home / away match; returns it. */
function before(ctx: TestContext, home: boolean, days = 5): Match {
  for (const e of ctx.world.agenda) {
    if (e.kind !== 'match' || !e.refId) continue;
    const match = findMatch(ctx.world, e.refId)?.match;
    if (!match || match.neutral || (match.home === US) !== home || !match.home || !match.away) continue;
    const date = addDays(match.date, -days);
    if (date < ctx.world.date) continue;
    // No other match in between.
    if (ctx.world.agenda.some((x) => x.kind === 'match' && x.date > date && x.date < match.date)) continue;
    ctx.setDate(date);
    return match;
  }
  throw new Error('no match');
}
const play = (ctx: TestContext, match: Match): void => {
  ctx.setDate(match.date);
  match.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null } as Match['result'];
};

const propose = (ctx: TestContext, kind: CommonKind) => executeCommand(ctx, { type: 'proposeCommon', kind });
const mediate = (ctx: TestContext, a: Group, b: Group) => executeCommand(ctx, { type: 'mediateCurva', a: a.id, b: b.id });
const error = (key: string) => ({ ok: false, errorKey: `error.curva.${key}` });
const common = (ctx: TestContext) => ctx.world.curva?.common ?? null;
const named = (ctx: TestContext) =>
  ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${MSG}.`)).map((m) => m.titleKey.slice(MSG.length + 1).replace(/\.title(\.v\d+)?$/, ''));

describe('voice', () => {
  it('capo, spokesperson, leader of the hegemon group; nobody else', () => {
    expect(curvaVoice(setup([ROLE.groupLeader]).ctx.world)).toBe('hegemon');
    expect(curvaVoice(setup([ROLE.groupLeader], { hegemon: false }).ctx.world)).toBeNull();
    expect(curvaVoice(setup([ROLE.groupLeader, ROLE.curvaSpokesperson], { hegemon: false }).ctx.world)).toBe('spokesperson');
    expect(curvaVoice(setup([ROLE.groupLeader, ROLE.capoUltras], { hegemon: false }).ctx.world)).toBe('capo');
    expect(curvaVoice(setup([]).ctx.world)).toBeNull();
    expect(curvaVoice(testContext(plain, 7, { followedClubId: US }).world)).toBeNull();
  });
});

describe('proposing', () => {
  it('says why not, in the command and in the view', () => {
    const blocked = (ctx: TestContext, kind: CommonKind, key: string): void => {
      expect(propose(ctx, kind)).toEqual(error(key));
      const option = getCurvaLife(ctx.world, ctx.data).table.options.find((o) => o.kind === kind);
      if (option) expect(option.blockedKey).toBe(`error.curva.${key}`);
    };
    const fan = testContext(plain, 7, { followedClubId: US });
    before(fan, true);
    blocked(fan, 'support', 'notMember');
    const member = setup([]).ctx;
    before(member, true);
    blocked(member, 'support', 'role');

    const { ctx, mine, others } = setup();
    before(ctx, true, cfg.common.horizonDays + 1);
    blocked(ctx, 'support', 'noMatch');
    before(ctx, true);
    blocked(ctx, 'choreography', 'needChoreography');
    blocked(ctx, 'protest', 'needProtest');
    blocked(ctx, 'trip', 'needTrip');
    for (const g of others) feel(ctx, mine, g, -90);
    blocked(ctx, 'support', 'alone');
    for (const g of others) feel(ctx, mine, g, 50);
    expect(propose(ctx, 'support')).toEqual({ ok: true });
    blocked(ctx, 'support', 'decided');
    curvaState(ctx.world).common = null;
    blocked(ctx, 'support', 'pause');
  });

  it('the match of today is too late', () => {
    const { ctx } = setup();
    const match = before(ctx, true, 0);
    propose(ctx, 'support');
    expect(common(ctx)?.matchId).not.toBe(match.id);
  });

  it('offers what makes sense for the match', () => {
    const { ctx } = setup();
    const kinds = () => getCurvaLife(ctx.world, ctx.data).table.options.map((o) => o.kind);
    before(ctx, true);
    expect(kinds()).toEqual(['support', 'choreography', 'protest']);
    before(ctx, false);
    expect(kinds()).toEqual(['support', 'trip', 'protest']);
  });

  it('the leaders vote by heads: approved, everybody but the open enemies is in', () => {
    const { ctx, mine, others } = setup();
    const [foe, ...friends] = others as [Group, ...Group[]];
    feel(ctx, mine, foe, -90);
    before(ctx, true);
    const view = getCurvaLife(ctx.world, ctx.data).table.options[0]!;
    expect(view).toMatchObject({ mood: 'high', against: [], out: [foe.name] });
    propose(ctx, 'support');
    expect(common(ctx)).toMatchObject({ stage: 'approved', groupId: mine.id, settled: false });
    expect([...common(ctx)!.joined].sort()).toEqual([mine, ...friends].map((g) => g.id).sort());
    expect(named(ctx)).toEqual(['yes.support']);
    expect(ctx.world.curva!.story.at(-1)).toMatchObject({ kind: 'common', common: 'support', group: mine.name });
    const total = followedGroups(ctx.world).reduce((s, g) => s + sizeOf(g), 0);
    expect(commonShare(ctx.world, common(ctx)!)).toBeCloseTo((total - sizeOf(foe)) / total);
    expect(getCurvaLife(ctx.world, ctx.data).table.decision).toMatchObject({ kind: 'support', stage: 'approved', group: mine.name });
  });

  it('rejected: nothing changes but the story and the pause', () => {
    const { ctx, mine, others } = setup([ROLE.groupLeader, ROLE.curvaSpokesperson]);
    for (const g of others) feel(ctx, mine, g, SOUR);
    expect(others.length).toBeGreaterThan(1);
    before(ctx, true);
    expect(getCurvaLife(ctx.world, ctx.data).table.options[0]!.mood).toBe('low');
    propose(ctx, 'support');
    expect(common(ctx)).toMatchObject({ stage: 'rejected', joined: [], settled: true });
    expect(named(ctx)).toEqual(['no.support']);
    expect(ctx.world.curva!.nextCommonOn).toBe(addDays(ctx.world.date, cfg.common.pauseDays));
    expect(between(ctx, mine, others[0]!).value).toBe(SOUR);
  });

  it('who voted no and lost is resentful', () => {
    const { ctx, mine, others } = setup();
    feel(ctx, mine, others[0]!, SOUR);
    before(ctx, true);
    propose(ctx, 'support');
    expect(common(ctx)!.stage).toBe('approved');
    expect(common(ctx)!.joined).toContain(others[0]!.id);
    expect(between(ctx, mine, others[0]!).value).toBe(SOUR + cfg.common.outvoted.relation);
    expect(between(ctx, mine, others[1]!).value).toBe(30);
  });

  it('the capo ultras decides alone, who was against resents it', () => {
    const { ctx, mine, others } = setup([ROLE.groupLeader, ROLE.capoUltras]);
    for (const g of others) feel(ctx, mine, g, SOUR);
    before(ctx, true);
    propose(ctx, 'support');
    expect(common(ctx)!.stage).toBe('approved');
    expect(common(ctx)!.joined).toHaveLength(others.length + 1);
    expect(named(ctx)).toEqual(['alone.support']);
    for (const g of others) expect(between(ctx, mine, g).value).toBe(SOUR + cfg.common.alone.relation);
  });

  it('after the match the groups that took part are closer, once', () => {
    const { ctx, others } = setup();
    const match = before(ctx, true);
    propose(ctx, 'support');
    play(ctx, match);
    settleCommon(ctx);
    expect(common(ctx)!.settled).toBe(false);
    ctx.setDate(addDays(match.date, 1));
    settleCommon(ctx);
    settleCommon(ctx);
    expect(common(ctx)!.settled).toBe(true);
    expect(between(ctx, others[0]!, others[1]!).bond).toBe(cfg.common.bond);
  });
});

describe('what a decision changes', () => {
  it('support has its price: the groups that sing with us grow in the eyes of the curva, once', () => {
    const { ctx, mine, others } = setup([ROLE.groupLeader, ROLE.capoUltras]);
    const [ally, enemy] = [others[0]!, others[1]!];
    feel(ctx, mine, ally, 60);
    feel(ctx, mine, enemy, -80);
    const match = before(ctx, true);
    expect(propose(ctx, 'support')).toEqual({ ok: true });
    const start = [mine, ally, enemy].map((g) => g.stats.respect);
    ctx.setDate(match.date);
    settleCommon(ctx);
    expect([mine, ally, enemy].map((g) => g.stats.respect)).toEqual(start);
    play(ctx, match);
    ctx.setDate(addDays(match.date, 1));
    settleCommon(ctx);
    settleCommon(ctx);
    expect([mine, ally, enemy].map((g) => g.stats.respect)).toEqual([start[0], start[1]! + cfg.common.support.respect, start[2]]);
    expect(cfg.common.support.respect).toBeGreaterThan(0);
  });

  it('support: the curva sings with one voice', () => {
    const { ctx } = setup();
    const match = before(ctx, true);
    const terms = () => supportTermsFor(ctx.world, ctx.data, match, 'home').coordination;
    const alone = terms();
    propose(ctx, 'support');
    const expected = alone + cfg.common.support.coordination * commonShare(ctx.world, common(ctx)!);
    expect(terms()).toBeCloseTo(Math.min(1, expected));
    expect(terms()).toBeGreaterThan(alone);
  });

  it('choreography: we pay our share, it succeeds more, the merit is of everybody', () => {
    const { ctx, mine, others } = setup();
    const match = before(ctx, true);
    const def = ctx.data.content.choreographies.choreographies.find((c) => c.cost > 500 && !c.illegal)!;
    const plan = planOf(ctx.world, match.id);
    plan.choreographyId = def.id;
    plan.choreographySetOn = addDays(match.date, -60);
    mine.treasury = 100_000;
    const odds = () => choreographyOdds(ctx.world, ctx.data, match, plan, def, def.people / 2);
    const alone = odds();
    expect(alone.cost).toBe(def.cost);
    propose(ctx, 'choreography');
    expect(common(ctx)!.stage).toBe('approved');
    const together = odds();
    const all = followedGroups(ctx.world).reduce((s, g) => s + sizeOf(g), 0);
    const share = Math.max(cfg.common.choreography.minCostShare, sizeOf(mine) / all);
    expect(together.cost).toBe(Math.round(def.cost * share));
    expect(together.pBase).toBeCloseTo(
      Math.min(ctx.data.balance.matchday.choreography.maxSuccess, alone.pBase + cfg.common.choreography.success),
    );
    ctx.setDate(match.date);
    sealPrematch(ctx.world, ctx.data, match);
    expect(mine.treasury).toBe(100_000 - plan.prematch!.choreography!.paid);
    plan.prematch!.choreography!.result = 'success';
    play(ctx, match);
    const rep = others[0]!.stats.reputation;
    settleMatchday(ctx, match.id);
    expect(others[0]!.stats.reputation).toBeCloseTo(rep + cfg.common.choreography.reputation);
  });

  it('protest: the club takes it worse, from every group', () => {
    const run = (together: boolean) => {
      const { ctx, mine, others } = setup();
      const match = before(ctx, true);
      planOf(ctx.world, match.id).protest = 'strike';
      for (const g of others) feel(ctx, mine, g, 80);
      if (together) {
        propose(ctx, 'protest');
        expect(common(ctx)!.stage).toBe('approved');
      }
      ctx.setDate(match.date);
      sealPrematch(ctx.world, ctx.data, match);
      const level = panelSetupFor(ctx.world, ctx.data, match)!.protestLevel;
      const start = [mine, others[0]!].map((g) => clubRelation(ctx.world, g.id));
      play(ctx, match);
      settleMatchday(ctx, match.id);
      return { level, moved: [mine, others[0]!].map((g, i) => clubRelation(ctx.world, g.id) - start[i]!) };
    };
    const fx = real.balance.matchday.protests.strike;
    const [alone, all] = [run(false), run(true)];
    expect(alone.level).toBe(1);
    expect(all.level).toBeCloseTo(cfg.common.protest.level);
    expect(all.moved[0]! - alone.moved[0]!).toBeCloseTo(fx.clubRelation * (cfg.common.protest.clubRelation - 1));
    expect(alone.moved[1]).toBe(0);
    expect(all.moved[1]).toBeCloseTo(fx.clubRelation);
  });

  it('trip: more people on the road, more reputation, for everybody who comes', () => {
    const run = (together: boolean) => {
      const { ctx, mine, others } = setup();
      const match = before(ctx, false);
      ensureTripPlan(ctx, match.id);
      const travel = planOf(ctx.world, match.id).travel!;
      expect(travel.status).toBe('planned');
      if (together) {
        expect(propose(ctx, 'trip')).toEqual({ ok: true });
        expect(common(ctx)!.stage).toBe('approved');
      }
      const extra = commonTravellers(ctx.world, ctx.data, match.id, mine.id);
      travel.status = 'departed';
      const start = [mine, others[0]!].map((g) => g.stats.reputation);
      play(ctx, match);
      tripsSystem.onDayEnd!(ctx);
      return { extra, others, moved: [mine, others[0]!].map((g, i) => g.stats.reputation - start[i]!), travel, ctx };
    };
    const [alone, all] = [run(false), run(true)];
    expect(alone.extra).toBe(0);
    expect(all.extra).toBe(Math.round(cfg.common.trip.extraShare * all.others.reduce((s, g) => s + sizeOf(g), 0)));
    // Gains are rounded to a tenth.
    expect(Math.abs(all.moved[0]! - alone.moved[0]! * cfg.common.trip.reputation)).toBeLessThan(0.15);
    expect(all.moved[0]!).toBeGreaterThan(alone.moved[0]!);
    expect(alone.moved[1]).toBe(0);
    expect(all.moved[1]).toBeCloseTo(all.moved[0]!);
    const back = all.ctx.world.inbox.find((m) => m.titleKey === 'trips.msg.returned.title')!;
    expect(back.params?.participants).toBe(all.travel.participants + all.extra);
  });
});

describe('the NPC hegemon', () => {
  const always = quiet((d) => {
    d.balance.curva.common.npc.perSeason = { min: 12, max: 12 };
    d.balance.curva.common.npc.months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    d.balance.curva.common.npc.kinds = ['trip'];
  });

  it('the leaders decide at once, the members get to know', () => {
    const { ctx, mine } = setup([], { data: always });
    before(ctx, true, cfg.common.npc.leadDays);
    for (const g of followedGroups(ctx.world)) if (g !== mine) feel(ctx, mine, g, 50);
    npcCommon(ctx);
    // A home match: no trip to share.
    expect(common(ctx)).toMatchObject({ kind: 'support', stage: 'approved', proposerId: groupLeaderId(mine) });
    expect(named(ctx)).toEqual(['npcYes.support']);
    expect(ctx.world.inbox.at(-1)!.important).toBe(false);
    curvaState(ctx.world).common = null;
    npcCommon(ctx);
    expect(common(ctx)).toBeNull();
  });

  it('who is no member hears nothing', () => {
    const ctx = testContext(always, 7, { followedClubId: US });
    before(ctx, true, cfg.common.npc.leadDays);
    npcCommon(ctx);
    expect(common(ctx)).not.toBeNull();
    expect(named(ctx)).toEqual([]);
  });

  describe('asks the protagonist who leads another group', () => {
    function asked(): { ctx: TestContext; mine: Group; hegemon: Group; match: Match } {
      const { ctx, mine } = setup([ROLE.groupLeader], { data: always, hegemon: false });
      const hegemon = ctx.world.groups[ctx.world.fanbases[US]!.hegemonGroupId!]!;
      for (const g of followedGroups(ctx.world)) if (g !== hegemon) feel(ctx, hegemon, g, 50);
      const match = before(ctx, false, cfg.common.npc.leadDays);
      ensureTripPlan(ctx, match.id);
      npcCommon(ctx);
      return { ctx, mine, hegemon, match };
    }
    const answer = (ctx: TestContext, choiceId: string) =>
      executeCommand(ctx, { type: 'resolveDecision', messageId: ctx.world.events.pending[0]!.messageId, choiceId });

    it('names the leader and the group of the hegemon, with a due date before the match', () => {
      const { ctx, mine, hegemon, match } = asked();
      expect(common(ctx)).toMatchObject({ kind: 'trip', stage: 'vote' });
      const d = ctx.world.events.pending[0]!;
      expect(d.eventId).toBe('curva-common-vote-trip');
      expect(d.expiresOn).toBe(common(ctx)!.dueOn);
      expect(diffDays(d.expiresOn, match.date)).toBeGreaterThanOrEqual(2);
      const leader = ctx.world.members[groupLeaderId(hegemon)!]!;
      expect(d.scope.params).toMatchObject({
        otherGroup: hegemon.name,
        group: mine.name,
        proposer: `${leader.firstName} ${leader.lastName}`,
      });
      expect(ctx.world.inbox.find((m) => m.id === d.messageId)!.people?.map((x) => x.id)).toContain(leader.id);
    });

    it('yes: in; no: out, and the hegemon minds; no answer: not counted', () => {
      const yes = asked();
      expect(answer(yes.ctx, 'yes')).toEqual({ ok: true });
      expect(common(yes.ctx)!.joined).toContain(yes.mine.id);
      expect(named(yes.ctx)).toEqual(['npcYes.trip']);

      const no = asked();
      answer(no.ctx, 'no');
      expect(common(no.ctx)!.stage).toBe('approved');
      expect(common(no.ctx)!.joined).not.toContain(no.mine.id);
      expect(between(no.ctx, no.mine, no.hegemon).value).toBe(50 + cfg.common.outvoted.relation);
      expect(commonTravellers(no.ctx.world, no.ctx.data, no.match.id, no.mine.id)).toBe(0);

      const late = asked();
      late.ctx.setDate(addDays(common(late.ctx)!.dueOn, 1));
      settleCommon(late.ctx);
      expect(common(late.ctx)!.stage).toBe('approved');
      expect(common(late.ctx)!.joined).toContain(late.mine.id);
      expect(late.ctx.world.inbox.at(-1)!.params).toMatchObject({ no: 0, yes: followedGroups(late.ctx.world).length - 1 });
    });
  });
});

describe('mediation', () => {
  const sure = (yes: boolean): GameData => quiet((d) => (d.balance.curva.mediation.base = yes ? 50 : -50));

  function tense(roles: string[], data = plain) {
    const s = setup(roles, { data });
    const [a, b] = s.others as [Group, Group];
    feel(s.ctx, a, b, -40);
    between(s.ctx, a, b).grudge = 30;
    return { ...s, a, b };
  }

  it('says why not', () => {
    const boss = tense([ROLE.groupLeader]);
    expect(mediate(boss.ctx, boss.a, boss.b)).toEqual(error('role'));
    expect(getCurvaLife(boss.ctx.world, boss.ctx.data).mediations[0]!.blockedKey).toBe('error.curva.role');
    const { ctx, mine, a, b } = tense([ROLE.groupLeader, ROLE.curvaSpokesperson]);
    expect(mediate(ctx, mine, a)).toEqual(error('notTense'));
    expect(mediate(ctx, a, a)).toEqual(error('unknownPair'));
    expect(mediate(ctx, a, b)).toEqual({ ok: true });
    feel(ctx, a, b, -40);
    expect(mediate(ctx, b, a)).toEqual(error('mediationPause'));
    ctx.setDate(addDays(ctx.world.date, cfg.mediation.pauseDays));
    expect(mediate(ctx, b, a)).toEqual(error('mediationRest'));
    ctx.setDate(addDays(ctx.world.date, cfg.mediation.restDays));
    expect(mediate(ctx, b, a)).toEqual({ ok: true });
  });

  it('success brings them closer for long, failure costs him their leaders', () => {
    const yes = tense([ROLE.groupLeader, ROLE.capoUltras], sure(true));
    mediate(yes.ctx, yes.a, yes.b);
    expect(between(yes.ctx, yes.a, yes.b)).toMatchObject({
      value: -40 + cfg.mediation.success.value,
      bond: cfg.mediation.success.bond,
      grudge: 30 + cfg.mediation.success.grudge,
    });
    expect(named(yes.ctx)).toEqual(['mediation.yes']);
    expect(yes.ctx.world.curva!.story.at(-1)!.kind).toBe('mediated');

    const no = tense([ROLE.groupLeader, ROLE.curvaSpokesperson], sure(false));
    mediate(no.ctx, no.a, no.b);
    expect(between(no.ctx, no.a, no.b).value).toBe(-40 + cfg.mediation.failure.value);
    expect(getRelation(no.ctx.world, no.ctx.world.protagonistId, groupLeaderId(no.a)!)).toBe(cfg.mediation.failure.personal);
    expect(named(no.ctx)).toEqual(['mediation.no']);
  });

  it('works on our own tensions too, and the capo has better odds', () => {
    const { ctx, mine, a } = tense([ROLE.groupLeader, ROLE.capoUltras], sure(true));
    feel(ctx, mine, a, -40);
    const view = getCurvaLife(ctx.world, ctx.data).mediations.map((m) => pairKey(m.a, m.b));
    expect(view).toContain(pairKey(mine.id, a.id));
    expect(mediate(ctx, mine, a)).toEqual({ ok: true });
  });
});

describe('June confirmation', () => {
  it('confirmed, outvoted, or no longer a leader', () => {
    const ok = setup([ROLE.groupLeader, ROLE.curvaSpokesperson]);
    confirmCurvaRoles(ok.ctx);
    expect(ok.p.roles).toContain(ROLE.curvaSpokesperson);
    expect(named(ok.ctx)).toEqual(['confirmed.curva-spokesperson']);

    const out = setup([ROLE.groupLeader, ROLE.capoUltras]);
    for (const g of out.others) feel(out.ctx, out.mine, g, -90);
    confirmCurvaRoles(out.ctx);
    expect(out.p.roles).toEqual([ROLE.groupLeader]);
    expect(named(out.ctx)).toEqual(['lost.capo-ultras']);
    expect(out.ctx.world.inbox.at(-1)!.important).toBe(true);

    const gone = setup([ROLE.groupLeader, ROLE.curvaSpokesperson]);
    removeRole(gone.ctx.world, gone.ctx.data, gone.p.id, ROLE.groupLeader);
    confirmCurvaRoles(gone.ctx);
    expect(gone.p.roles).not.toContain(ROLE.curvaSpokesperson);
    expect(named(gone.ctx)).toEqual(['lostSeat']);
  });

  it('half of the groups is enough to stay', () => {
    const { ctx, p, mine, others } = setup([ROLE.groupLeader, ROLE.curvaSpokesperson]);
    others.forEach((g, i) => feel(ctx, mine, g, i < Math.floor(others.length / 2) ? -90 : 50));
    confirmCurvaRoles(ctx);
    expect(p.roles).toContain(ROLE.curvaSpokesperson);
  });
});

/* ------------------------------------------------------------------ events */

const phase = (ctx: TestContext, g: Group, kind: PhaseKind): void => {
  curvaState(ctx.world).phases[g.id] = { kind, cause: null, since: ctx.world.date, until: addDays(ctx.world.date, 99) };
};

describe('events about the groups of the curva', () => {
  const noScope = { actors: {}, params: {} };
  const holds = (ctx: TestContext, pick: string, maxGap?: number) =>
    evaluateCondition(ctx, { type: 'curvaGroup', pick, ...(maxGap !== undefined && { maxGap }) } as never, noScope);

  it('picks the group of each condition', () => {
    const { ctx, mine, others } = setup();
    const [a, b] = others as [Group, Group];
    for (const g of others) g.stats.respect = 20;
    mine.stats.respect = 60;
    a.stats.respect = 50;
    expect(holds(ctx, 'challenger')).toBe(true);
    expect(holds(ctx, 'challenger', 9)).toBe(false);
    expect(holds(ctx, 'challenger', 10)).toBe(true);
    expect(holds(ctx, 'hegemon')).toBe(false);
    expect(evaluateCondition(ctx, { type: 'hegemony', value: true }, noScope)).toBe(true);
    for (const pick of ['rising', 'falling', 'newest', 'tense', 'pair', 'ally']) expect(holds(ctx, pick), pick).toBe(false);
    phase(ctx, a, 'rise');
    phase(ctx, b, 'fall');
    feel(ctx, mine, a, 95);
    feel(ctx, mine, b, -40);
    if (others.length > 2) feel(ctx, a, b, -40);
    curvaState(ctx.world).story.push({ date: ctx.world.date, kind: 'born', group: b.name });
    for (const pick of ['rising', 'falling', 'newest', 'tense', 'pair', 'ally']) expect(holds(ctx, pick), pick).toBe(true);
    ctx.setDate(addDays(ctx.world.date, cfg.keep.newGroupDays + 1));
    expect(holds(ctx, 'newest')).toBe(false);
  });

  it('who has just left our group does not ask us for a place, who has left another does', () => {
    const { ctx, mine, others } = setup();
    const [a, b] = others as [Group, Group];
    const story = curvaState(ctx.world).story;
    story.push({ date: ctx.world.date, kind: 'split', group: mine.name, other: a.name });
    expect(holds(ctx, 'newest')).toBe(false);
    story.push({ date: ctx.world.date, kind: 'split', group: a.name, other: b.name });
    expect(pickCurvaGroups(ctx.world, ctx.data, 'newest')).toEqual({ other: b.id });
  });

  it('a group without six people to spare does not send six of them', () => {
    const { ctx, others } = setup();
    const a = others[0]!;
    phase(ctx, a, 'fall');
    const def = realData().events.find((e) => e.id === 'curva-newcomers')!;
    const asked = def.conditions.find((c) => c.type === 'curvaGroup')!;
    const most = Math.max(...def.choices.flatMap((c) => c.effects.map((e) => (e.type === 'curvaPeople' ? e.delta : 0))));
    for (const [people, ok] of [[most - 1, false], [most, true]] as const) {
      a.baseMembers = people;
      expect(evaluateCondition(ctx, asked, noScope), String(people)).toBe(ok);
    }
  });

  it('effects move the group named by the texts, also days later and through chains', () => {
    const { ctx, mine, others } = setup();
    const [a, b] = others as [Group, Group];
    feel(ctx, a, b, -40);
    const scope = { ...noScope, groups: { other: a.id, third: b.id } };
    const respect = [mine, a, b].map((g) => g.stats.respect);
    applyEffects(ctx, [
      { type: 'groupRespect', delta: 1 },
      { type: 'groupRespect', group: 'other', delta: 2 },
      { type: 'groupRespect', group: 'third', delta: -3 },
      { type: 'curvaRelation', delta: 5, bond: 7 },
      { type: 'curvaRelation', between: 'pair', delta: 6 },
    ], scope);
    expect([mine, a, b].map((g, i) => +(g.stats.respect - respect[i]!).toFixed(1))).toEqual([1, 2, -3]);
    expect(between(ctx, mine, a)).toMatchObject({ value: 35, bond: 7 });
    expect(between(ctx, a, b).value).toBe(-34);
    a.baseMembers = 4;
    const size = mine.baseMembers;
    applyEffects(ctx, [{ type: 'curvaPeople', delta: 6 }], scope);
    expect([a.baseMembers, mine.baseMembers]).toEqual([0, size + 4]);
    applyEffects(ctx, [{ type: 'curvaPeople', delta: -3 }], scope);
    expect([a.baseMembers, mine.baseMembers]).toEqual([3, size + 1]);
    a.dissolvedOn = ctx.world.date;
    applyEffects(ctx, [{ type: 'curvaPeople', delta: 3 }, { type: 'groupRespect', group: 'other', delta: 9 }], scope);
    expect(a.baseMembers).toBe(3);
  });

  it('without the group (or its leader) the event is not eligible', () => {
    const { ctx, others, p } = setup([ROLE.groupLeader]);
    p.joinedOn = addDays(ctx.world.date, -3000);
    const def = eventDef(ctx.data, 'curva-new-group')!;
    expect(prepareEvent(ctx, def)).toBeNull();
    const g = others[0]!;
    curvaState(ctx.world).story.push({ date: ctx.world.date, kind: 'born', group: g.name });
    const scope = prepareEvent(ctx, def)!;
    expect(scope.groups).toEqual({ other: g.id });
    expect(peopleNamed(ctx.world, scope).map((x) => x.id)).toContain(groupLeaderId(g));
    removeRole(ctx.world, ctx.data, groupLeaderId(g)!, ROLE.groupLeader);
    expect(prepareEvent(ctx, def)).toBeNull();
  });
});

describe('the shipped events of the curva', () => {
  const i18n = i18next.createInstance();
  beforeAll(async () => {
    await i18n.init({
      resources,
      lng: 'it',
      interpolation: { prefix: '{', suffix: '}', escapeValue: false },
      missingInterpolationHandler: (_text: string, match: RegExpExecArray) => match[0],
    });
    registerFormatters(i18n);
  });

  /** A world where the event can happen, whatever it asks for. */
  function worldFor(id: string): TestContext {
    const roles: Record<string, string[]> = {
      'curva-challenge-rank': [],
      'curva-drums': [],
      'curva-dispute': [ROLE.groupLeader, ROLE.curvaSpokesperson],
      'curva-young-capo': [ROLE.groupLeader, ROLE.capoUltras],
    };
    const outside = id === 'curva-takeover' || id.startsWith('curva-common-vote');
    const { ctx, mine, others } = setup(roles[id] ?? [ROLE.groupLeader], { hegemon: !outside });
    const today = before(ctx, true, 0);
    const p = getProtagonist(ctx.world);
    // He goes to the match (morning events), or was at the hub today (evening ones).
    p.personalMoney = 1000;
    p.career.matchPlan[today.id] = true;
    if (id === 'curva-drums') p.career.hubVisits.lastOn = ctx.world.date;
    for (const g of others) g.stats.respect = mine.stats.respect;
    const [a, b] = others as [Group, Group];
    phase(ctx, a, id === 'curva-young-capo' ? 'rise' : 'fall');
    feel(ctx, a, b, -40);
    if (id === 'curva-drums') feel(ctx, mine, a, -40);
    curvaState(ctx.world).story.push({ date: ctx.world.date, kind: 'born', group: a.name });
    return ctx;
  }

  it.each(curvaLife.events.map((e) => e.id))('%s fires with every placeholder resolved, in both languages', (id) => {
    const ctx = worldFor(id);
    const { world } = ctx;
    const def = eventDef(ctx.data, id)!;
    const hegemon = world.groups[world.fanbases[US]!.hegemonGroupId!]!;
    const first = followedGroups(world).find((g) => g.id !== getProtagonist(world).groupId)!;
    const inherited: EffectScope = id.startsWith('curva-common-vote')
      ? { actors: { proposer: groupLeaderId(hegemon)! }, params: {}, groups: { other: hegemon.id } }
      : { actors: {}, params: {}, groups: { other: first.id } };
    const fired = def.phase === 'chain' ? fireChainedEvent(ctx, id, inherited, 0) : triggerEvent(ctx, id, { force: true });
    expect(fired).toBe(true);
    const scope = world.events.pending.findLast((d) => d.eventId === id)?.scope ?? prepareEvent(ctx, def, inherited)!;
    const texts = eventTextKeys(def).flatMap((key) => {
      const n = ctx.data.text.variants[key] ?? 0;
      return n === 0 ? [key] : Array.from({ length: n }, (_, i) => `${key}.v${i + 1}`);
    });
    expect(texts.length).toBeGreaterThan(2);
    for (const lng of ['it', 'en'])
      for (const key of texts) {
        const out = i18n.t(key, { ...scope.params, lng });
        expect(out, `${lng} ${key}`).not.toBe(key);
        expect(templateParams(out), `${lng} ${key}: ${out}`).toEqual([]);
        expect(out, `${lng} ${key}`).not.toMatch(/[{}]|undefined/);
      }
  });
});

describe('a played season', () => {
  it('is the same with the same seed and the same proposals, and the view is cheap', () => {
    const run = () => {
      const engine = GameEngine.newGame(5, real, {}, { followedClubId: US });
      const world = engine.world as World;
      const seen: string[] = [];
      for (let i = 0; i < 120; i++) {
        engine.advanceOneDay();
        for (const kind of COMMON_KINDS) seen.push(JSON.stringify(engine.dispatch({ type: 'proposeCommon', kind })));
      }
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) getCurvaLife(world, real);
      expect((performance.now() - t0) / 20).toBeLessThan(20);
      return { curva: world.curva, seen };
    };
    expect(run()).toEqual(run());
  });
});
