import { describe, expect, it } from 'vitest';
import { recordTask, stakesOf, weigh } from '@/sim/career/trust';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { createWorld, type World } from '@/core/world';
import { CAREER_COMMAND_HANDLERS } from '@/sim/career/commands';
import { refreshLadder } from '@/sim/career/level0';
import {
  applicationBlockers,
  candidacyScore,
  evaluateApplications,
  grantProtagonistRole,
  grantWithNotice,
} from '@/sim/career/promotion';
import { memberLevel, officeLeftFor } from '@/sim/career/roles';
import { validateProtagonistSetup } from '@/sim/career/setup';
import { careerSystem } from '@/sim/career/system';
import {
  assignTask,
  chooseTaskApproach,
  declineTask,
  maybeAssignTask,
  resolveDueTasks,
} from '@/sim/career/tasks';
import { countAbsence, processMonthlyJob } from '@/sim/career/job';
import { getCareerOptions, getMatchPlans } from '@/sim/career/views';
import { affiliatedGroup } from '@/sim/events/context';
import { footballSystem } from '@/sim/football/system';
import { groupLeaderId, supervisorFor } from '@/sim/group/queries';
import { practice } from '@/sim/members/growth';
import { getProtagonist } from '@/sim/members/people';
import { getRelation, setRelation } from '@/sim/members/relations';
import { dataWith, dataWithContent, realData, testContext, type TestContext } from './helpers';

function setAll(ctx: TestContext, keys: string[], value: number): void {
  const p = getProtagonist(ctx.world);
  for (const k of keys) (p.attributes as Record<string, number>)[k] = value;
}

describe('new game: protagonist and minimal group', () => {
  it('creates a default protagonist and the followed club group', () => {
    const data = realData();
    const w = createWorld(1, data);
    const p = getProtagonist(w);
    expect(p.roles).toEqual(['occasional-fan']);
    expect(memberLevel(data, p)).toBe(0);
    expect(p.groupId).toBeNull();
    const group = affiliatedGroup(w);
    const sizes = data.balance.group.generation.followed.hegemonMembers;
    expect(group?.memberIds.length).toBeGreaterThanOrEqual(sizes.min);
    expect(group?.memberIds.length).toBeLessThanOrEqual(sizes.max);
    expect(group?.clubId).toBe(w.followedClubId);
    expect(groupLeaderId(group!)).not.toBeNull();
    for (const id of group!.memberIds) expect(getRelation(w, p.id, id)).toBe(getRelation(w, id, p.id));
    expect(createWorld(1, data).members).toEqual(w.members);
  });

  it('applies and validates the setup', () => {
    const data = realData();
    const setup = {
      firstName: 'Anna',
      lastName: 'Neri',
      gender: 'f' as const,
      age: 30,
      occupation: 'worker',
      residence: { neighbourhood: 'Testaccio' },
      ideology: { axis: 'left' as const, intensity: 40 },
    };
    expect(validateProtagonistSetup(data, setup, 'lazium')).toBeNull();
    const p = getProtagonist(createWorld(2, data, { followedClubId: 'lazium', protagonist: setup }));
    expect(p).toMatchObject({ firstName: 'Anna', gender: 'f', age: 30, ideology: setup.ideology });
    expect(p.residence.neighbourhood).toBe('Testaccio');
    expect(p.job.kind).toBe('worker');
    const range = data.balance.career.occupations.worker!.salary;
    expect(p.job.monthlySalary).toBeGreaterThanOrEqual(range.min - 10);
    expect(validateProtagonistSetup(data, { age: 10 })).toBe('error.career.invalidAge');
    expect(validateProtagonistSetup(data, { occupation: 'astronaut' })).toBe(
      'error.career.unknownOccupation',
    );
    expect(validateProtagonistSetup(data, { occupation: 'student', age: 45 })).toBe(
      'error.career.occupationAge',
    );
    expect(validateProtagonistSetup(data, { gender: 'x' })).toBe('error.career.invalidSetup');
  });
});

describe('level 0', () => {
  it('season ticket, stand position and hub visits as commands', () => {
    const engine = GameEngine.newGame(1, realData(), { systems: [careerSystem] });
    const p = getProtagonist(engine.world as World);
    p.personalMoney = 1000;
    expect(engine.dispatch({ type: 'buySeasonTicket' })).toEqual({ ok: true });
    expect(p.roles).toEqual(['season-ticket-holder']);
    expect(p.personalMoney).toBe(1000 - 380);
    expect(engine.dispatch({ type: 'buySeasonTicket' })).toMatchObject({
      errorKey: 'error.career.seasonTicketOwned',
    });
    expect(engine.dispatch({ type: 'setStandPosition', position: 'curva-core' })).toEqual({ ok: true });
    expect(engine.dispatch({ type: 'setStandPosition', position: 'roof' })).toMatchObject({ ok: false });
    expect(engine.dispatch({ type: 'visitHub' })).toEqual({ ok: true });
    expect(engine.dispatch({ type: 'visitHub' })).toMatchObject({ errorKey: 'error.career.hubVisited' });
    expect(p.career.hubVisits.career).toBe(1);
  });

  it('the ladder raises the role: curva fan, then sympathizer', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    p.career.curvaMatchesSeason = 3;
    expect(refreshLadder(ctx)).toBe(true);
    expect(p.roles).toEqual(['curva-fan']);
    p.career.hubVisits.career = 4;
    setRelation(ctx.world, p.id, affiliatedGroup(ctx.world)!.memberIds[0] as string, 30);
    refreshLadder(ctx);
    expect(p.roles).toEqual(['sympathizer']);
    expect(p.career.roleHistory.map((s) => [s.roleId, s.to !== null])).toEqual([
      ['occasional-fan', true],
      ['curva-fan', true],
      ['sympathizer', false],
    ]);
  });

  it('plans and attends a followed-club match', () => {
    const engine = GameEngine.newGame(3, realData(), { systems: [footballSystem, careerSystem] });
    const w = engine.world as World;
    const p = getProtagonist(w);
    p.personalMoney = 5000;
    const next = getMatchPlans(w, engine.data, 1)[0];
    expect(next?.attend).toBe(false);
    expect(engine.dispatch({ type: 'planMatch', matchId: 'nope', attend: true })).toMatchObject({
      ok: false,
    });
    expect(engine.dispatch({ type: 'planMatch', matchId: next!.matchId, attend: true })).toEqual({
      ok: true,
    });
    while (w.date <= next!.date) engine.advanceOneDay();
    expect(p.attendance.career).toBe(1);
    expect(p.career.lastMatch?.matchId).toBe(next!.matchId);
    expect(p.career.matchPlan[next!.matchId]).toBeUndefined();
    expect(next!.cost).toBeGreaterThan(0);
  });
});

describe('candidacy and promotion', () => {
  it('computes the sez. 9.2 score from the balance weights', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const group = affiliatedGroup(ctx.world)!;
    const decider = supervisorFor(ctx.data, group, 'card-holder', [p.id]);
    p.status.respect = 40;
    setAll(ctx, ['loyalty', 'passion'], 12);
    setRelation(ctx.world, p.id, decider!, 20);
    p.attendance.season = { home: 5, away: 0 };
    const w = ctx.data.balance.career.candidacy;
    const expected =
      w.weights.respect * 40 +
      w.weights.attributes * 60 +
      w.weights.relation * 60 +
      w.weights.attendance * (5 / w.attendanceCap) * 100;
    expect(candidacyScore(ctx.world, ctx.data, p.id, 'card-holder', decider).total).toBeCloseTo(expected, 0);
  });

  it('applies for membership, is judged at week end and joins the group', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    expect(applicationBlockers(ctx.world, ctx.data, 'card-holder')).toContain('requiresRole');
    // M3: every non-automatic role up to level 5 can be applied for; level 0 roles never.
    expect(applicationBlockers(ctx.world, ctx.data, 'curva-fan')).toContain('notApplicable');
    expect(applicationBlockers(ctx.world, ctx.data, 'treasurer')).not.toContain('notApplicable');
    grantProtagonistRole(ctx, 'sympathizer', 'ladder');
    expect(applicationBlockers(ctx.world, ctx.data, 'card-holder')).toEqual([]);
    p.status.respect = 80;
    setAll(ctx, ['loyalty', 'passion'], 20);
    const group = affiliatedGroup(ctx.world)!;
    setRelation(ctx.world, p.id, supervisorFor(ctx.data, group, 'card-holder', [p.id])!, 100);
    expect(
      CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'card-holder' }),
    ).toEqual({ ok: true });
    expect(
      CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'card-holder' }),
    ).toMatchObject({
      errorKey: 'error.career.pending',
    });
    const money = p.personalMoney;
    ctx.setDate(addDays(ctx.world.date, 7));
    evaluateApplications(ctx);
    expect(p.roles).toEqual(['card-holder']);
    expect(p.groupId).toBe(group.id);
    expect(group.memberIds).toContain(p.id);
    expect(group.roles['card-holder']).toContain(p.id);
    expect(p.personalMoney).toBe(money - 30);
    expect(ctx.world.inbox.at(-1)?.bodyKey).toBe('inbox.career.roleGranted.body');
  });

  it('a weak application is rejected and blocked by the cooldown', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'sympathizer', 'ladder');
    p.status.respect = 0;
    setAll(ctx, ['loyalty', 'passion'], 1);
    const group = affiliatedGroup(ctx.world)!;
    for (const id of group.memberIds) setRelation(ctx.world, p.id, id, -100);
    CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'card-holder' });
    ctx.setDate(addDays(ctx.world.date, 7));
    evaluateApplications(ctx);
    expect(p.roles).toEqual(['sympathizer']);
    expect(ctx.world.inbox.at(-1)?.bodyKey).toBe('inbox.career.applicationRejected.body.score');
    expect(applicationBlockers(ctx.world, ctx.data, 'card-holder')).toContain('cooldown');
  });

  it('a stronger NPC competitor takes a limited role', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    const group = affiliatedGroup(ctx.world)!;
    const decider = supervisorFor(ctx.data, group, 'flag-waver', [p.id])!;
    const rivalId = group.roles['card-holder']!.find((id) => id !== p.id)!;
    const rival = ctx.world.members[rivalId]!;
    rival.status.respect = 100;
    rival.attributes.flagWaving = 20;
    rival.attributes.stamina = 20;
    setRelation(ctx.world, rivalId, decider, 100);
    p.status.respect = 50;
    setAll(ctx, ['flagWaving', 'stamina'], 14);
    setRelation(ctx.world, p.id, decider, 0);
    expect(CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'flag-waver' })).toEqual(
      { ok: true },
    );
    ctx.setDate(addDays(ctx.world.date, 7));
    evaluateApplications(ctx);
    expect(p.roles).toEqual(['card-holder']);
    expect(rival.roles).toEqual(['flag-waver']);
    expect(group.roles['flag-waver']).toContain(rivalId);
    expect(ctx.world.inbox.at(-1)?.bodyKey).toBe('inbox.career.applicationRejected.body.outscored');
  });

  it('two offices at most: a third one takes the place of the lower, base roles stay implied', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    grantProtagonistRole(ctx, 'drummer');
    expect(p.roles).toEqual(['drummer']);
    grantProtagonistRole(ctx, 'photographer');
    expect(p.roles).toEqual(['photographer', 'drummer']);
    grantProtagonistRole(ctx, 'active-member');
    expect(p.roles).toEqual(['photographer', 'drummer']);
    expect(applicationBlockers(ctx.world, ctx.data, 'card-holder')).toContain('alreadyHeld');
    p.status.respect = 50;
    expect(applicationBlockers(ctx.world, ctx.data, 'flag-waver')).toEqual([]);
    expect(officeLeftFor(ctx.data, p, 'flag-waver')).toBe('drummer');
    expect(CAREER_COMMAND_HANDLERS.resignRole(ctx, { type: 'resignRole', roleId: 'drummer' })).toEqual({
      ok: true,
    });
    expect(officeLeftFor(ctx.data, p, 'flag-waver')).toBeNull();
    CAREER_COMMAND_HANDLERS.resignRole(ctx, { type: 'resignRole', roleId: 'photographer' });
    expect(p.roles).toEqual(['card-holder']);
    expect(
      CAREER_COMMAND_HANDLERS.resignRole(ctx, { type: 'resignRole', roleId: 'card-holder' }),
    ).toMatchObject({ ok: false });
  });

  /** In the group for years, with these offices one after the other. */
  function inOffice(...roles: string[]) {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    for (const r of roles) grantProtagonistRole(ctx, r);
    p.joinedOn = '2010-01-01';
    p.status.respect = 100;
    p.personalMoney = 1000;
    return { ctx, p, blockers: (r: string) => applicationBlockers(ctx.world, ctx.data, r) };
  }

  it('the higher office is the main one, whatever order they came in', () => {
    const { ctx, p } = inOffice('treasurer', 'drummer');
    expect(p.roles).toEqual(['treasurer', 'drummer']);
    // A game begun before the rule: put right the first day.
    p.roles = ['drummer', 'treasurer'];
    careerSystem.onDayStart!(ctx);
    expect(p.roles).toEqual(['treasurer', 'drummer']);
  });

  it('nobody applies downwards, on the same level he can change branch', () => {
    expect(inOffice('treasurer').blockers('drummer')).toContain('below');
    expect(inOffice('treasurer').blockers('merchandising')).toContain('below');
    expect(inOffice('choreo-officer').blockers('security-team')).not.toContain('below');
    // The only step that leads to what he is already, on the same level.
    expect(inOffice('vice-leader').blockers('board-member')).toContain('below');
    expect(inOffice('chief-chant-leader').blockers('board-member')).not.toContain('below');
    // Whoever speaks for the curva can still lead his group.
    expect(inOffice('curva-spokesperson').blockers('group-leader')).not.toContain('below');
    // The reference of the whole curva would lose his place for the one that leads to it.
    expect(inOffice('capo-ultras', 'group-leader').blockers('curva-spokesperson')).toContain('below');
    // The card and the active membership are not offices: they are what comes before.
    expect(inOffice('drummer').blockers('active-member')).toEqual(['alreadyHeld']);
  });

  it('an office held in the past opens the next ones, a step of every member does not', () => {
    const { ctx, p, blockers } = inOffice('choreo-officer');
    expect(blockers('choreo-head')).not.toContain('requiresRole');
    CAREER_COMMAND_HANDLERS.resignRole(ctx, { type: 'resignRole', roleId: 'choreo-officer' });
    expect(p.roles).toEqual(['card-holder']);
    expect(blockers('choreo-head')).not.toContain('requiresRole');
    expect(blockers('treasurer')).toContain('requiresRole');
    // Active member once, now with the card alone.
    p.career.roleHistory.push({ roleId: 'active-member', from: '2020-01-01', to: '2021-01-01' });
    expect(blockers('trip-organizer')).toContain('requiresRole');
    const options = getCareerOptions(ctx.world, ctx.data).roles;
    expect(options.filter((r) => r.past).map((r) => r.roleId)).toEqual(['choreo-officer']);
  });

  it('the offices of the whole curva ask for what he is today, as the confirmation of June does', () => {
    const led = inOffice('group-leader');
    expect(led.blockers('capo-ultras')).toEqual([]);
    expect(led.blockers('curva-spokesperson')).toEqual([]);
    CAREER_COMMAND_HANDLERS.resignRole(led.ctx, { type: 'resignRole', roleId: 'group-leader' });
    expect(led.blockers('capo-ultras')).toContain('requiresRole');
    expect(led.blockers('curva-spokesperson')).toContain('requiresRole');
    // Who still speaks for the curva can go for the top, without a group to lead.
    const voice = inOffice('group-leader', 'curva-spokesperson');
    CAREER_COMMAND_HANDLERS.resignRole(voice.ctx, { type: 'resignRole', roleId: 'group-leader' });
    expect(voice.p.roles).toEqual(['curva-spokesperson']);
    expect(voice.blockers('capo-ultras')).toEqual([]);
  });

  it('winning a third office leaves the lower one, and the message says which', () => {
    const { ctx, p } = inOffice('drummer', 'choreo-officer');
    expect(getCareerOptions(ctx.world, ctx.data).roles.find((r) => r.roleId === 'choreo-head')!.leaves).toBe('drummer');
    grantWithNotice(ctx, 'choreo-head', 'X');
    expect(p.roles).toEqual(['choreo-head', 'choreo-officer']);
    expect(ctx.world.inbox.at(-1)).toMatchObject({ bodyKey: 'inbox.career.roleGranted.bodyLeft', params: { left: 'drummer' } });
    expect(p.career.roleHistory.find((s) => s.roleId === 'drummer')!.to).toBe(ctx.world.date);
  });

  it('nobody loses the lead of the group for an office of the curva', () => {
    const { p, ctx } = inOffice('group-leader', 'curva-spokesperson');
    expect([...p.roles].sort()).toEqual(['curva-spokesperson', 'group-leader']);
    grantProtagonistRole(ctx, 'capo-ultras');
    expect(p.roles).toEqual(['capo-ultras', 'group-leader']);
  });

  it('a candidacy overtaken by a higher office is dropped', () => {
    const { ctx, p } = inOffice('choreo-officer');
    p.career.applications.push({ roleId: 'security-team', appliedOn: ctx.world.date });
    grantProtagonistRole(ctx, 'choreo-head');
    expect(p.career.applications).toEqual([]);
  });
});

describe('tasks', () => {
  const task = {
    id: 't1',
    maxLevel: 0,
    assigner: 'contact',
    durationDays: { min: 2, max: 2 },
    approaches: [
      {
        id: 'easy',
        check: { attributes: ['passion'], difficulty: 1, modifier: 30 },
        practice: { voice: 1000 },
        success: [{ type: 'flag', key: 'ok', op: 'set' }],
        failure: [{ type: 'flag', key: 'ko', op: 'set' }],
      },
      { id: 'pricey', cost: 99999, check: { attributes: ['passion'], difficulty: 1 } },
    ],
  };

  it('assign -> agenda deadline + inbox -> approach -> resolution with growth', () => {
    const ctx = testContext(dataWithContent([], [task]));
    const p = getProtagonist(ctx.world);
    const t = assignTask(ctx, 't1');
    expect(t).not.toBeNull();
    expect(ctx.world.agenda.find((e) => e.refId === t!.id)).toMatchObject({
      kind: 'deadline',
      date: '2026-07-03',
    });
    expect(ctx.world.inbox.find((m) => m.refId === t!.id)?.kind).toBe('task');
    expect(t!.assignedBy).not.toBeNull();
    expect(assignTask(ctx, 't1')).toBeNull(); // already active
    expect(chooseTaskApproach(ctx, t!.id, 'pricey')).toMatchObject({ errorKey: 'error.career.money' });
    expect(chooseTaskApproach(ctx, t!.id, 'easy')).toEqual({ ok: true });
    expect(chooseTaskApproach(ctx, t!.id, 'easy')).toMatchObject({ errorKey: 'error.career.approachChosen' });
    const voice = p.attributes.voice;
    ctx.setDate('2026-07-02');
    resolveDueTasks(ctx);
    expect(p.career.tasks).toHaveLength(1);
    ctx.setDate('2026-07-03');
    resolveDueTasks(ctx);
    expect(p.career.tasks).toHaveLength(0);
    expect(ctx.world.flags.ok).toBe(1);
    expect(p.career.taskStats.completed).toBe(1);
    expect(p.career.taskHistory.at(-1)).toMatchObject({ taskId: 't1', outcome: 'success' });
    expect(p.attributes.voice).toBeGreaterThan(voice);
    expect(ctx.world.agenda.some((e) => e.refId === t!.id)).toBe(false);
    expect(ctx.world.inbox.at(-1)?.titleKey).toBe('task.t1.success.title');
  });

  it('ignored and declined tasks cost respect and relation', () => {
    const ctx = testContext(dataWithContent([], [task]));
    const p = getProtagonist(ctx.world);
    p.status.respect = 20;
    const t = assignTask(ctx, 't1')!;
    const rel = getRelation(ctx.world, p.id, t.assignedBy!);
    ctx.setDate(t.dueOn);
    resolveDueTasks(ctx);
    const pen = ctx.data.balance.career.tasks.ignoredPenalty;
    expect(p.status.respect).toBe(20 + pen.respect);
    expect(getRelation(ctx.world, p.id, t.assignedBy!)).toBe(rel + pen.relation);
    expect(ctx.world.inbox.find((m) => m.titleKey === 'task.common.ignored.title')).toBeDefined();
    const t2 = assignTask(ctx, 't1', { force: true })!;
    expect(declineTask(ctx, t2.id)).toEqual({ ok: true });
    expect(p.career.taskHistory.map((h) => h.outcome)).toEqual(['ignored', 'declined']);
  });

  it('daily random assignment picks eligible tasks', () => {
    const data = dataWithContent([], [task]);
    data.balance.career.tasks.assignChancePerDay = 1;
    const ctx = testContext(data);
    maybeAssignTask(ctx);
    expect(getProtagonist(ctx.world).career.tasks.map((t) => t.taskId)).toEqual(['t1']);
  });
});

describe('growth and job', () => {
  it('practice turns xp into attribute points, faster when young', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    p.age = 25;
    p.attributes.voice = 10;
    p.progress = {};
    const need =
      ctx.data.balance.career.growth.xpPerPoint.base +
      ctx.data.balance.career.growth.xpPerPoint.perPoint * 10;
    expect(practice(ctx.data, p, 'voice', need - 1)).toBe(0);
    expect(practice(ctx.data, p, 'voice', 1)).toBe(1);
    expect(p.attributes.voice).toBe(11);
    p.age = 18;
    p.progress = {};
    p.attributes.pace = 10;
    practice(ctx.data, p, 'pace', need / 1.4 + 0.01);
    expect(p.attributes.pace).toBe(11);
  });

  it('who works for himself, or studies, never earns less than he spends every month', () => {
    // The salary is drawn once, when the career starts: below the living costs the debt would only grow.
    for (const kind of ['self-employed', 'shift-worker', 'student'] as const) {
      const { salary, monthlyExpenses } = realData().balance.career.occupations[kind]!;
      expect(salary.min, kind).toBeGreaterThanOrEqual(monthlyExpenses);
    }
  });

  it('salary at month end; absences lead to dismissal', () => {
    const data = dataWith((d) => {
      d.balance.career.occupations.worker!.availability = { weekend: 0, midweekEvening: 0, midweekDay: 0 };
    });
    const ctx = testContext(data, 1, { protagonist: { occupation: 'worker', age: 25 } });
    const p = getProtagonist(ctx.world);
    p.personalLife.familyPressure = 0;
    const money = p.personalMoney;
    processMonthlyJob(ctx, p);
    expect(p.personalMoney).toBe(
      money + p.job.monthlySalary - data.balance.career.occupations.worker!.monthlyExpenses,
    );
    let n = 0;
    while (p.job.kind === 'worker' && n < 20) {
      countAbsence(ctx, p, 'midweekDay', 'Test FC', false);
      n += 1;
    }
    expect(p.job.kind).toBe('unemployed');
    expect(ctx.world.inbox.some((m) => m.titleKey === 'inbox.career.fired.title')).toBe(true);
  });
});

describe('trust earned with the tasks', () => {
  it('goes up and down, and an important assignment goes to who has earned it', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const by = Object.keys(ctx.world.members).find((id) => id !== p.id)!;
    expect(stakesOf(ctx.world, ctx.data, by)).toBeNull();
    recordTask(ctx.world, ctx.data, by, 'success', undefined);
    recordTask(ctx.world, ctx.data, by, 'success', undefined);
    expect(stakesOf(ctx.world, ctx.data, by)).toBe('high');
    expect(recordTask(ctx.world, ctx.data, by, 'failure', 'high')).toMatchObject({ streak: -1 });
    expect(stakesOf(ctx.world, ctx.data, by)).toBeNull();
    const fx = [{ type: 'stat', key: 'respect', delta: 2 }] as const;
    expect(weigh(ctx.data, [...fx], 'high')[0]).toMatchObject({ delta: 3 });
  });
});
