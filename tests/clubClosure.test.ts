/** The closed sector (M7, block 5): sanction -> announcement -> choice -> match without the curva -> served. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import type { GameEngine } from '@/core/engine';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { taskDefSchema, type TaskDef } from '@/data/schemas/tasks';
import { hasTextKey } from '@/data/textCatalog';
import { assignTask } from '@/sim/career/tasks';
import { openClosure } from '@/sim/club/closure';
import { sectorClosed } from '@/sim/club/sector';
import { getClubAffairs } from '@/sim/club/views';
import { stillOn } from '@/sim/curva/common';
import { applyEffect } from '@/sim/events/effects';
import { prepareEvent, resolveDecision } from '@/sim/events/engine';
import { closedFamilyKeys } from '@/sim/football/chronicle';
import { getMatchChronicle } from '@/sim/football/chronicleView';
import { chooseMatchNews } from '@/sim/football/matchNews';
import { findReport } from '@/sim/football/report';
import { getProtagonist } from '@/sim/members/people';
import { supportIndexForMatch } from '@/sim/support';
import { settleMatchday } from '@/sim/support/matchday';
import { planOf } from '@/sim/support/planBase';
import { getCurvaPanelView, getMatchdayPlanView } from '@/sim/support/views';
import { realData, type TestContext } from './helpers';
import { affairs, as, clubData, days, engineDays, engineOf, error, ourMatches, relation, send, setup, told, US, worldOf } from './clubHelpers';

const plain = clubData();
const cfg = plain.balance.club.closure;
const SANCTION = 'sanction-test';
const OUTSIDE_FLAG = ['club', 'outside'].join('.');
const DRAW = { home: 0, away: 0, aet: false, pens: null, winnerId: null };

/** The day a closure is announced, `before` days before our first home match. */
function closed(role: string, data: GameData = plain, before = 10) {
  const ctx = setup(data);
  const { p, group } = as(ctx, role);
  const match = ourMatches(ctx.world, true)[0]!;
  ctx.setDate(addDays(match.date, -before));
  openClosure(ctx, SANCTION, 1, false);
  return { ctx, p, group, match };
}

/** Plays the day of `match` in an engine built on the prepared world. */
function play(ctx: TestContext, matchId: string, date: string): GameEngine {
  const engine = engineOf(ctx);
  engineDays(engine, addDays(date, 1));
  expect(engine.world.matchReports.some((r) => r.matchId === matchId)).toBe(true);
  return engine;
}

describe('the sanction closes the sector', () => {
  it('for the next home match, and says which one', () => {
    const { ctx, match } = closed(ROLE.groupLeader);
    expect(affairs(ctx).closure).toMatchObject({ sanctionId: SANCTION, matchId: match.id, left: 1, choice: null });
    expect(sectorClosed(ctx.world, match)).toBe(true);
    expect(sectorClosed(ctx.world, ourMatches(ctx.world, true)[1]!)).toBe(false);
    expect(told(ctx)).toEqual(['closure.announced']);
    expect(getClubAffairs(ctx.world, plain).closure).toMatchObject({ left: 1, choice: null, yours: true, match: { id: match.id } });
    openClosure(ctx, 'another', 2, false);
    expect(affairs(ctx).closure!.left).toBe(3);
  });

  it('comes from the settlement of a match; repeat offenders are closed after enough fines', () => {
    const { fines } = plain.balance.matchday.sanctions.repeat;
    const run = (previous: number, chance: number) => {
      const data = clubData((d) => {
        d.balance.matchday.sanctions.repeat.chance = chance;
        d.balance.matchday.sanctions.closureRisk = 1;
        d.balance.matchday.sanctions.closureChance = 0;
        d.balance.matchday.protests.silence.sanctionRisk = 1;
      });
      const ctx = setup(data);
      as(ctx, ROLE.groupLeader);
      const match = ourMatches(ctx.world, true)[0]!;
      ctx.setDate(match.date);
      const club = ctx.world.clubs[US]!;
      for (let i = 0; i < previous; i++)
        club.sanctions.push({ id: `f${i}`, date: addDays(match.date, -20 + i), kind: 'fine', amount: 1000, matches: 0 });
      match.result = { ...DRAW };
      const plan = planOf(ctx.world, match.id);
      plan.protest = 'silence';
      plan.prematch = { choreography: null, banners: [], delayed: false, setlist: [], carried: [] };
      settleMatchday(ctx, match.id);
      return { kind: club.sanctions.at(-1)!.kind, ctx };
    };
    expect(run(fines, 0).kind).toBe('fine');
    expect(run(fines - 1, 1).kind).toBe('fine');
    const repeat = run(fines, 1);
    expect(repeat.kind).toBe('sectorClosure');
    expect(told(repeat.ctx)).toContain('closure.repeat');
    expect(told(repeat.ctx)).not.toContain('closure.announced');
    expect(affairs(repeat.ctx).closure!.matchId).toBe(ourMatches(repeat.ctx.world, true)[1]!.id);
  });
});

describe('the leader decides', () => {
  it('the protagonist: asked leadDays before, can change his mind until the day before', () => {
    const { ctx, match } = closed(ROLE.groupLeader);
    days(ctx, 10 - cfg.leadDays - 1);
    expect(ctx.world.events.pending).toHaveLength(0);
    days(ctx, 1);
    const [decision] = ctx.world.events.pending;
    expect(decision).toMatchObject({ eventId: 'club-closure-leader', expiresOn: addDays(match.date, -1) });
    resolveDecision(ctx, decision!.messageId, 'outside');
    expect(affairs(ctx).closure).toMatchObject({ choice: 'outside', attends: true });
    expect(send(ctx, 'chooseClosure', { choice: 'home' })).toEqual({ ok: true });
    expect(affairs(ctx).closure!.choice).toBe('home');
    ctx.setDate(match.date);
    expect(send(ctx, 'chooseClosure', { choice: 'outside' })).toEqual(error('closureLate'));
    applyEffect(ctx, { type: 'closureChoice', choice: 'outside' }, { actors: {}, params: {} });
    expect(affairs(ctx).closure!.choice).toBe('home');
  });

  it('his command answers the decision still waiting', () => {
    const { ctx } = closed(ROLE.groupLeader, plain, cfg.leadDays + 1);
    days(ctx, 1);
    expect(ctx.world.events.pending).toHaveLength(1);
    send(ctx, 'chooseClosure', { choice: 'outside' });
    expect(ctx.world.events.pending).toHaveLength(0);
    expect(ctx.world.inbox.filter((m) => m.kind === 'decision').every((m) => m.resolved)).toBe(true);
    expect(affairs(ctx).closure!.choice).toBe('outside');
  });

  it('nobody answers: they stay home. Who does not lead cannot choose', () => {
    const { ctx, match } = closed(ROLE.groupLeader);
    ctx.setDate(addDays(match.date, -1));
    days(ctx, 1);
    expect(affairs(ctx).closure!.choice).toBe('home');
    expect(send(closed('card-holder').ctx, 'chooseClosure', { choice: 'home' })).toEqual(error('leaderOnly'));
    const none = setup(plain);
    as(none, ROLE.groupLeader);
    expect(send(none, 'chooseClosure', { choice: 'home' })).toEqual(error('noClosure'));
  });

  it('an NPC leader: outside asks the members, home tells them', () => {
    const outside = closed('card-holder', clubData((d) => void (d.balance.club.closure.npcOutside = 1)), cfg.leadDays + 1);
    days(outside.ctx, 1);
    expect(affairs(outside.ctx).closure!.choice).toBe('outside');
    const [decision] = outside.ctx.world.events.pending;
    expect(decision!.eventId).toBe('club-closure-member');
    resolveDecision(outside.ctx, decision!.messageId, 'go');
    expect(affairs(outside.ctx).closure!.attends).toBe(true);
    const home = closed('card-holder', clubData((d) => void (d.balance.club.closure.npcOutside = 0)), cfg.leadDays + 1);
    days(home.ctx, 1);
    expect(affairs(home.ctx).closure!.choice).toBe('home');
    expect(told(home.ctx).at(-1)).toBe('closure.leaderHome');
  });
});

describe('the match without the curva', () => {
  it('support index: a silent stadium, a bit more with voices from outside, the other side unchanged', () => {
    const { ctx, match } = closed(ROLE.groupLeader);
    const index = () => supportIndexForMatch(ctx.world, plain, match);
    const home = index();
    expect(home.home).toBe(cfg.stadium);
    affairs(ctx).closure!.choice = 'outside';
    const outside = index();
    expect(outside.home).toBeGreaterThan(cfg.stadium);
    affairs(ctx).closure = null;
    const open = index();
    expect(outside.home).toBeLessThan(open.home);
    expect(home.away).toBe(open.away);
  });

  it('the plan has no effect and nothing is paid; panel, attendance and settlement say it', () => {
    const { ctx, p, group, match } = closed(ROLE.groupLeader, plain, 2);
    group.treasury = 50_000;
    Object.assign(planOf(ctx.world, match.id), {
      choreographyId: 'scarf-wall',
      choreographySetOn: ctx.world.date,
      protest: 'walkout',
      chantSetlist: ['never-alone'],
      banners: [{ id: 'b1', kind: 'group', text: null, topic: null }],
    });
    const planView = getMatchdayPlanView(ctx.world, plain, match.id);
    expect(planView.lockedReason).toBe('sectorClosed');
    expect(planView.it).toEqual({ base: cfg.stadium, planned: cfg.stadium });
    expect(send(ctx, 'updateMatchdayPlan', { matchId: match.id, patch: { protest: null } }).ok).toBe(false);
    send(ctx, 'chooseClosure', { choice: 'outside' });
    p.career.seasonTicketSeason = null;
    p.career.matchPlan[match.id] = true;
    p.personalMoney = 500;
    const { treasury } = group;
    const others = Object.values(ctx.world.groups).filter((g) => g.id !== group.id && ctx.world.fanbases[US]!.groupIds.includes(g.id));
    const before = { respect: group.stats.respect, others: others.map((g) => g.stats.respect) };
    const attendance = { ...p.attendance.season };
    const curva = p.career.curvaMatchesSeason;
    const knowledge = ctx.world.chantKnowledge['never-alone'];

    const engine = engineOf(ctx);
    const w = worldOf(engine);
    engineDays(engine, match.date);
    expect(w.flags[OUTSIDE_FLAG]).toBe(1);
    expect(engine.dispatch({ type: 'startLiveMatch', matchId: match.id })).toEqual({ ok: true });
    expect(w.liveMatch!.panel).toBeUndefined();
    expect(w.liveMatch!.curvaOut).toBe('outside');
    expect(getCurvaPanelView(w, plain)).toMatchObject({ available: false, closed: true });
    expect(engine.dispatch({ type: 'finishLiveMatch' })).toEqual({ ok: true });
    // Still closed for who reads it in the evening.
    expect(sectorClosed(w, match)).toBe(true);
    engine.advanceOneDay();

    const ours = w.groups[group.id]!;
    const plan = w.matchdayPlans[match.id]!;
    expect(plan.settled).toBe(true);
    expect(plan.prematch).toMatchObject({ choreography: null, delayed: false, setlist: [], carried: [], closed: 'outside' });
    expect(plan.prematch!.banners.every((b) => !b.shown)).toBe(true);
    expect(ours.treasury).toBe(treasury);
    expect(w.chantKnowledge['never-alone']).toBe(knowledge);
    expect(ours.stats.respect).toBeCloseTo(before.respect + cfg.outside.respect, 1);
    others.forEach((g, i) => expect(w.groups[g.id]!.stats.respect).toBeCloseTo(before.others[i]! + cfg.outside.respect, 1));
    const me = getProtagonist(w);
    expect(me.personalMoney).toBe(500);
    expect(me.attendance.season).toEqual(attendance);
    expect(me.career.curvaMatchesSeason).toBe(curva + 1);
    expect(me.career.lastMatch).toMatchObject({ matchId: match.id, attended: false });
    expect(findReport(w, match.id)!.curvaOut).toBe('outside');
    expect(w.clubAffairs!.closure).toBeNull();
    expect(w.flags[OUTSIDE_FLAG]).toBeUndefined();
    expect(told(engine)).toContain('closure.after.outside');
    expect(w.news.some((n) => n.titleKey.includes('clubLife.outside'))).toBe(true);
    // The next day the plan still knows the curva was out: nothing decided for it binds anybody.
    expect(sectorClosed(w, match)).toBe(true);
    const decided = { matchId: match.id, kind: 'protest', groupId: group.id, joined: [group.id] };
    expect(stillOn(w, engine.data, decided as unknown as Parameters<typeof stillOn>[2])).toBe(false);
  });

  it('who stays home is told, who stands in another sector goes in as usual', () => {
    const run = (stand: string) => {
      const { ctx, p, match } = closed(ROLE.groupLeader, plain, 1);
      p.career.matchPlan[match.id] = true;
      p.career.standPosition = stand;
      p.personalMoney = 500;
      const engine = play(ctx, match.id, match.date);
      return { engine, me: getProtagonist(worldOf(engine)) };
    };
    const curva = run('curva-core');
    expect(curva.me.personalMoney).toBe(500);
    expect(curva.me.career.lastMatch!.attended).toBe(false);
    expect(told(curva.engine)).toContain('closure.after.home');
    const seat = run('other-sector');
    expect(seat.me.personalMoney).toBeLessThan(500);
    expect(seat.me.career.lastMatch!.attended).toBe(true);
    expect(seat.me.attendance.season.home).toBe(1);
  });

  it('a protagonist outside every group is told that the curva was closed', () => {
    const ctx = setup(plain);
    const p = getProtagonist(ctx.world);
    p.career.affiliatedGroupId = null;
    p.career.standPosition = 'curva-side';
    const match = ourMatches(ctx.world, true)[0]!;
    p.career.matchPlan[match.id] = true;
    ctx.setDate(addDays(match.date, -1));
    openClosure(ctx, SANCTION, 1, false);
    const engine = play(ctx, match.id, match.date);
    expect(told(engine)).toContain('closure.missed');
    expect(told(engine).some((n) => n.startsWith('closure.after'))).toBe(false);
  });

  it('events and tasks of the stand stay out of that day', () => {
    const event = (id: string, conditions: unknown[]) =>
      eventDefSchema.parse({ id, phase: 'morning', conditions, choices: [{ id: 'ok', effects: [] }] }) as EventDef;
    const defs = [
      event('test-stand', [{ type: 'matchday', value: true }]),
      event('test-played', [{ type: 'flag', key: 'mday.played', set: true }]),
      event('test-gates', [{ type: 'matchday', value: true }, { type: 'sectorClosed', value: true }]),
      event('test-no-stand', [{ type: 'not', condition: { type: 'matchday', value: false } }]),
      event('test-any-day', [{ type: 'sectorClosed', value: true }]),
    ];
    const task = taskDefSchema.parse({
      id: 'test-stand-task',
      weight: 1,
      minLevel: 0,
      maxLevel: 5,
      assigner: 'leader',
      durationDays: { min: 1, max: 9 },
      dueBeforeMatch: 0,
      approaches: [{ id: 'do', check: { attributes: ['voice'], difficulty: 5 }, success: [], failure: [], cost: 10 }],
    }) as TaskDef;
    const data = clubData((d) => {
      d.events.push(...defs);
      d.tasks = [task];
    });
    const { ctx, p, match } = closed('card-holder', data, 5);
    p.personalMoney = 100;
    expect(assignTask(ctx, task.id)).toBeNull();
    affairs(ctx).closure!.matchId = null;
    const open = assignTask(ctx, task.id)!;
    expect(open.dueOn).toBe(match.date);
    expect(send(ctx, 'chooseTaskApproach', { taskId: open.id, approachId: 'do' })).toEqual({ ok: true });
    const stats = { ...p.career.taskStats };
    days(ctx, 1);
    expect(affairs(ctx).closure!.matchId).toBe(match.id);
    expect(p.career.tasks).toEqual([]);
    expect(p.career.taskStats).toEqual(stats);
    expect(p.personalMoney).toBe(100);

    ctx.setDate(match.date);
    ctx.world.flags['mday.played'] = 1;
    const fires = defs.filter((d) => prepareEvent(ctx, d) !== null).map((d) => d.id);
    expect(fires).toEqual(['test-gates', 'test-no-stand', 'test-any-day']);
  });

  it('is carried across the summer, one match at a time', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    ctx.setDate(`${ctx.world.season + 1}-06-20`);
    for (const m of ourMatches(ctx.world)) m.result ??= { ...DRAW };
    openClosure(ctx, SANCTION, 2, false);
    expect(affairs(ctx).closure).toMatchObject({ matchId: null, left: 2 });
    expect(told(ctx)).toEqual(['closure.noMatch']);
    expect(getClubAffairs(ctx.world, plain).closure).toMatchObject({ match: null, left: 2 });
    const engine = engineOf(ctx);
    engineDays(engine, `${ctx.world.season + 1}-07-02`);
    const w = worldOf(engine);
    const first = ourMatches(w, true)[0]!;
    expect(w.clubAffairs!.closure).toMatchObject({ matchId: first.id, left: 2 });
    expect(told(engine)).toContain('closure.announced');
    engineDays(engine, addDays(first.date, 1));
    const next = w.clubAffairs!.closure!;
    expect(next.left).toBe(1);
    expect(ourMatches(w, true).some((m) => m.id === next.matchId && m.date > first.date)).toBe(true);
  }, 120_000);
});

describe('how the match is told', () => {
  it('the closed families exist, and no line of the curva comes from inside', () => {
    const data = realData();
    for (const key of closedFamilyKeys(data.balance.chronicle)) expect(hasTextKey(data.text, key), key).toBe(true);
    for (const choice of ['outside', 'home'] as const) {
      const { ctx, match } = closed(ROLE.groupLeader, plain, 2);
      send(ctx, 'chooseClosure', { choice });
      const engine = play(ctx, match.id, match.date);
      const keys = getMatchChronicle(engine.world, plain, match.id)!.lines.map((l) => l.key);
      expect(keys.some((k) => /curva\.(ownChant|silence|steward)|curvaAction|curvaIncident|fallback/i.test(k))).toBe(false);
      expect(keys.some((k) => k.startsWith('chronicle.closed.'))).toBe(true);
      if (choice === 'home') expect(keys.some((k) => k.includes('curva.outside'))).toBe(false);
    }
  });

  it('the result news never speak of the support', () => {
    const { news } = plain.balance.chronicle;
    const facts = {
      ownGoals: 0,
      rivalGoals: 1,
      isCup: false,
      isCupFinal: false,
      advanced: false,
      derby: false,
      maxLead: 0,
      maxDeficit: 1,
      lateTurn: null,
      ownRed: false,
      supportOwn: 10,
      supportRival: 40,
    };
    expect(chooseMatchNews(facts, news)).toBe('supportFlat');
    expect(chooseMatchNews({ ...facts, curvaOut: true }, news)).toBe('loss');
  });
});

describe('the club afterwards', () => {
  it('likes a quiet curva more than one at the gates', () => {
    const after = (choice: 'outside' | 'home') => {
      const { ctx, group, match } = closed(ROLE.groupLeader, plain, 2);
      send(ctx, 'chooseClosure', { choice });
      return relation({ world: worldOf(play(ctx, match.id, match.date)) }, group);
    };
    expect(after('home')).toBeCloseTo(after('outside') + cfg.home.relation - cfg.outside.relation, 5);
  });
});
