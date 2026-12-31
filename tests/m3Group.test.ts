import { describe, expect, it } from 'vitest';
import { CAREER_COMMAND_HANDLERS } from '@/sim/career/commands';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { holdAssembly, leaderApproval } from '@/sim/group/assembly';
import { cohesionTerms, updateCohesion } from '@/sim/group/cohesion';
import { monthOfFactions } from '@/sim/group/demands';
import { recomputeFactions } from '@/sim/group/factions';
import { getDecision } from '@/sim/events/views';
import { resolveDecision } from '@/sim/events/engine';
import { moveMemberToGroup } from '@/sim/group/membership';
import { groupLeaderId } from '@/sim/group/queries';
import { runRecruitment } from '@/sim/group/recruitment';
import { checkSplit, foundGroup } from '@/sim/group/split';
import { computeHegemon, updateHegemony } from '@/sim/curva/hegemony';
import { getCurvaRelation, updateCurvaRelations } from '@/sim/curva/relations';
import { curvaGroups } from '@/sim/curva/queries';
import { getProtagonist } from '@/sim/members/people';
import { setRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { dataWith, testContext, type TestContext } from './helpers';
import { buildGroup } from './m3helpers';

/** Two hostile cliques inside one group: [leader + A...] and [B...]. */
function twoCliques(ctx: TestContext, size = 5) {
  const built = buildGroup(ctx, size * 2);
  const a = [built.leader, ...built.members.slice(0, size)];
  const b = built.members.slice(size);
  const link = (xs: Member[], v: number) => {
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) setRelation(ctx.world, xs[i]!.id, xs[j]!.id, v);
  };
  link(a, 80);
  link(b, 80);
  for (const x of a) for (const y of b) setRelation(ctx.world, x.id, y.id, -60);
  return { ...built, a, b };
}

describe('factions and cohesion', () => {
  it('finds two hostile factions with a stable id and a high tension', () => {
    const ctx = testContext();
    const { group, a, b } = twoCliques(ctx);
    const factions = recomputeFactions(ctx.world, ctx.data, group);
    expect(factions).toHaveLength(2);
    const fa = factions.find((f) => f.memberIds.includes(a[0]!.id))!;
    const fb = factions.find((f) => f.memberIds.includes(b[0]!.id))!;
    expect(new Set(fa.memberIds)).toEqual(new Set(a.map((m) => m.id)));
    expect(new Set(fb.memberIds)).toEqual(new Set(b.map((m) => m.id)));
    expect(a[0]!.factionId).toBe(fa.id);
    expect(group.factionTension).toBeGreaterThan(30);
    expect(fa.strength + fb.strength).toBeCloseTo(1, 2);
    const again = recomputeFactions(ctx.world, ctx.data, group);
    expect(again.map((f) => f.id).sort()).toEqual([fa.id, fb.id].sort());
  });

  it('cohesion moves towards the weighted target of its terms', () => {
    const ctx = testContext();
    const { group } = twoCliques(ctx);
    recomputeFactions(ctx.world, ctx.data, group);
    const t = cohesionTerms(ctx.world, ctx.data, group);
    const w = ctx.data.balance.group.cohesion.weights;
    const expected =
      (w.relations * t.relations +
        w.results * t.results +
        w.morale * t.morale +
        w.factions * t.factions +
        w.ideology * t.ideology) /
      (w.relations + w.results + w.morale + w.factions + w.ideology);
    expect(t.target).toBeCloseTo(expected, 0);
    expect(t.factions).toBeCloseTo(100 - group.factionTension, 1);
    const before = group.stats.cohesion;
    updateCohesion(ctx.world, ctx.data, group);
    const inertia = ctx.data.balance.group.cohesion.inertia;
    expect(group.stats.cohesion).toBeCloseTo(before + (t.target - before) * inertia, 0);
  });
});

describe('splits and foundations', () => {
  const splitData = () =>
    dataWith((d) => {
      d.balance.group.split = {
        ...d.balance.group.split,
        baseChance: 1,
        maxCohesion: 100,
        minTension: 0,
        minGroupSize: 4,
        minFactionStrength: 0.05,
      };
    });

  it('a strong dissident faction founds a new group in the curva', () => {
    const ctx = testContext(splitData());
    const { group, leader, b } = twoCliques(ctx);
    recomputeFactions(ctx.world, ctx.data, group);
    const fresh = checkSplit(ctx, group)!;
    expect(fresh).not.toBeNull();
    expect(fresh.splitFrom).toBe(group.id);
    expect(new Set(fresh.memberIds)).toEqual(new Set(b.map((m) => m.id)));
    expect(groupLeaderId(fresh)).toBeTruthy();
    expect(group.memberIds).toContain(leader.id);
    for (const m of b) expect(m.groupId).toBe(fresh.id);
    expect(getCurvaRelation(ctx.world, ctx.world.followedClubId, group.id, fresh.id)?.value).toBe(
      ctx.data.balance.group.curva.relations.afterSplit.value,
    );
    expect(curvaGroups(ctx.world, ctx.world.followedClubId).map((g) => g.id)).toContain(fresh.id);
    expect(checkSplit(ctx, group)).toBeNull(); // cooldown
  });

  it('the protagonist leading the faction gets an offer and founds the group only if he accepts', () => {
    const ctx = testContext(splitData());
    const { group, b } = twoCliques(ctx);
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    // Move the protagonist into the test group and make him the clique's most influential member.
    ctx.world.groups[p.groupId!]!.memberIds = ctx.world.groups[p.groupId!]!.memberIds.filter(
      (id) => id !== p.id,
    );
    p.groupId = group.id;
    group.memberIds.push(p.id);
    p.career.affiliatedGroupId = group.id;
    p.status.respect = 100;
    for (const m of b) setRelation(ctx.world, p.id, m.id, 90);
    recomputeFactions(ctx.world, ctx.data, group);
    expect(checkSplit(ctx, group)).toBeNull();
    expect(p.career.splitOffer?.asLeader).toBe(true);
    expect(CAREER_COMMAND_HANDLERS.answerSplitOffer(ctx, { type: 'answerSplitOffer', accept: true })).toEqual(
      { ok: true },
    );
    expect(p.groupId).not.toBe(group.id);
    const fresh = ctx.world.groups[p.groupId!]!;
    expect(groupLeaderId(fresh)).toBe(p.id);
    expect(p.roles).toEqual(['group-leader']);
  });

  it('foundGroup: a founder outside any group becomes the leader of a small group', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const { members } = buildGroup(ctx, 3);
    const g = foundGroup(ctx, p.id, [members[0]!.id]);
    expect(groupLeaderId(g)).toBe(p.id);
    expect(g.memberIds).toEqual([p.id, members[0]!.id]);
    expect(members[0]!.roles).toEqual(['card-holder']);
    expect(p.career.affiliatedGroupId).toBe(g.id);
  });
});

describe('membership cycle', () => {
  it('July recruitment adds detailed members up to the cap, the rest as base members', () => {
    const data = dataWith((d) => {
      d.balance.group.recruitment = {
        ...d.balance.group.recruitment,
        base: 10,
        respectFactor: 0,
        reputationFactor: 0,
        imageFactor: 0,
        noise: 0,
        ideologyReject: 0,
        baseMembersDrift: 0,
      };
      d.balance.group.size.maxDetailedMembers.otherGroups = 6;
    });
    const ctx = testContext(data);
    const { group } = buildGroup(ctx, 3);
    const report = runRecruitment(ctx, group);
    expect(report).toEqual({ candidates: 10, joined: 10, detailed: 2 });
    expect(group.memberIds).toHaveLength(6);
    expect(group.baseMembers).toBe(8);
    const recruit = ctx.world.members[group.memberIds[5]!]!;
    expect(recruit.roles).toEqual(['card-holder']);
    expect(group.roles['card-holder']).toContain(recruit.id);
  });

  it('the assembly replaces a leader the group no longer follows', () => {
    const ctx = testContext(dataWith((d) => (d.balance.career.votes.noise = 0)));
    const { group, leader, members } = buildGroup(ctx, 8);
    const challenger = members[0]!;
    challenger.status.respect = 95;
    challenger.roles = ['vice-leader'];
    group.roles['vice-leader'] = [challenger.id];
    group.roles['card-holder'] = group.roles['card-holder']!.filter((id) => id !== challenger.id);
    for (const m of members) {
      setRelation(ctx.world, m.id, leader.id, -90);
      if (m !== challenger) setRelation(ctx.world, m.id, challenger.id, 90);
    }
    expect(leaderApproval(ctx, group)!).toBeLessThan(ctx.data.balance.group.assembly.reviewBelow);
    holdAssembly(ctx, group);
    expect(groupLeaderId(group)).toBe(challenger.id);
    expect(leader.roles).not.toContain('group-leader');
    expect(group.lastAssemblyOn).toBe(ctx.world.date);
  });
});

describe('curva', () => {
  it('hegemony goes to the most respected group, with hysteresis', () => {
    const ctx = testContext();
    const club = ctx.world.followedClubId;
    const first = ctx.world.fanbases[club]!.hegemonGroupId!;
    const { group } = buildGroup(ctx, 3, { respect: ctx.world.groups[first]!.stats.respect + 2 });
    expect(computeHegemon(ctx.world, ctx.data, club)).toBe(first); // within the margin
    group.stats.respect =
      ctx.world.groups[first]!.stats.respect + ctx.data.balance.group.curva.hegemonyMargin + 1;
    updateHegemony(ctx, club);
    expect(ctx.world.fanbases[club]!.hegemonGroupId).toBe(group.id);
  });

  it('opposite intense ideologies push two groups of the curva into conflict', () => {
    const ctx = testContext();
    const club = ctx.world.followedClubId;
    const a = buildGroup(ctx, 3, { ideology: { axis: 'far_left', intensity: 100 } }).group;
    const b = buildGroup(ctx, 3, { ideology: { axis: 'far_right', intensity: 100 } }).group;
    for (let i = 0; i < 24; i++) updateCurvaRelations(ctx.world, ctx.data, club);
    expect(getCurvaRelation(ctx.world, club, a.id, b.id)?.type).toBe('conflict');
  });

  it('decision B: at level 0 the protagonist can switch group; a sympathizer starts again', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    const other = buildGroup(ctx, 3).group;
    grantProtagonistRole(ctx, 'sympathizer', 'ladder');
    expect(CAREER_COMMAND_HANDLERS.switchGroup(ctx, { type: 'switchGroup', groupId: other.id })).toEqual({
      ok: true,
    });
    expect(p.career.affiliatedGroupId).toBe(other.id);
    expect(p.roles).toEqual(['curva-fan']);
    expect(p.career.hubVisits.career).toBe(0);
    grantProtagonistRole(ctx, 'card-holder');
    const back = Object.keys(ctx.world.groups).find((id) => id !== other.id)!;
    expect(CAREER_COMMAND_HANDLERS.switchGroup(ctx, { type: 'switchGroup', groupId: back })).toMatchObject({
      errorKey: 'error.career.alreadyMember',
    });
  });
});

describe('what the factions ask', () => {
  it('a demand reaches the protagonist; the answer moves the mood, which lasts to the next month', () => {
    const ctx = testContext(dataWith((d) => {
      d.balance.group.demands.chancePerMonth = 1;
      d.balance.group.demands.minStrength = 0;
    }));
    const { group, leader, members } = buildGroup(ctx, 8);
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    moveMemberToGroup(ctx, p.id, group.id, 'switched');
    p.career.affiliatedGroupId = group.id;
    if (p.roles.length === 0) grantProtagonistRole(ctx, 'card-holder');
    const clan = members.slice(0, 5);
    for (const a of clan) for (const b of clan) if (a !== b) setRelation(ctx.world, a.id, b.id, 90);
    for (const m of members) setRelation(ctx.world, m.id, leader.id, -60);
    recomputeFactions(ctx.world, ctx.data, group);
    monthOfFactions(ctx, group);
    const demand = group.demand!;
    expect(demand).toBeTruthy();
    expect(getDecision(ctx.world, ctx.data, demand.messageId)!.choices.map((c) => c.id)).toEqual(['back', 'stay', 'against']);
    expect(resolveDecision(ctx, demand.messageId, 'against').ok).toBe(true);
    expect(group.demand).toBeNull();
    const mood = ctx.world.factions[demand.factionId]!.mood!;
    expect(mood).toBeLessThan(0);
    recomputeFactions(ctx.world, ctx.data, group);
    expect(ctx.world.factions[demand.factionId]!.mood).toBe(mood);
    monthOfFactions(ctx, group);
    // One at a time, and not again so soon.
    expect(group.demand).toBeNull();
  });
});
