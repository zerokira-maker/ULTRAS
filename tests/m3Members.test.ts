import { describe, expect, it } from 'vitest';
import { applyAging } from '@/sim/members/growth';
import { hiddenAttributeView, updateKnowledge } from '@/sim/members/knowledge';
import { availabilityCap, monthlyLife, seasonDepartures } from '@/sim/members/life';
import { getProtagonist } from '@/sim/members/people';
import {
  changeRelation,
  decayRelations,
  dropMemberRelations,
  getRelation,
  getRelationLabel,
  pairKey,
  refreshRelationLabels,
  relationsOf,
  setRelation,
  setRelationLabel,
} from '@/sim/members/relations';
import { purgeFormerMembers, removeMemberFromGroup } from '@/sim/group/membership';
import { addDays } from '@/core/date';
import { dataWith, testContext } from './helpers';
import { buildGroup, giveRole } from './m3helpers';

describe('sparse social graph', () => {
  it('stores one symmetric edge per pair, 0 = no edge', () => {
    const ctx = testContext();
    const { members } = buildGroup(ctx, 3);
    const [a, b, c] = members.map((m) => m.id) as [string, string, string];
    const before = Object.keys(ctx.world.relations).length;
    setRelation(ctx.world, a, b, 30);
    expect(getRelation(ctx.world, b, a)).toBe(30);
    expect(ctx.world.relations[pairKey(a, b)]).toEqual({ value: 30 });
    expect(getRelation(ctx.world, a, c)).toBe(0);
    setRelation(ctx.world, a, c, 0);
    expect(Object.keys(ctx.world.relations).length).toBe(before + 1);
    expect(changeRelation(ctx.world, a, b, 500)).toBe(100);
    expect(relationsOf(ctx.world, b)).toEqual([{ otherId: a, value: 100, label: null }]);
  });

  it('decays weekly towards 0 and prunes small unlabelled edges; labels slow the decay', () => {
    const ctx = testContext();
    const cfg = ctx.data.balance.members.relations;
    const { members } = buildGroup(ctx, 3);
    const [a, b, c] = members.map((m) => m.id) as [string, string, string];
    setRelation(ctx.world, a, b, -10);
    setRelation(ctx.world, a, c, cfg.pruneBelow);
    setRelationLabel(ctx.world, b, c, 'friendship');
    setRelation(ctx.world, b, c, 10);
    decayRelations(ctx.world, ctx.data);
    const step = (v: number, factor = 1) => (cfg.decayPerWeek + cfg.decayRate * v) * factor;
    expect(getRelation(ctx.world, a, b)).toBeCloseTo(-10 + step(10), 1);
    expect(ctx.world.relations[pairKey(a, c)]).toBeUndefined();
    expect(getRelation(ctx.world, b, c)).toBeCloseTo(10 - step(10, cfg.labelledDecayFactor), 1);
  });

  it('labels follow the values with hysteresis; mentor is the senior member', () => {
    const ctx = testContext();
    const L = ctx.data.balance.members.relations.labels;
    const { leader, members } = buildGroup(ctx, 3);
    const [a, b] = members.map((m) => m.id) as [string, string];
    setRelation(ctx.world, a, b, L.friendshipAt);
    refreshRelationLabels(ctx.world, ctx.data);
    expect(getRelationLabel(ctx.world, a, b)).toBe('friendship');
    setRelation(ctx.world, a, b, L.friendshipAt - L.hysteresis / 2);
    refreshRelationLabels(ctx.world, ctx.data);
    expect(getRelationLabel(ctx.world, a, b)).toBe('friendship');
    setRelation(ctx.world, a, b, L.grudgeAt - 1);
    refreshRelationLabels(ctx.world, ctx.data);
    expect(getRelationLabel(ctx.world, a, b)).toBe('grudge');
    // Mentor: leader older and higher level than a card-holder.
    leader.age = members[2]!.age + L.mentorMinAgeGap + 1;
    setRelation(ctx.world, leader.id, members[2]!.id, L.mentorAt + 5);
    refreshRelationLabels(ctx.world, ctx.data);
    expect(getRelationLabel(ctx.world, leader.id, members[2]!.id)).toBe('mentor');
    expect(relationsOf(ctx.world, leader.id).find((r) => r.otherId === members[2]!.id)?.isMentor).toBe(true);
    dropMemberRelations(ctx.world, leader.id);
    expect(relationsOf(ctx.world, leader.id)).toEqual([]);
  });
});

describe('aging, life events, retirement', () => {
  it('aging rules apply in their age band', () => {
    const data = dataWith((d) => {
      d.balance.members.aging.rules = [
        { keys: ['pace'], fromAge: 30, toAge: 60, chance: 1, chancePerYear: 0, delta: -1 },
      ];
    });
    const ctx = testContext(data);
    const { members } = buildGroup(ctx, 2);
    const [young, old] = members as [(typeof members)[0], (typeof members)[0]];
    young.age = 25;
    old.age = 40;
    young.attributes.pace = 10;
    old.attributes.pace = 10;
    applyAging(data, ctx.rng, young);
    applyAging(data, ctx.rng, old);
    expect(young.attributes.pace).toBe(10);
    expect(old.attributes.pace).toBe(9);
  });

  it('a life event lowers availability through the cap; leaveChance 1 removes the member', () => {
    const data = dataWith((d) => {
      for (const k of ['marriage', 'child', 'illness'] as const)
        d.balance.members.life.events[k].chancePerMonth = 0;
      d.balance.members.life.events.workAway = {
        ...d.balance.members.life.events.workAway,
        chancePerMonth: 1,
        age: { min: 0, max: 99 },
        leaveChance: 0,
      };
      d.balance.members.attachment.leaveChancePerMonth = 0;
    });
    const ctx = testContext(data);
    const { group, members } = buildGroup(ctx, 2);
    monthlyLife(ctx, group);
    const m = members[0]!;
    expect(m.life.workAway).toBe(true);
    expect(m.status.availability).toBe(availabilityCap(data, m, ctx.world.date));
    expect(m.status.availability).toBe(100 + data.balance.members.life.events.workAway.availability);

    data.balance.members.life.events.workAway.leaveChance = 1;
    m.life.workAway = false;
    giveRole(ctx, m.id, 'flag-waver');
    monthlyLife(ctx, group);
    expect(m.groupId).toBeNull();
    expect(m.leftOn).toBe(ctx.world.date);
    expect(group.memberIds).not.toContain(m.id);
    expect(group.roles['flag-waver'] ?? []).not.toContain(m.id);
  });

  it('old respected members retire as historic figures, the others leave', () => {
    const data = dataWith((d) => {
      d.balance.members.retirement = { ...d.balance.members.retirement, fromAge: 40, baseChance: 1 };
      d.balance.members.abandonment.baseChance = 0;
      d.balance.members.abandonment.lowMoraleChance = 0;
      d.balance.members.abandonment.lowAttachmentChance = 0;
    });
    const ctx = testContext(data);
    const { group, members } = buildGroup(ctx, 2);
    const [legend, plain] = members as [(typeof members)[0], (typeof members)[0]];
    legend.age = 60;
    legend.status.respect = 90;
    legend.yearsInGroup = 20;
    plain.age = 60;
    plain.status.respect = 10;
    seasonDepartures(ctx, group);
    expect(legend.historic).toBe(true);
    expect(legend.roles).toEqual([]);
    expect(group.memberIds).toContain(legend.id);
    expect(plain.groupId).toBeNull();
  });

  it('former members are purged after the retention period unless referenced', () => {
    const ctx = testContext();
    const { members } = buildGroup(ctx, 2);
    const m = members[0]!;
    setRelation(ctx.world, m.id, members[1]!.id, 40);
    removeMemberFromGroup(ctx, m.id, 'quit');
    purgeFormerMembers(ctx);
    expect(ctx.world.members[m.id]).toBeDefined();
    ctx.setDate(addDays(ctx.world.date, 365 * ctx.data.balance.members.formerMembersRetentionSeasons + 1));
    purgeFormerMembers(ctx);
    expect(ctx.world.members[m.id]).toBeUndefined();
    expect(relationsOf(ctx.world, members[1]!.id)).toEqual([]);
  });
});

describe('hidden attribute knowledge', () => {
  it('starts as a range containing the value and becomes exact', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const groupId = p.career.affiliatedGroupId!;
    const other = ctx.world.groups[groupId]!.memberIds[0]!;
    const cfg = ctx.data.balance.members.knowledge;
    const value = ctx.world.members[other]!.hidden.honesty;
    const v0 = hiddenAttributeView(ctx.world, ctx.data, other, 'honesty');
    expect(v0.value).toBeNull();
    expect(v0.min).toBeLessThanOrEqual(value);
    expect(v0.max).toBeGreaterThanOrEqual(value);
    expect(v0.max - v0.min).toBeLessThanOrEqual(cfg.maxRangeWidth);
    updateKnowledge(ctx.world, ctx.data);
    expect(p.knowledge[other]).toBeGreaterThanOrEqual(cfg.sameGroup);
    const v1 = hiddenAttributeView(ctx.world, ctx.data, other, 'honesty');
    expect(v1.max - v1.min).toBeLessThanOrEqual(v0.max - v0.min);
    p.knowledge[other] = cfg.revealAt.honesty;
    expect(hiddenAttributeView(ctx.world, ctx.data, other, 'honesty')).toEqual({
      value,
      min: value,
      max: value,
    });
    expect(hiddenAttributeView(ctx.world, ctx.data, p.id, 'honesty').value).toBe(p.hidden.honesty);
  });
});
