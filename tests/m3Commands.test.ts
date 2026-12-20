import { describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays } from '@/core/date';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { applyGroupFinance, financeBreakdown } from '@/sim/economy/groupFinance';
import { registerGroupMessages } from '@/sim/group/messages';
import { groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import {
  getCurvaView,
  getGroupDetail,
  getMemberProfile,
  getMembersTable,
  getOrgChart,
} from '@/sim/group/views';
import { getProtagonist } from '@/sim/members/people';
import { testContext, type TestContext } from './helpers';

/** The protagonist as a veteran card holder with the given role (taking the slot even when full). */
function withRole(ctx: TestContext, roleId: string) {
  const p = getProtagonist(ctx.world);
  grantProtagonistRole(ctx, 'card-holder');
  p.joinedOn = addDays(ctx.world.date, -3000);
  p.status.respect = 90;
  if (roleId === 'group-leader') {
    const g = ctx.world.groups[p.groupId!]!;
    for (const id of [...(g.roles['group-leader'] ?? [])]) removeRole(ctx.world, ctx.data, id, 'group-leader');
  }
  grantProtagonistRole(ctx, roleId);
  return { p, group: ctx.world.groups[p.groupId!]! };
}

const run = (ctx: TestContext, cmd: unknown) => executeCommand(ctx, cmd);

describe('leader commands: permissions by level (sez. 9.1)', () => {
  it('a level 0 protagonist cannot command a group', () => {
    const ctx = testContext();
    const other = Object.values(ctx.world.members).find((m) => m.groupId && m.id !== ctx.world.protagonistId)!;
    for (const cmd of [
      { type: 'discipline', memberId: other.id, action: 'warn' },
      { type: 'assignRole', memberId: other.id, roleId: 'flag-waver' },
      { type: 'setGroupLine', position: 1, intensity: 0 },
    ])
      expect(run(ctx, cmd)).toEqual({ ok: false, errorKey: 'error.group.notMember' });
  });

  it('a level 1 member is refused for level reasons', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'flag-waver');
    const other = group.memberIds.find((id) => id !== ctx.world.protagonistId)!;
    expect(run(ctx, { type: 'discipline', memberId: other, action: 'warn' })).toEqual({
      ok: false,
      errorKey: 'error.group.level',
    });
  });

  it('the leader assigns and removes roles directly', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'group-leader');
    const flag = group.roles['flag-waver'] ?? [];
    for (const id of [...flag]) removeRole(ctx.world, ctx.data, id, 'flag-waver');
    const target = ctx.world.members[group.roles['card-holder']![0]!]!;
    target.status.respect = 50;
    expect(run(ctx, { type: 'assignRole', memberId: target.id, roleId: 'flag-waver' })).toEqual({ ok: true });
    expect(target.roles).toContain('flag-waver');
    expect(group.roles['flag-waver']).toContain(target.id);
    expect(run(ctx, { type: 'removeRole', memberId: target.id, roleId: 'flag-waver' })).toEqual({ ok: true });
    expect(target.roles).not.toContain('flag-waver');
    expect(target.roles.length).toBeGreaterThan(0);
    expect(run(ctx, { type: 'assignRole', memberId: target.id, roleId: 'group-leader' })).toMatchObject({
      ok: false,
    });
  });

  it('discipline: warn, suspend, demote and expel with their costs', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'group-leader');
    const victim = ctx.world.members[group.roles['flag-waver']![0]!]!;
    const morale = victim.status.morale;
    expect(run(ctx, { type: 'discipline', memberId: victim.id, action: 'warn' })).toEqual({ ok: true });
    expect(victim.status.morale).toBeLessThan(morale);
    expect(run(ctx, { type: 'discipline', memberId: victim.id, action: 'suspend' })).toEqual({ ok: true });
    expect(Object.keys(ctx.world.flags).some((k) => k.startsWith('suspended.'))).toBe(true);
    expect(run(ctx, { type: 'discipline', memberId: victim.id, action: 'demote' })).toEqual({ ok: true });
    expect(victim.roles).toEqual(['card-holder']);
    const cohesion = group.stats.cohesion;
    expect(run(ctx, { type: 'discipline', memberId: victim.id, action: 'expel' })).toEqual({ ok: true });
    expect(victim.groupId).toBeNull();
    expect(group.memberIds).not.toContain(victim.id);
    expect(group.stats.cohesion).toBeLessThan(cohesion);
    // Cannot discipline the leader himself or someone of equal rank.
    expect(run(ctx, { type: 'discipline', memberId: ctx.world.protagonistId, action: 'warn' })).toMatchObject({
      ok: false,
    });
  });

  it('the group line moves with a cooldown', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'group-leader');
    const before = group.ideologyPush.position;
    expect(run(ctx, { type: 'setGroupLine', position: 1, intensity: 0 })).toEqual({ ok: true });
    expect(group.ideologyPush.position).toBe(before + 1);
    expect(run(ctx, { type: 'setGroupLine', position: 1, intensity: 0 })).toEqual({
      ok: false,
      errorKey: 'error.group.pushCooldown',
    });
  });

  it('a board member proposes an appointment: voted, with an inbox result and a cooldown', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'board-member');
    for (const id of [...(group.roles['pezza-keeper'] ?? [])]) removeRole(ctx.world, ctx.data, id, 'pezza-keeper');
    const candidate = ctx.world.members[group.memberIds.find((id) => ctx.world.members[id]!.roles.includes('banner-keeper'))!]!;
    candidate.status.respect = 80;
    candidate.joinedOn = addDays(ctx.world.date, -3000);
    candidate.yearsInGroup = 9;
    const inbox = ctx.world.inbox.length;
    const res = run(ctx, { type: 'proposeAppointment', memberId: candidate.id, roleId: 'pezza-keeper', vote: true });
    expect(res).toEqual({ ok: true });
    expect(ctx.world.inbox.length).toBe(inbox + 1);
    expect(ctx.world.inbox.at(-1)?.titleKey).toMatch(/^inbox\.group\.motion\.(approved|rejected)\.title$/);
    expect(run(ctx, { type: 'proposeAppointment', memberId: candidate.id, roleId: 'pezza-keeper', vote: true })).toEqual({
      ok: false,
      errorKey: 'error.group.motionCooldown',
    });
  });
});

describe('group cash (sez. 21)', () => {
  it('breakdown follows the balance and never drives the treasury below zero', () => {
    const ctx = testContext();
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const b = financeBreakdown(ctx.data, g, ctx.data.balance.economy.group.cardMonth);
    expect(b.cards).toBeGreaterThan(0);
    expect(financeBreakdown(ctx.data, g, 1).cards).toBe(0);
    expect(b.net).toBe(b.dues + b.bar + b.cards - b.rent - b.material);
    g.treasury = 0;
    g.hq = { level: 'full' };
    g.baseMembers = 0;
    g.memberIds = g.memberIds.slice(0, 3);
    applyGroupFinance(ctx.world, ctx.data, 1);
    expect(g.treasury).toBeGreaterThanOrEqual(0);
    const legal = g.legalFund;
    applyGroupFinance(ctx.world, ctx.data, 1);
    expect(g.legalFund).toBeGreaterThan(legal);
  });
});

describe('group messages', () => {
  it('turns bus events of the own group into inbox messages and news', () => {
    const ctx = testContext();
    registerGroupMessages(ctx);
    const g = ctx.world.groups[protagonistGroupId(ctx.world)!]!;
    const leader = groupLeaderId(g)!;
    const other = g.memberIds.find((id) => id !== leader && id !== ctx.world.protagonistId)!;
    ctx.bus.emit('group:leaderChanged', { groupId: g.id, from: leader, to: other });
    expect(ctx.world.inbox.at(-1)?.titleKey).toBe('groupMsg.leaderChanged.title');
    expect(ctx.world.news.at(-1)?.titleKey).toBe('groupMsg.leaderChanged.title');
    const n = ctx.world.inbox.length;
    ctx.bus.emit('group:founded', { groupId: g.id, founderId: other, splitFrom: g.id });
    expect(ctx.world.inbox.length).toBe(n);
  });
});

describe('M3 view models', () => {
  it('group detail, members table, org chart and curva', () => {
    const ctx = testContext();
    const { world, data } = ctx;
    const d = getGroupDetail(world, data);
    expect(d.size.total).toBe(d.size.detailed + d.size.base);
    expect(d.isHegemon).toBe(true);
    expect(d.permissions.member).toBe(false);
    expect(d.finance.monthly.net).toBe(
      d.finance.monthly.dues + d.finance.monthly.bar + d.finance.monthly.cards - d.finance.monthly.rent - d.finance.monthly.material,
    );
    const table = getMembersTable(world, data);
    expect(table.rows).toHaveLength(d.size.detailed);
    const org = getOrgChart(world, data);
    const leaderRole = org.roles.find((r) => r.roleId === 'group-leader')!;
    expect(leaderRole.holders).toHaveLength(1);
    expect(org.roles[0]!.level).toBe(5);
    const curva = getCurvaView(world);
    expect(curva.groups.filter((g) => g.hegemon)).toHaveLength(1);
    expect(curva.relations.length).toBeGreaterThan(0);
  });

  it('member profile shows hidden attributes as ranges until they are known', () => {
    const ctx = testContext();
    const id = ctx.world.groups[protagonistGroupId(ctx.world)!]!.memberIds[0]!;
    const profile = getMemberProfile(ctx.world, ctx.data, id);
    const values = Object.values(profile.hidden);
    expect(values.length).toBeGreaterThan(0);
    expect(values.some((h) => h.value === null && h.max >= h.min)).toBe(true);
    getProtagonist(ctx.world).knowledge[id] = 100;
    for (const h of Object.values(getMemberProfile(ctx.world, ctx.data, id).hidden)) expect(h.value).not.toBeNull();
  });

  it('the leader sees the actions available on a member', () => {
    const ctx = testContext();
    const { group } = withRole(ctx, 'group-leader');
    const target = group.memberIds.find((id) => id !== ctx.world.protagonistId)!;
    const profile = getMemberProfile(ctx.world, ctx.data, target);
    expect(profile.actions.discipline.expel).toBe(true);
    expect(profile.permissions?.level).toBe(5);
  });
});
