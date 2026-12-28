/** Goals (M10, block B): proposals, the ones followed, first steps, the group's, and every goal of the game. */
import { describe, expect, it } from 'vitest';
import en18n from '@/i18n/en.json';
import it18n from '@/i18n/it.json';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { executeCommand } from '@/core/commands';
import type { World } from '@/core/world';
import { GROUP_MEASURES } from '@/data/schemas/goals';
import { visitHub } from '@/sim/career/level0';
import { holdAssembly, leaderApproval } from '@/sim/group/assembly';
import { purgeFormerMembers, removeMemberFromGroup } from '@/sim/group/membership';
import { groupLeaderId } from '@/sim/group/queries';
import { goalsApproval } from '@/sim/goals/approval';
import { goalDef, seasonLastDay, seasonOf } from '@/sim/goals/common';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { assignRole, removeRole } from '@/sim/career/roles';
import { boardChoice, groupGoalsPart } from '@/sim/goals/groupGoals';
import { countToday } from '@/sim/goals/measures';
import { proposals } from '@/sim/goals/personal';
import { goalsSystem } from '@/sim/goals/system';
import { getGoals } from '@/sim/goals/views';
import { getProtagonist } from '@/sim/members/people';
import { setRelation } from '@/sim/members/relations';
import { figureText } from '@/ui/screens/goals/logic';
import { ourMatches, US } from './clubHelpers';
import { bring, checkTexts, days, evening, follow, goalsData, matchToday, morning, offerOf, scene, sceneFor, tomorrow, type Scene } from './goalsHelpers';
import { together } from './partnerHelpers';
import { answerPending, realData, testContext } from './helpers';

const send = (s: Scene, type: string, more: object) => executeCommand(s.ctx, { type, ...more });
const err = (code: string) => ({ ok: false, errorKey: `error.goals.${code}` });
const titles = (s: Scene): string[] => s.ctx.world.inbox.map((m) => m.titleKey.replace(/\.v\d+$/, ''));

describe('every goal of the game', () => {
  const all = realData().goals;

  it('there are 30 of his, four of them first steps, and 14 of the group', () => {
    const count = (scope: string): number => all.filter((g) => g.scope === scope).length;
    expect([count('first'), count('personal'), count('group')]).toEqual([4, 26, 14]);
    // What the group does is asked to the group, or to who has a hand in it.
    for (const g of all.filter((x) => x.scope === 'group')) expect(GROUP_MEASURES, g.id).toContain(g.measure.type);
  });

  it.each(all.map((g) => [g.id, g] as const))('%s: proposed, reached, missed', (id, def) => {
    const ends = (reach: boolean): Scene => {
      const s = sceneFor(def);
      const goal = follow(s, id);
      const { world, data } = s.ctx;
      const up = def.direction === 'atLeast';
      const started = world.season;
      // A step before the last day it is still open, unless one is enough to lose it.
      evening(s.ctx);
      const open = (): boolean => [...world.goals.active, ...(world.goals.group?.active ?? []), world.goals.first].some((g) => g?.id === goal.id);
      expect(open(), 'still open on the first evening').toBe(true);
      tomorrow(s.ctx);
      bring(s, def, goal, reach ? goal.target : up ? Math.max(0, goal.target - 1) : goal.target + 1);
      if (def.mode === 'reach' ? reach : def.mode === 'strict' && !reach) evening(s.ctx);
      else {
        evening(s.ctx);
        expect(open(), 'open until its last day').toBe(true);
        s.ctx.setDate(goal.dueOn);
        world.season = seasonOf(data, goal.dueOn);
        evening(s.ctx);
        // The group's are over before the assembly; for his the night still counts.
        expect(open(), 'on its last evening').toBe(def.scope !== 'group');
        if (def.scope !== 'group') {
          tomorrow(s.ctx);
          morning(s.ctx);
        }
      }
      expect(open(), 'over').toBe(false);
      const done = [...world.goals.history, ...world.goals.groupHistory].filter((h) => h.goalId === id);
      expect(done.map((h) => [h.outcome, h.season])).toEqual([[reach ? 'reached' : 'failed', started]]);
      expect(world.inbox.filter((m) => new RegExp(`^goal\\.${id}\\.${reach ? 'reached' : 'failed'}\\.v\\d$`).test(m.bodyKey))).toHaveLength(1);
      checkTexts(s.ctx);
      return s;
    };
    const good = ends(true);
    ends(false);
    if (def.scope === 'group') expect(good.ctx.world.news.some((n) => n.titleKey.startsWith('news.goals.reached'))).toBe(true);
  });

  it('none is proposed once it is already reached', () => {
    for (const def of all.filter((g) => g.scope === 'personal' && g.measure.type === 'stat')) {
      const s = sceneFor(def);
      const offer = offerOf(s, def)!;
      bring(s, def, { ...offer, startedOn: '', dueOn: '', value: 0, count: 0, run: 0, paused: null, waited: 0 }, offer.target);
      const again = offerOf(s, def);
      expect(again === null || again.target > offer.target, def.id).toBe(true);
    }
  });

  it('no number is written in the texts: they come from the data', () => {
    const flat = (x: unknown): string[] => (typeof x === 'string' ? [x] : Object.values(x as object).flatMap(flat));
    for (const tree of [it18n, en18n]) {
      const texts = [...flat(tree.goal), ...flat(tree.goalsMsg), ...flat(tree.error.goals)];
      expect(texts.length).toBeGreaterThan(200);
      for (const text of texts) expect(text.replace(/\{[^}]*\}/g, '')).not.toMatch(/\d/);
    }
  });

  it('the club is never asked for a relation that is still a bad one', () => {
    for (const id of ['group-club', 'club-door']) {
      const def = goalDef(realData(), id)!;
      const s = sceneFor(def);
      const offerAt = (now: number): number | null => {
        s.ctx.world.clubs[US]!.relationWithGroups[s.group.id] = now;
        return offerOf(s, def)?.target ?? null;
      };
      expect([offerAt(-30), offerAt(-5), offerAt(20)]).toEqual([null, 3, 28]);
      expect(offerAt(-8)).toBe(0);
    }
  });

  it('a small group is not asked for a crowd', () => {
    const s = scene();
    const target = (id: string, people: number): number | null => {
      s.group.baseMembers = people - s.group.memberIds.length;
      return offerOf(s, goalDef(s.ctx.data, id)!)?.target ?? null;
    };
    expect([target('group-away-often', 60), target('group-away-often', 90)]).toEqual([null, 12]);
    expect([target('group-away-crowd', 40), target('group-away-crowd', 70)]).toEqual([null, 30]);
  });

  it('shows are asked to who can prepare them', () => {
    const offered = (roleId: string): boolean => offerOf(scene(roleId), goalDef(realData(), 'group-shows')!) !== null;
    expect(['active-member', 'choreo-officer', 'choreo-head', 'group-leader'].map(offered)).toEqual([false, false, true, true]);
  });

  it('the first steps ask what the career asks', () => {
    const { level0 } = realData().balance.career;
    const target = (id: string): number | undefined => goalDef(realData(), id)!.target.value;
    expect([target('first-curva'), target('first-hub'), target('first-contact')]).toEqual([
      level0.curvaFanMinCurvaMatches,
      level0.sympathizerMinHubVisits,
      level0.sympathizerMinContactRelation,
    ]);
  });
});

describe('his goals', () => {
  it('three are proposed on 1 July, about different things; nothing to who is not in a group', () => {
    const s = scene();
    s.ctx.setDate(`${s.ctx.world.season}-07-01`);
    morning(s.ctx);
    const { offered } = s.ctx.world.goals;
    expect(offered).toHaveLength(3);
    expect(new Set(offered.map((o) => goalDef(s.ctx.data, o.goalId)!.measure.type)).size).toBe(3);
    expect(titles(s).filter((k) => k === 'goalsMsg.proposed.title')).toHaveLength(1);
    checkTexts(s.ctx);

    const out = testContext(goalsData());
    morning(out);
    expect(out.world.goals.offered).toEqual([]);
    expect(out.world.goals.first).not.toBeNull();
  });

  it('new ones come in January, and the old proposals go', () => {
    const s = scene();
    morning(s.ctx);
    const before = s.ctx.world.goals.offered.map((o) => o.id);
    s.ctx.setDate(`${s.ctx.world.season + 1}-01-01`);
    morning(s.ctx);
    const { offered } = s.ctx.world.goals;
    expect(offered).toHaveLength(3);
    expect(offered.some((o) => before.includes(o.id))).toBe(false);
  });

  it('he follows two at most, and the place of one that closes is free again', () => {
    const s = scene();
    morning(s.ctx);
    const { goals } = s.ctx.world;
    const [a, b, c] = goals.offered.map((o) => o.id) as [string, string, string];
    expect(send(s, 'acceptGoal', { id: a })).toEqual({ ok: true });
    expect(send(s, 'acceptGoal', { id: a })).toEqual(err('notFound'));
    expect(send(s, 'acceptGoal', { id: b })).toEqual({ ok: true });
    expect(send(s, 'acceptGoal', { id: c })).toEqual(err('tooMany'));
    expect(send(s, 'dropGoal', { id: c })).toEqual(err('notFound'));
    const { morale } = s.p.status;
    expect(send(s, 'dropGoal', { id: a })).toEqual({ ok: true });
    expect(s.p.status.morale).toBe(morale + s.ctx.data.balance.goals.costs.dropped.morale);
    expect(goals.active.map((g) => g.id)).toEqual([b]);
    expect(goals.offered).toHaveLength(3);
    expect(send(s, 'acceptGoal', { id: c })).toEqual({ ok: true });
    expect(goals.history.map((h) => h.outcome)).toEqual(['dropped']);
  });

  it('the night of the last day still counts: the assembly of June, the wages', () => {
    const s = scene('board-member');
    const { world, data } = s.ctx;
    const lead = follow(s, 'lead-the-group');
    s.p.personalMoney = 100;
    const savings = follow(s, 'savings');
    s.ctx.setDate(lead.dueOn);
    world.season = seasonOf(data, lead.dueOn);
    savings.dueOn = lead.dueOn;
    evening(s.ctx);
    expect(world.goals.active).toHaveLength(2);
    removeRole(world, data, groupLeaderId(s.group)!, 'group-leader');
    assignRole(world, data, s.p.id, 'group-leader', s.group.id);
    s.p.personalMoney = savings.target + 20;
    tomorrow(s.ctx);
    morning(s.ctx);
    expect(world.goals.history.map((h) => [h.goalId, h.outcome])).toEqual([['lead-the-group', 'reached'], ['savings', 'reached']]);
    checkTexts(s.ctx);
  });

  it('one done, or missed, rests a season, also when it is settled on 1 July', () => {
    const s = scene('active-member', { data: goalsData((d) => { d.balance.goals.offers = 60; }) });
    const { world } = s.ctx;
    const goal = follow(s, 'away-ten');
    const first = world.season;
    s.ctx.setDate(goal.dueOn);
    evening(s.ctx);
    const proposed = (): boolean => proposals(s.ctx).some((o) => o.goalId === 'away-ten');
    tomorrow(s.ctx);
    morning(s.ctx);
    expect(world.goals.history.at(-1)).toMatchObject({ goalId: 'away-ten', outcome: 'failed', season: first });
    world.goals.offered = [];
    expect([world.season, proposed()]).toEqual([first + 1, false]);
    s.ctx.setDate(`${first + 2}-07-02`);
    world.season = first + 2;
    expect(proposed()).toBe(true);
  });

  it('a proposal already done, or that cannot be done any more, is not taken', () => {
    const s = scene();
    const { world, data } = s.ctx;
    s.p.personalMoney = 300;
    const offer = { ...offerOf(s, goalDef(data, 'savings')!)!, id: 'goal-x' };
    world.goals.offered = [offer];
    // It shows the money of today, not that of the day it was proposed.
    s.p.personalMoney = 420;
    expect(getGoals(world, data).offered[0]).toMatchObject({ value: 420, target: 550 });
    s.p.personalMoney = 900;
    const { morale } = s.p.status;
    expect(send(s, 'acceptGoal', { id: 'goal-x' })).toEqual(err('notFound'));
    expect(world.goals.offered.some((o) => o.id === 'goal-x')).toBe(false);
    expect([world.goals.active, s.p.status.morale]).toEqual([[], morale]);
  });

  it('called off when the couple, the job or the office it is about is over', () => {
    const ends = (id: string, change: (s: Scene) => void): string[] => {
      const s = sceneFor(goalDef(realData(), id)!);
      follow(s, id);
      evening(s.ctx);
      expect(s.ctx.world.goals.active).toHaveLength(1);
      const { morale } = s.p.status;
      change(s);
      tomorrow(s.ctx);
      evening(s.ctx);
      expect(s.p.status.morale, id).toBe(morale);
      checkTexts(s.ctx);
      return s.ctx.world.goals.history.map((h) => h.outcome);
    };
    const single = ({ p }: Scene): void => void Object.assign(p.personalLife, { partner: 'none', person: null });
    expect(ends('time-for-two', single)).toEqual(['void']);
    // Another person: it is another story.
    expect(ends('time-for-two', ({ ctx, p }) => {
      together(ctx, 'partner', 75);
      p.personalLife.person = { ...p.personalLife.person!, firstName: 'Zaira' };
    })).toEqual(['void']);
    expect(ends('good-worker', ({ p }) => void (p.job.kind = 'unemployed'))).toEqual(['void']);
    expect(ends('three-shows', ({ ctx, p }) => removeRole(ctx.world, ctx.data, p.id, 'choreo-head'))).toEqual(['void']);
  });

  it('tasks are asked only to who is given some', () => {
    const { data } = scene().ctx;
    const levels = data.tasks.map((x) => x.maxLevel ?? 5);
    const { max } = goalDef(data, 'tasks-done')!.conditions.find((c) => c.type === 'level') as { max: number };
    expect(max).toBeLessThanOrEqual(Math.max(...realData().tasks.map((x) => x.maxLevel ?? 5), ...levels));
  });

  it('reached: reward and message; missed: a small price', () => {
    const cost = realData().balance.goals.costs.failed;
    const run = (value: number): Scene & { was: number } => {
      const s = scene('active-member');
      const def = goalDef(s.ctx.data, 'boss-trust')!;
      s.group.memberIds.forEach((id) => id !== s.p.id && setRelation(s.ctx.world, s.p.id, id, 0));
      const goal = follow(s, 'boss-trust');
      s.p.status.morale = 50;
      bring(s, def, goal, value);
      s.ctx.setDate(goal.dueOn);
      evening(s.ctx);
      tomorrow(s.ctx);
      morning(s.ctx);
      return { ...s, was: value };
    };
    const good = run(20);
    expect(good.p.status.morale).toBe(50 + realData().balance.goals.reached.morale);
    expect(good.p.status.respect).toBeGreaterThan(50);
    const bad = run(10);
    expect(bad.p.status.morale).toBe(50 + cost.morale);
    expect(bad.p.status.respect).toBe(50);
  });

  it('matches in a row: one missed starts again, one nobody could go to does not count', () => {
    const s = scene();
    const goal = follow(s, 'in-a-row');
    const { measure } = goalDef(s.ctx.data, 'in-a-row')!;
    const play = (n: number, attended: boolean): void => {
      const m = ourMatches(s.ctx.world)[n]!;
      s.ctx.setDate(m.date);
      s.p.career.lastMatch = { matchId: m.id, date: m.date, home: m.home === US, opponentId: m.home === US ? m.away : m.home, outcome: 'win', attended };
      countToday(s.ctx.world, s.ctx.data, measure, goal);
    };
    play(0, true);
    play(1, true);
    expect([goal.count, goal.run]).toEqual([2, 2]);
    s.p.status.injuryUntil = addDays(ourMatches(s.ctx.world)[2]!.date, 1);
    play(2, false);
    expect([goal.count, goal.run]).toEqual([2, 2]);
    s.p.status.injuryUntil = null;
    play(3, false);
    expect([goal.count, goal.run]).toEqual([2, 0]);
    // A day without a match changes nothing.
    tomorrow(s.ctx);
    countToday(s.ctx.world, s.ctx.data, measure, goal);
    expect([goal.count, goal.run]).toEqual([2, 0]);
  });

  it('a stop, an arrest or a DASPO ends a clean season', () => {
    for (const signal of ['law:case', 'law:daspo'] as const) {
      const s = scene();
      goalsSystem.init!(s.ctx);
      const goal = follow(s, 'clean-season');
      const other = s.group.memberIds.find((id) => id !== s.p.id)!;
      s.ctx.bus.emit(signal, { memberId: other } as never);
      evening(s.ctx);
      expect([goal.count, s.ctx.world.goals.active.length], signal).toEqual([0, 1]);
      s.ctx.bus.emit(signal, { memberId: s.p.id } as never);
      evening(s.ctx);
      expect(s.ctx.world.goals.history.map((h) => h.outcome), signal).toEqual(['failed']);
    }
  });

  it('what the curva does is counted match by match: shows that came out, derbies, the average of the support', () => {
    const s = scene('choreo-head');
    const shows = follow(s, 'group-shows');
    matchToday(s, shows, { choreography: 'success', rival: false });
    matchToday(s, shows, { choreography: 'failure', rival: true });
    matchToday(s, shows, {});
    expect(shows.count).toBe(1);
    const derby = follow(s, 'group-derby-show');
    matchToday(s, derby, { choreography: 'success', rival: false });
    expect(derby.count).toBe(0);
    matchToday(s, derby, { choreography: 'success', rival: true });
    expect(derby.count).toBe(1);
    const noise = follow(s, 'group-noise');
    for (const support of [40, 60, 53]) matchToday(s, noise, { support });
    matchToday(s, noise, { support: 90, home: false });
    expect(noise.count).toBe(51);
  });

  it('home matches missed: not away, not when nobody could be there', () => {
    const s = scene();
    const goal = follow(s, 'home-every-time');
    matchToday(s, goal, { attended: false, home: false });
    matchToday(s, goal, { attended: true });
    expect(goal.count).toBe(0);
    matchToday(s, goal, { attended: false });
    expect(goal.count).toBe(1);
    s.p.status.injuryUntil = addDays(ourMatches(s.ctx.world).at(-1)!.date, 1);
    matchToday(s, goal, { attended: false });
    expect(goal.count).toBe(1);
  });

  it('with a DASPO what needs the stadium waits, and can be given up for free', () => {
    const s = scene();
    const away = follow(s, 'away-ten');
    const other = follow(s, 'savings');
    s.p.status.daspo = { from: s.ctx.world.date, until: addDays(s.ctx.world.date, 200), reporting: false } as typeof s.p.status.daspo;
    const { dueOn } = away;
    days(s.ctx, 5);
    expect([away.paused, away.waited, away.dueOn]).toEqual(['daspo', 5, dueOn]);
    expect([other.paused, other.waited]).toEqual([null, 0]);
    const { morale } = s.p.status;
    send(s, 'dropGoal', { id: away.id });
    expect(s.p.status.morale).toBe(morale);
    s.p.status.daspo = null;
  });

  it('kept out for too long, time running out is nobody\'s fault; for a few days it is', () => {
    const { waitDays } = realData().balance.goals;
    const end = (id: string, out: number): string => {
      const s = scene();
      const goal = follow(s, id);
      s.p.status.injuryUntil = addDays(s.ctx.world.date, out);
      days(s.ctx, out + 2);
      expect([goal.paused, goal.waited >= waitDays]).toEqual([null, out >= waitDays]);
      s.ctx.setDate(goal.dueOn);
      evening(s.ctx);
      tomorrow(s.ctx);
      morning(s.ctx);
      checkTexts(s.ctx);
      return s.ctx.world.goals.history.at(-1)!.outcome;
    };
    expect([end('away-ten', 3), end('away-ten', waitDays + 1)]).toEqual(['failed', 'void']);
    // Nor has he always been in his place, if he was at home for months.
    expect([end('home-every-time', 3), end('home-every-time', waitDays + 1)]).toEqual(['reached', 'void']);
  });

  it('is called off, at no cost, when the person leaves or he does', () => {
    const s = scene();
    s.group.memberIds.forEach((id) => id !== s.p.id && setRelation(s.ctx.world, s.p.id, id, 0));
    const goal = follow(s, 'boss-trust');
    const { morale } = s.p.status;
    removeMemberFromGroup(s.ctx, goal.actors.boss!, 'lifeEvent');
    evening(s.ctx);
    expect(s.ctx.world.goals.history.map((h) => h.outcome)).toEqual(['void']);
    expect(s.p.status.morale).toBe(morale);
    checkTexts(s.ctx);

    const mine = scene();
    follow(mine, 'tasks-done');
    follow(mine, 'away-ten');
    removeMemberFromGroup(mine.ctx, mine.p.id, 'lifeEvent');
    evening(mine.ctx);
    expect(mine.ctx.world.goals.active.map((g) => g.goalId)).toEqual(['away-ten']);
  });

  it('a proposal that makes no sense any more goes away', () => {
    const s = scene();
    s.p.status.heat = 60;
    morning(s.ctx);
    s.ctx.world.goals.offered = [{ ...offerOf(s, goalDef(s.ctx.data, 'low-profile')!)!, id: 'goal-x' }];
    s.p.status.heat = 5;
    morning(s.ctx);
    expect(s.ctx.world.goals.offered.map((o) => o.id)).toEqual(['goal-x']);
    goalsSystem.onWeekEnd!(s.ctx);
    expect(s.ctx.world.goals.offered.some((o) => o.id === 'goal-x')).toBe(false);
    expect(s.ctx.world.goals.offered.length).toBeGreaterThan(0);
  });

  it('who it is about, he meets at the group\'s place, and stays in the records', () => {
    const s = scene();
    s.p.personalMoney = 500;
    const def = goalDef(s.ctx.data, 'make-peace')!;
    const target = s.group.memberIds.find((id) => id !== s.p.id)!;
    s.group.memberIds.forEach((id) => id !== s.p.id && setRelation(s.ctx.world, s.p.id, id, id === target ? -40 : 0));
    const goal = follow(s, def.id);
    expect(goal.actors.person).toBe(target);
    for (let i = 0; i < 4; i++) {
      expect(visitHub(s.ctx)).toEqual({ ok: true });
      tomorrow(s.ctx);
    }
    const { relationGain } = s.ctx.data.balance.career.hub;
    const now = s.ctx.world.relations;
    expect(Object.values(now).length).toBeGreaterThan(0);
    evening(s.ctx);
    expect(goal.value).toBeGreaterThanOrEqual(-40 + 4 * relationGain.min);

    const m = s.ctx.world.members[target]!;
    m.groupId = null;
    m.leftOn = '2010-01-01';
    purgeFormerMembers(s.ctx);
    expect(s.ctx.world.members[target]).toBeDefined();
    s.ctx.world.goals.active = [];
    purgeFormerMembers(s.ctx);
    expect(s.ctx.world.members[target]).toBeUndefined();
  });

  it('the dice of the engine never move', () => {
    const s = scene();
    const state = JSON.stringify(s.ctx.rng.getState());
    s.ctx.setDate(`${s.ctx.world.season}-07-01`);
    morning(s.ctx);
    send(s, 'acceptGoal', { id: s.ctx.world.goals.offered[0]!.id });
    // One that closes with its rewards.
    s.group.memberIds.forEach((id) => id !== s.p.id && setRelation(s.ctx.world, s.p.id, id, 0));
    const goal = follow(s, 'boss-trust');
    bring(s, goalDef(s.ctx.data, 'boss-trust')!, goal, goal.target);
    days(s.ctx, 40);
    expect(s.ctx.world.goals.history.some((h) => h.outcome === 'reached')).toBe(true);
    expect(JSON.stringify(s.ctx.rng.getState())).toBe(state);
  });
});

describe('first steps', () => {
  it('come one after the other, by themselves, and end with the card', () => {
    const ctx = testContext(goalsData());
    const p = getProtagonist(ctx.world);
    const { goals } = ctx.world;
    morning(ctx);
    expect(goals.first?.goalId).toBe('first-curva');
    p.career.curvaMatchesSeason = 3;
    p.roles = ['curva-fan'];
    evening(ctx);
    tomorrow(ctx);
    morning(ctx);
    expect(goals.first?.goalId).toBe('first-hub');
    p.career.hubVisits.career = 4;
    evening(ctx);
    tomorrow(ctx);
    morning(ctx);
    expect(goals.first?.goalId).toBe('first-contact');
    p.roles = ['sympathizer'];
    evening(ctx);
    tomorrow(ctx);
    morning(ctx);
    expect(goals.first?.goalId).toBe('first-card');
    expect(goals.first?.params.cardFee).toBe(30);
    expect(goals.first?.dueOn.slice(5)).toBe('10-31');
    expect(goals.history.filter((h) => h.outcome === 'reached').map((h) => h.goalId)).toEqual(['first-curva', 'first-hub']);
    checkTexts(ctx);
  });

  it('the card given during the night closes the last step; an application still open does not fail it', () => {
    const at = (): { ctx: ReturnType<typeof testContext>; p: ReturnType<typeof getProtagonist> } => {
      const ctx = testContext(goalsData());
      const p = getProtagonist(ctx.world);
      p.roles = ['sympathizer'];
      p.career.curvaMatchesSeason = 3;
      p.career.hubVisits.career = 4;
      morning(ctx);
      expect(ctx.world.goals.first?.goalId).toBe('first-card');
      return { ctx, p };
    };
    const { ctx, p } = at();
    evening(ctx);
    grantProtagonistRole(ctx, 'card-holder');
    tomorrow(ctx);
    morning(ctx);
    expect(ctx.world.goals.first).toBeNull();
    expect(ctx.world.goals.history.map((h) => [h.goalId, h.outcome])).toEqual([['first-card', 'reached']]);
    expect(ctx.world.inbox.some((m) => m.bodyKey.startsWith('goal.first-card.reached'))).toBe(true);
    expect(p.groupId).not.toBeNull();
    checkTexts(ctx);

    const late = at();
    late.ctx.setDate(late.ctx.world.goals.first!.dueOn);
    late.p.career.applications = [{ roleId: 'card-holder' } as never];
    evening(late.ctx);
    tomorrow(late.ctx);
    morning(late.ctx);
    expect(late.ctx.world.goals.history).toEqual([]);
    late.p.career.applications = [];
    tomorrow(late.ctx);
    morning(late.ctx);
    expect(late.ctx.world.goals.history.map((h) => h.outcome)).toEqual(['failed']);
  });

  it('with the real engine: he asks for the card, and the step closes when it comes', () => {
    const s = testContext(goalsData((d) => { d.balance.career.candidacy.thresholdByLevel[1] = 0; }));
    const w0 = getProtagonist(s.world);
    w0.roles = ['sympathizer'];
    w0.career.hubVisits.career = 9;
    w0.personalMoney = 500;
    s.world.groups[w0.career.affiliatedGroupId!]!.memberIds.forEach((id) => setRelation(s.world, w0.id, id, 60));
    const engine = GameEngine.fromWorld(s.world, s.data);
    const w = engine.world as World;
    engine.advanceOneDay();
    expect(w.goals.first?.goalId).toBe('first-card');
    expect(engine.dispatch({ type: 'applyForRole', roleId: 'card-holder' }).ok).toBe(true);
    for (let i = 0; i < 15 && w.goals.first; i++) engine.advanceOneDay();
    expect(getProtagonist(w).roles).toContain('card-holder');
    expect(w.goals.history.map((h) => [h.goalId, h.outcome])).toEqual([['first-card', 'reached']]);
  });

  it('a season without doing it costs nothing, and starts again', () => {
    const ctx = testContext(goalsData());
    const p = getProtagonist(ctx.world);
    morning(ctx);
    const { morale } = p.status;
    ctx.setDate(seasonLastDay(ctx.data, ctx.world.season));
    evening(ctx);
    expect(ctx.world.goals.history).toEqual([]);
    tomorrow(ctx);
    morning(ctx);
    expect(ctx.world.goals.history.map((h) => h.outcome)).toEqual(['failed']);
    expect(p.status.morale).toBe(morale);
    expect(ctx.world.goals.first?.goalId).toBe('first-curva');
    expect(ctx.world.goals.first!.dueOn > ctx.world.date).toBe(true);
  });
});


describe('goals of the group', () => {
  const open = (roleId: string): Scene => {
    const s = scene(roleId);
    s.ctx.setDate(`${s.ctx.world.season}-07-01`);
    morning(s.ctx);
    return s;
  };
  const wait = realData().balance.goals.group.decideAfterDays;

  it('the leader chooses, exactly two, at once', () => {
    const s = open('group-leader');
    const state = s.ctx.world.goals.group!;
    expect(state.options).toHaveLength(4);
    expect(titles(s)).toContain('goalsMsg.group.choose.title');
    const [a, b, c] = state.options.map((o) => o.id) as [string, string, string];
    expect(send(s, 'chooseGroupGoals', { ids: [a] })).toEqual(err('howMany'));
    expect(send(s, 'chooseGroupGoals', { ids: [a, b, c] })).toEqual(err('howMany'));
    expect(send(s, 'chooseGroupGoals', { ids: [a, 'nope'] })).toEqual(err('notFound'));
    expect(send(s, 'voteGroupGoals', { ids: [a, b] })).toEqual(err('notYours'));
    expect(send(s, 'chooseGroupGoals', { ids: [a, c] })).toEqual({ ok: true });
    expect(state.active.map((g) => g.id)).toEqual([a, c]);
    expect(state.options).toEqual([]);
    expect(send(s, 'chooseGroupGoals', { ids: [a, c] })).toEqual(err('notFound'));
    checkTexts(s.ctx);
  });

  it('who is in the board votes; the board decides on its day, also for a leader who has not', () => {
    const s = open('board-member');
    const state = s.ctx.world.goals.group!;
    expect(titles(s)).toContain('goalsMsg.group.vote.title');
    const ids = state.options.slice(2, 4).map((o) => o.id);
    expect(send(s, 'chooseGroupGoals', { ids })).toEqual(err('notYours'));
    expect(send(s, 'voteGroupGoals', { ids })).toEqual({ ok: true });
    expect(state.ballot).toEqual(ids);
    days(s.ctx, wait - 1);
    expect(state.active).toEqual([]);
    days(s.ctx, 1);
    expect(state.active).toHaveLength(2);
    expect(titles(s)).toContain('goalsMsg.group.decidedVote.title');
    checkTexts(s.ctx);

    // His ballot is counted: alone in the board, what he wants is what the group does.
    const alone = open('board-member');
    const { world, data } = alone.ctx;
    for (const id of [...alone.group.memberIds]) if (id !== alone.p.id) world.members[id]!.roles = ['card-holder'];
    const mine = world.goals.group!;
    const wanted = mine.options.slice(2, 4).map((o) => o.id);
    expect(boardChoice(world, data, alone.group, mine)).not.toEqual(wanted);
    send(alone, 'voteGroupGoals', { ids: wanted });
    expect(boardChoice(world, data, alone.group, mine)).toEqual(wanted);

    const lazy = open('group-leader');
    days(lazy.ctx, wait);
    expect(lazy.ctx.world.goals.group!.active).toHaveLength(2);
  });

  it('the others are told', () => {
    const s = open('active-member');
    expect(titles(s)).not.toContain('goalsMsg.group.vote.title');
    const ids = s.ctx.world.goals.group!.options.slice(0, 2).map((o) => o.id);
    expect(send(s, 'voteGroupGoals', { ids })).toEqual(err('notYours'));
    days(s.ctx, wait);
    expect(titles(s)).toContain('goalsMsg.group.decided.title');
    checkTexts(s.ctx);
  });

  it('they end on 30 June, before the assembly, and count for the leader', () => {
    const s = open('active-member');
    const { world, data } = s.ctx;
    days(s.ctx, wait);
    const state = world.goals.group!;
    expect(state.active.every((g) => g.dueOn === seasonLastDay(data, world.season))).toBe(true);
    s.ctx.setDate(seasonLastDay(data, world.season));
    evening(s.ctx);
    expect(state.active).toEqual([]);
    const { approval } = data.balance.goals.group;
    const points = world.goals.groupHistory.reduce((sum, h) => sum + (h.outcome === 'reached' ? approval.reached : approval.failed), 0);
    expect(goalsApproval(world, data, s.group.id)).toBe(points);
    expect(goalsApproval(world, data, 'another')).toBe(0);
    world.season += 1;
    expect(goalsApproval(world, data, s.group.id)).toBe(0);
  });

  it('a leader on the edge is saved, or put to the vote, by the goals of the season', () => {
    const vote = (outcome: 'reached' | 'failed', voices: number): boolean => {
      const s = scene('active-member', { data: goalsData((d) => { d.balance.career.votes.noise = 0; }) });
      const { world, data } = s.ctx;
      const leader = groupLeaderId(s.group)!;
      const { reviewBelow } = data.balance.group.assembly;
      for (const id of s.group.memberIds) if (id !== leader) setRelation(world, id, leader, (reviewBelow + voices - 50) * 2);
      expect(leaderApproval(s.ctx, s.group)).toBeCloseTo(reviewBelow + voices, 0);
      // Somebody who could take his place.
      const rival = s.group.memberIds.map((id) => world.members[id]!).find((m) => m.id !== leader && m.id !== s.p.id && m.roles.includes('board-member'))!;
      rival.status.respect = 95;
      rival.joinedOn = '2000-01-01';
      const h = { goalId: 'group-shows', outcome, season: world.season, closedOn: world.date, value: 0, target: 4, roleId: null, groupId: s.group.id, params: {} };
      world.goals.groupHistory = [h, h];
      const { votes } = s.p.career;
      let voted = false;
      const float = s.ctx.rng.float.bind(s.ctx.rng);
      s.ctx.rng.float = () => ((voted = true), float());
      holdAssembly(s.ctx, s.group);
      expect(votes).toBeDefined();
      return voted || groupLeaderId(s.group) !== leader;
    };
    expect(vote('reached', -6)).toBe(false);
    expect(vote('failed', 4)).toBe(true);
  });

  it('who joins late has none until the summer; who changes group leaves the old ones behind', () => {
    const late = scene('active-member', { month: 2 });
    morning(late.ctx);
    expect(late.ctx.world.goals.group!.options).toEqual([]);

    const s = open('active-member');
    days(s.ctx, wait);
    removeMemberFromGroup(s.ctx, s.p.id, 'lifeEvent');
    s.p.career.affiliatedGroupId = null;
    morning(s.ctx);
    expect(s.ctx.world.goals.group).toBeNull();
    expect(s.ctx.world.goals.groupHistory.map((h) => h.outcome)).toEqual(['void', 'void']);
  });

  it('the part of the protagonist follows his level', () => {
    const part = (roleId: string): string => {
      const s = scene(roleId);
      return groupGoalsPart(s.ctx.world, s.ctx.data, s.group.id);
    };
    expect(['active-member', 'choreo-head', 'board-member', 'group-leader'].map(part)).toEqual(['told', 'told', 'voter', 'leader']);
  });
});

describe('in the game', () => {
  const play = (engine: GameEngine, n: number): void => {
    for (let i = 0; i < n; i++) {
      while (answerPending(engine));
      engine.advanceOneDay();
    }
  };

  it('saved and loaded halfway, a goal goes on as if nothing had happened', () => {
    const s = scene();
    const engine = GameEngine.fromWorld(s.ctx.world, realData());
    const w = engine.world as World;
    engine.advanceOneDay();
    expect(w.goals.offered.length).toBeGreaterThan(0);
    expect(engine.dispatch({ type: 'acceptGoal', id: w.goals.offered[0]!.id }).ok).toBe(true);
    play(engine, 25);
    const copy = GameEngine.fromWorld(JSON.parse(JSON.stringify(w)) as World, realData());
    expect(copy.world.goals).toEqual(w.goals);
    play(engine, 25);
    play(copy, 25);
    expect(JSON.stringify(copy.world)).toBe(JSON.stringify(engine.world));
  });

  it('the view says what there is to do, and never touches the world', () => {
    const s = scene('group-leader');
    s.ctx.setDate(`${s.ctx.world.season}-07-01`);
    morning(s.ctx);
    const goal = follow(s, 'away-ten');
    s.p.attendance.away += 4;
    evening(s.ctx);
    const before = JSON.stringify(s.ctx.world);
    const v = getGoals(s.ctx.world, s.ctx.data);
    expect(JSON.stringify(s.ctx.world)).toBe(before);
    expect(v.active[0]).toMatchObject({ id: goal.id, value: 4, target: goal.target, progress: 4 / goal.target, unit: 'count', atMost: false });
    expect(v.active[0]!.rewards).toEqual(['morale', 'respect', 'growth']);
    expect(v.group).toMatchObject({ part: 'leader', pick: 2, ballot: null });
    expect(v.first).toBeNull();

    // Done or not done: no bar that stays empty until the end.
    const board = scene('board-member');
    follow(board, 'lead-the-group');
    expect(getGoals(board.ctx.world, board.ctx.data).active[0]).toMatchObject({ unit: 'done', progress: null });
  });

  it('a number is written on the side that is not there yet', () => {
    const write = (value: number, target: number, atMost: boolean): string | null =>
      figureText(((_: string, o: { value: string; target: string }) => `${o.value}/${o.target}`) as never, { unit: 'score', value, target, atMost } as never, 'it');
    expect([write(20.4, 20, true), write(20, 20, true), write(29.6, 30, false), write(30, 30, false)]).toEqual(['21/20', '20/20', '29/30', '30/30']);
  });
});
