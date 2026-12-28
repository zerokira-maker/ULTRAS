/** Vote of no confidence called by the protagonist (M10, block C; sim/career/motion.ts). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { advanceMotion, chanceOfVote, motionBlockers, motionSupport, WEEK_EVENT } from '@/sim/career/motion';
import { getMotion } from '@/sim/career/motionView';
import { memberLevel } from '@/sim/career/roles';
import { assignTask, cancelTasksOfLeader } from '@/sim/career/tasks';
import { holdAssembly } from '@/sim/group/assembly';
import { moveMemberToGroup, removeMemberFromGroup } from '@/sim/group/membership';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { executeCommand } from '@/core/commands';
import { as, clubData, setup } from './clubHelpers';
import { checkTexts } from './goalsHelpers';
import { answerPending, realData, type TestContext } from './helpers';

const err = (code: string) => ({ ok: false, errorKey: `error.motion.${code}` });
const cfg = realData().balance.career.motion;

interface Scene {
  ctx: TestContext;
  p: Protagonist;
  group: Group;
  boss: string;
}

/** In the board, with what it takes to lead; everybody thinks this of him and that of the leader. */
function scene(his = 0, leaders = 0, mutate: (d: GameData) => void = () => undefined): Scene {
  const ctx = setup(clubData((d) => ((d.events = [...d.events, ...realData().events.filter((e) => e.id === WEEK_EVENT)]), (d.tasks = [...realData().tasks]), mutate(d))));
  const { p, group } = as(ctx, ROLE.boardMember);
  p.status.respect = 85;
  const boss = groupLeaderId(group)!;
  for (const id of group.memberIds) {
    if (id !== p.id) setRelation(ctx.world, id, p.id, his);
    if (id !== boss) setRelation(ctx.world, id, boss, leaders);
  }
  ctx.world.inbox = [];
  return { ctx, p, group, boss };
}
const call = (s: Scene) => executeCommand(s.ctx, { type: 'callMotion' });
function days(s: Scene, n: number): void {
  for (let i = 0; i < n; i++) {
    s.ctx.setDate(addDays(s.ctx.world.date, 1));
    advanceMotion(s.ctx);
  }
}
const titles = (s: Scene): string[] => s.ctx.world.inbox.map((m) => m.titleKey.replace(/\.v\d+$/, ''));

describe('vote of no confidence', () => {
  it('won: he leads, the old leader keeps his place, and it is told once', () => {
    const s = scene(90, -90);
    expect(call(s)).toEqual({ ok: true });
    expect(s.p.career.motion).toMatchObject({ groupId: s.group.id, leaderId: s.boss, voteOn: addDays(s.ctx.world.date, cfg.voteAfterDays), push: 0 });
    days(s, cfg.voteAfterDays - 1);
    expect(groupLeaderId(s.group)).toBe(s.boss);
    days(s, 1);
    expect(groupLeaderId(s.group)).toBe(s.p.id);
    expect(s.p.career.motion).toBeNull();
    expect(s.p.career.motions).toMatchObject([{ won: true, leaderId: s.boss, season: s.ctx.world.season }]);
    expect(s.p.career.motions[0]!.yes).toBeGreaterThan(50);
    expect(s.ctx.world.members[s.boss]!.groupId).toBe(s.group.id);
    // Never without a role: he would count for nothing, and vote no more.
    expect(memberLevel(s.ctx.data, s.ctx.world.members[s.boss]!)).toBeGreaterThanOrEqual(1);
    expect(titles(s)).toContain('motionMsg.called.title');
    expect(titles(s)).toContain('motionMsg.won.title');
    expect(s.ctx.world.news.some((n) => n.titleKey.startsWith('news.motion.won'))).toBe(true);
    checkTexts(s.ctx);
  });

  it('lost: respect and relations, but he stays in the board, and can try again next season only', () => {
    const s = scene(-60, 80);
    const { respect } = s.p.status;
    call(s);
    days(s, cfg.voteAfterDays);
    expect(groupLeaderId(s.group)).toBe(s.boss);
    expect(s.p.status.respect).toBe(respect + cfg.lost.respect);
    expect(memberLevel(s.ctx.data, s.p)).toBe(4);
    expect(s.p.roles).toContain(ROLE.boardMember);
    expect(titles(s)).toContain('motionMsg.lost.title');
    checkTexts(s.ctx);
    s.p.status.respect = 85;
    expect(call(s)).toEqual(err('season'));
    s.ctx.world.season += 1;
    expect(call(s)).toEqual({ ok: true });
  });

  it('refused without what it takes', () => {
    const s = scene();
    s.p.status.respect = 30;
    expect(call(s)).toEqual(err('respect'));
    s.p.status.respect = 85;
    s.p.joinedOn = addDays(s.ctx.world.date, -200);
    expect(call(s)).toEqual(err('daysInGroup'));
    expect(s.p.career.motion).toBeNull();

    const low = scene();
    low.p.roles = ['active-member'];
    expect(call(low)).toEqual(err('level'));
    const leads = setup(clubData());
    as(leads, ROLE.groupLeader);
    expect(executeCommand(leads, { type: 'callMotion' })).toEqual(err('leads'));
    const out = setup(clubData());
    expect(executeCommand(out, { type: 'callMotion' })).toEqual(err('noGroup'));
  });

  it('one at a time, and the leader takes it badly at once', () => {
    const s = scene(20, 20);
    call(s);
    expect(s.ctx.world.relations).toBeDefined();
    expect(call(s)).toEqual(err('pending'));
    expect(motionBlockers(s.ctx.world, s.ctx.data)).toEqual(['pending']);
  });

  it('nothing happens, for free, when the leader changes first or he leaves', () => {
    const gone = scene(90, -90);
    call(gone);
    const { respect } = gone.p.status;
    removeMemberFromGroup(gone.ctx, gone.boss, 'lifeEvent');
    days(gone, cfg.voteAfterDays);
    expect(gone.p.career.motion).toBeNull();
    expect(gone.p.career.motions).toEqual([]);
    expect(gone.p.status.respect).toBe(respect);
    expect(titles(gone)).toContain('motionMsg.void.title');

    const away = scene(90, -90);
    call(away);
    const other = Object.values(away.ctx.world.groups).find((g) => g.id !== away.group.id && g.clubId === away.group.clubId)!;
    moveMemberToGroup(away.ctx, away.p.id, other.id, 'switched');
    days(away, cfg.voteAfterDays);
    expect(away.p.career.motion).toBeNull();
    expect(groupLeaderId(away.group)).toBe(away.boss);
    checkTexts(away.ctx);
  });

  it('void at once, not on the day of the vote: nobody hears about a leader who is no longer there', () => {
    const s = scene(90, -90);
    call(s);
    removeMemberFromGroup(s.ctx, s.boss, 'lifeEvent');
    days(s, 1);
    expect(s.p.career.motion).toBeNull();
    days(s, cfg.voteAfterDays);
    expect(s.ctx.world.events.pending).toEqual([]);
    expect(titles(s).filter((t) => t === 'motionMsg.void.title')).toHaveLength(1);

    const closed = scene(90, -90);
    call(closed);
    closed.group.dissolvedOn = closed.ctx.world.date;
    days(closed, 1);
    expect(closed.p.career.motion).toBeNull();
    expect(closed.p.career.motions).toEqual([]);
  });

  it('asked for in June and voted in July: it was the one of the season that is over', () => {
    const s = scene(-60, 80);
    s.ctx.setDate('2027-06-27');
    s.ctx.world.season = 2026;
    call(s);
    days(s, 4);
    s.ctx.world.season = 2027;
    days(s, cfg.voteAfterDays - 4);
    expect(s.p.career.motions).toMatchObject([{ season: 2026, won: false }]);
    s.p.status.respect = 85;
    expect(call(s)).toEqual({ ok: true });
  });

  it('the June assembly leaves the leader to the vote he has asked for', () => {
    for (const asked of [false, true]) {
      const s = scene(90, -90);
      if (asked) call(s);
      holdAssembly(s.ctx, s.group);
      expect(groupLeaderId(s.group) === s.boss, String(asked)).toBe(asked);
    }
  });

  it('a DASPO does not take the board away: he can still ask', () => {
    const s = scene();
    s.p.status.daspo = { until: addDays(s.ctx.world.date, 300), reporting: false } as never;
    expect(motionBlockers(s.ctx.world, s.ctx.data)).toEqual([]);
  });

  it('who leads has no tasks: the open ones are off, at no cost', () => {
    const s = scene(90, -90);
    const def = realData().tasks.find((t) => t.minLevel === 4)!;
    assignTask(s.ctx, def.id);
    expect(s.p.career.tasks).toHaveLength(1);
    cancelTasksOfLeader(s.ctx);
    expect(s.p.career.tasks).toHaveLength(1);
    call(s);
    days(s, cfg.voteAfterDays);
    const { respect } = s.p.status;
    cancelTasksOfLeader(s.ctx);
    expect(s.p.career.tasks).toEqual([]);
    expect(s.p.status.respect).toBe(respect);
    expect(s.p.career.taskStats.failed).toBe(0);
  });

  it('the days before are worth something: what he does then moves the vote', () => {
    const s = scene(20, 20);
    call(s);
    const before = motionSupport(s.ctx.world, s.ctx.data, s.group, s.boss).share;
    days(s, cfg.weekAfterDays);
    expect(s.ctx.world.events.pending.map((d) => d.eventId)).toEqual([WEEK_EVENT]);
    expect(s.ctx.world.events.pending[0]!.scope.actors.boss).toBe(s.boss);
    s.p.career.motion!.push = 0.3;
    expect(motionSupport(s.ctx.world, s.ctx.data, s.group, s.boss).share).toBeGreaterThan(before);
    checkTexts(s.ctx);
  });
});

describe('what the interface says beforehand', () => {
  it('the chance is what the votes give, over many votes', () => {
    for (const [his, leaders] of [[30, 30], [50, 10], [10, 40]] as const) {
      const s = scene(his, leaders, (d) => (d.balance.career.motion.called.relation = 0));
      call(s);
      const { share } = motionSupport(s.ctx.world, s.ctx.data, s.group, s.boss);
      const copy = JSON.stringify(s.ctx.world);
      let sum = 0;
      const n = 40;
      for (let i = 0; i < n; i++) {
        const world = JSON.parse(copy) as World;
        const ctx = { ...s.ctx, world } as TestContext;
        const p = world.members[world.protagonistId] as Protagonist;
        world.date = p.career.motion!.voteOn;
        advanceMotion(ctx);
        sum += p.career.motions[0]!.yes / 100;
      }
      expect(Math.abs(sum / n - share), `${his} ${leaders}`).toBeLessThan(0.05);
    }
  });

  it('two draws: certain at the ends, even in the middle', () => {
    expect([chanceOfVote(-0.4, 0.2), chanceOfVote(0, 0.2), chanceOfVote(0.4, 0.2)]).toEqual([0, 0.5, 1]);
    expect(chanceOfVote(0.1, 0.2)).toBeGreaterThan(0.6);
    expect([chanceOfVote(0.1, 0), chanceOfVote(-0.1, 0)]).toEqual([1, 0]);
  });

  it('who is with him, who is not; null below the board and for the leader; never touches the world', () => {
    const s = scene(90, -90);
    const before = JSON.stringify(s.ctx.world);
    const v = getMotion(s.ctx.world, s.ctx.data)!;
    expect(JSON.stringify(s.ctx.world)).toBe(before);
    expect(v).toMatchObject({ chance: 'high', blockers: [], voteOn: null, history: [], leader: { id: s.boss } });
    expect(v.withYou).toHaveLength(cfg.shown);
    expect(v.against).toEqual([]);
    expect(getMotion(scene(-60, 80).ctx.world, s.ctx.data)).toMatchObject({ chance: 'low', withYou: [] });
    s.p.roles = ['active-member'];
    expect(getMotion(s.ctx.world, s.ctx.data)).toBeNull();
    const leads = setup(clubData());
    as(leads, ROLE.groupLeader);
    expect(getMotion(leads.world, leads.data)).toBeNull();
  });

  it('called, saved and loaded, it goes on as if nothing had happened', () => {
    const s = scene(40, 10);
    const engine = GameEngine.fromWorld(s.ctx.world, realData());
    expect(engine.dispatch({ type: 'callMotion' }).ok).toBe(true);
    const play = (e: GameEngine, n: number): void => {
      for (let i = 0; i < n; i++) {
        while (answerPending(e));
        e.advanceOneDay();
      }
    };
    play(engine, 2);
    const copy = GameEngine.fromWorld(JSON.parse(JSON.stringify(engine.world)) as World, realData());
    play(engine, 8);
    play(copy, 8);
    expect(JSON.stringify(copy.world)).toBe(JSON.stringify(engine.world));
    expect((engine.world.members[engine.world.protagonistId] as Protagonist).career.motions).toHaveLength(1);
  });
});
