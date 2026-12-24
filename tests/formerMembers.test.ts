import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { buildSnapshot } from '@/core/snapshot';
import { applicationBlockers } from '@/sim/career/promotion';
import { CAREER_COMMAND_HANDLERS } from '@/sim/career/commands';
import { formerRecord } from '@/sim/group/former';
import { registerGroupMessages } from '@/sim/group/messages';
import { addMemberToGroup, moveMemberToGroup, purgeFormerMembers, removeMemberFromGroup } from '@/sim/group/membership';
import { groupSystem } from '@/sim/group/system';
import { getFormerMembers } from '@/sim/group/views';
import { getProtagonist } from '@/sim/members/people';
import { buildGroup, giveRole } from './m3helpers';
import { dataWith, realData, testContext, type TestContext } from './helpers';

/** The protagonist in a group where one member plays the drums. */
function drummerGroup(opts: { respect?: number } = {}) {
  const ctx = testContext(realData(), 3);
  const p = getProtagonist(ctx.world);
  if (p.groupId) removeMemberFromGroup(ctx, p.id, 'switched');
  const built = buildGroup(ctx, 10);
  addMemberToGroup(ctx.world, p.id, built.group.id);
  p.career.affiliatedGroupId = built.group.id;
  giveRole(ctx, p.id, 'card-holder');
  p.status.respect = 60;
  p.joinedOn = '2020-01-01';
  const drummer = built.members[0]!;
  giveRole(ctx, drummer.id, 'drummer');
  drummer.status.respect = opts.respect ?? 70;
  registerGroupMessages(ctx);
  return { ctx, p, drummer, ...built };
}

const leftMessages = (ctx: TestContext) =>
  ctx.world.inbox.filter((m) => m.titleKey === 'groupMsg.memberLeft.title');

/** Month end with enough NPC fills to reach level 1 (normally 2, highest level first). */
function monthEnd(ctx: TestContext) {
  const generous = dataWith((d) => {
    d.balance.group.assembly.monthlyFills = 50;
  });
  groupSystem.onMonthEnd!({ ...ctx, data: generous });
}

function dayEndAt(ctx: TestContext, date: string) {
  ctx.setDate(date);
  groupSystem.onDayEnd!(ctx);
}

describe('a member leaves (P6)', () => {
  it('the message says which role they had, links their name and offers the seat', () => {
    const { ctx, drummer } = drummerGroup({ respect: 5 });
    removeMemberFromGroup(ctx, drummer.id, 'quit');
    const [message] = leftMessages(ctx);
    expect(message).toMatchObject({
      bodyKey: 'groupMsg.memberLeft.bodyRole',
      params: { roleId: 'drummer' },
      vacancies: ['drummer'],
      important: true,
    });
    expect(buildSnapshot(ctx.world, ctx.data).inbox[0]!.people).toEqual([
      expect.objectContaining({ id: drummer.id, former: true }),
    ]);
  });

  it('a quiet exit of someone nobody noticed, with no seat to offer, is still not announced', () => {
    const { ctx, members } = drummerGroup();
    members[1]!.status.respect = 5;
    removeMemberFromGroup(ctx, members[1]!.id, 'quit');
    expect(leftMessages(ctx)).toEqual([]);
    expect(formerRecord(ctx.world, members[1]!.id)).not.toBeNull();
  });

  it('their card stays, frozen on the day they left, even after they are purged', () => {
    const { ctx, drummer } = drummerGroup();
    drummer.status.morale = 33;
    const voice = drummer.attributes.voice;
    removeMemberFromGroup(ctx, drummer.id, 'quit');
    const leftOn = ctx.world.date;
    drummer.status.morale = 90;
    drummer.attributes.voice = voice === 20 ? 1 : voice + 1;
    ctx.setDate('2030-07-01');
    purgeFormerMembers(ctx);
    expect(ctx.world.members[drummer.id]).toBeUndefined();
    const view = getFormerMembers(ctx.world, ctx.data);
    expect(view.own).toBe(true);
    expect(view.rows[0]).toMatchObject({ memberId: drummer.id, leftOn, reason: 'quit', morale: 33, roles: ['drummer'] });
    expect(view.rows[0]!.attributes.voice).toBe(voice);
  });

  it('whoever follows a split is a former member too, without a message each', () => {
    const { ctx, drummer } = drummerGroup();
    const rivals = buildGroup(ctx, 1, { name: 'Splinter' }).group;
    moveMemberToGroup(ctx, drummer.id, rivals.id, 'split');
    expect(leftMessages(ctx)).toEqual([]);
    expect(getFormerMembers(ctx.world, ctx.data).rows).toEqual([
      expect.objectContaining({ memberId: drummer.id, reason: 'split', toGroupName: 'Splinter' }),
    ]);
  });

  it('coming back takes them off the list', () => {
    const { ctx, group, drummer } = drummerGroup();
    removeMemberFromGroup(ctx, drummer.id, 'quit');
    addMemberToGroup(ctx.world, drummer.id, group.id);
    expect(getFormerMembers(ctx.world, ctx.data).rows).toEqual([]);
  });

  it('keeps only the latest ones', () => {
    const { ctx, members } = drummerGroup();
    const data = dataWith((d) => {
      d.balance.members.formerMembersKept = 3;
    });
    for (const m of members.slice(0, 5)) removeMemberFromGroup({ ...ctx, data }, m.id, 'quit');
    expect(ctx.world.formerMembers!.map((f) => f.memberId)).toEqual(members.slice(2, 5).map((m) => m.id));
  });
});

describe('the freed seat waits for the protagonist (P6)', () => {
  it('for two weeks, then goes to someone else', () => {
    const { ctx, group, drummer } = drummerGroup();
    removeMemberFromGroup(ctx, drummer.id, 'quit');
    const left = ctx.world.date;
    monthEnd(ctx);
    expect(applicationBlockers(ctx.world, ctx.data, 'drummer')).toEqual([]);
    dayEndAt(ctx, addDays(left, 13));
    expect(group.roles.drummer ?? []).toEqual([]);
    dayEndAt(ctx, addDays(left, 14));
    expect(group.roles.drummer).toHaveLength(1);
  });

  it('while an application is pending, and is filled once it is gone', () => {
    const { ctx, p, group, drummer } = drummerGroup();
    removeMemberFromGroup(ctx, drummer.id, 'quit');
    expect(CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'drummer' }).ok).toBe(true);
    dayEndAt(ctx, addDays(ctx.world.date, 20));
    monthEnd(ctx);
    expect(group.roles.drummer ?? []).toEqual([]);
    p.career.applications = [];
    groupSystem.onDayEnd!(ctx);
    expect(group.roles.drummer).toHaveLength(1);
  });

  it('applying for a seat nobody left does not hand it over when the application goes', () => {
    const { ctx, group } = drummerGroup();
    expect(CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'banner-keeper' }).ok).toBe(true);
    CAREER_COMMAND_HANDLERS.withdrawApplication(ctx, { type: 'withdrawApplication', roleId: 'banner-keeper' });
    groupSystem.onDayEnd!(ctx);
    expect(group.roles['banner-keeper'] ?? []).toEqual([]);
  });
});
