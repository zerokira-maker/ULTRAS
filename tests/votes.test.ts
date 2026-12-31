import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { fillVacancies, hasVacancyFor } from '@/sim/career/appointments';
import { CAREER_COMMAND_HANDLERS } from '@/sim/career/commands';
import { expulsionVote, MISCONDUCT_FLAG, reviewProtagonist } from '@/sim/career/discipline';
import {
  EXPELLED_FLAG_PREFIX,
  applicationBlockers,
  evaluateApplications,
  grantProtagonistRole,
} from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { considerProposals } from '@/sim/career/proposals';
import { runVote, voteBodyFor, voterUtility, votersFor } from '@/sim/career/votes';
import { groupLeaderId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { setRelation } from '@/sim/members/relations';
import { dataWith, testContext, type TestContext } from './helpers';
import { buildGroup, giveRole } from './m3helpers';

const quiet = () => dataWith((d) => (d.balance.career.votes.noise = 0));

/** The protagonist as a long-standing member of the M2 group with a level-3 background. */
function veteran(ctx: TestContext) {
  const p = getProtagonist(ctx.world);
  grantProtagonistRole(ctx, 'card-holder');
  grantProtagonistRole(ctx, 'choreo-officer');
  p.joinedOn = addDays(ctx.world.date, -2000);
  p.status.respect = 80;
  for (const k of ['creativity', 'leadership'] as const) p.attributes[k] = 18;
  return p;
}

describe('vote bodies and ballots', () => {
  it('maps levels and curva roles to their body', () => {
    const ctx = testContext();
    expect(voteBodyFor(ctx.data, 'flag-waver')).toBe('supervisor');
    expect(voteBodyFor(ctx.data, 'treasurer')).toBe('board');
    expect(voteBodyFor(ctx.data, 'vice-leader')).toBe('board');
    expect(voteBodyFor(ctx.data, 'group-leader')).toBe('assembly');
    expect(voteBodyFor(ctx.data, 'capo-ultras')).toBe('curva');
  });

  it('NPC voters prefer the candidate they like, ideology distance costs votes', () => {
    const ctx = testContext(quiet());
    const { group, members } = buildGroup(ctx, 6, { ideology: { axis: 'right', intensity: 80 } });
    const [x, y, ...voters] = members as [(typeof members)[0], (typeof members)[0], ...typeof members];
    for (const v of voters) {
      setRelation(ctx.world, v.id, x.id, 60);
      setRelation(ctx.world, v.id, y.id, -20);
    }
    const res = runVote(ctx, {
      groupId: group.id,
      roleId: 'group-leader',
      candidates: [x.id, y.id],
      body: 'assembly',
    });
    expect(res.winnerId).toBe(x.id);
    expect(res.tally[x.id]).toBeGreaterThan(res.tally[y.id] ?? 0);
    expect(res.ballots.every((b) => b.voterId !== x.id && b.voterId !== y.id)).toBe(true);
    const u0 = voterUtility(ctx.world, ctx.data, voters[0]!.id, x.id, 'group-leader');
    x.ideology = { axis: 'far_left', intensity: 80 };
    expect(voterUtility(ctx.world, ctx.data, voters[0]!.id, x.id, 'group-leader')).toBeLessThan(u0);
  });

  it('a single candidate needs a majority of yes ballots', () => {
    const ctx = testContext(quiet());
    const { group, members } = buildGroup(ctx, 5);
    const c = members[0]!;
    for (const m of members.slice(1)) setRelation(ctx.world, m.id, c.id, -100);
    const res = runVote(ctx, {
      groupId: group.id,
      roleId: 'group-leader',
      candidates: [c.id],
      body: 'assembly',
    });
    expect(res.winnerId).toBeNull();
    expect(res.no).toBeGreaterThan(0);
  });

  it('the board includes the leader with extra weight and historic figures', () => {
    const ctx = testContext();
    const { group, leader, members } = buildGroup(ctx, 3);
    members[0]!.historic = true;
    const voters = votersFor(ctx.world, ctx.data, group.id, 'treasurer', 'board');
    const cfg = ctx.data.balance.career.votes;
    expect(voters).toContainEqual({ id: leader.id, weight: cfg.leaderWeight });
    expect(voters).toContainEqual({ id: members[0]!.id, weight: cfg.historicWeight });
  });
});

/** Empties a role so that the group has a vacancy (generated groups are already staffed). */
function vacate(ctx: TestContext, groupId: string, roleId: string): void {
  const group = ctx.world.groups[groupId]!;
  for (const id of [...(group.roles[roleId] ?? [])]) removeRole(ctx.world, ctx.data, id, roleId);
}

describe('protagonist candidacies above level 2', () => {
  it('a level-3 application is decided by the board vote', () => {
    const ctx = testContext(quiet());
    const p = veteran(ctx);
    const group = ctx.world.groups[p.groupId!]!;
    vacate(ctx, group.id, 'choreo-head');
    expect(applicationBlockers(ctx.world, ctx.data, 'choreo-head')).toEqual([]);
    for (const id of group.memberIds) if (id !== p.id) setRelation(ctx.world, p.id, id, 90);
    CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'choreo-head' });
    ctx.setDate(addDays(ctx.world.date, 7));
    evaluateApplications(ctx);
    expect(p.roles[0]).toBe('choreo-head');
    expect(p.career.votes.at(-1)).toMatchObject({ roleId: 'choreo-head', body: 'board', winnerId: p.id });
    // The answer says who was for him.
    const verdict = p.career.verdicts!.at(-1)!;
    expect(verdict).toMatchObject({ roleId: 'choreo-head', won: true });
    expect(verdict.yes.length).toBeGreaterThan(0);
    expect(ctx.world.inbox.some((m) => m.refId === verdict.id)).toBe(true);
  });

  it('a hostile board rejects him', () => {
    const ctx = testContext(quiet());
    const p = veteran(ctx);
    const group = ctx.world.groups[p.groupId!]!;
    vacate(ctx, group.id, 'choreo-head');
    for (const id of group.memberIds) if (id !== p.id) setRelation(ctx.world, p.id, id, -100);
    CAREER_COMMAND_HANDLERS.applyForRole(ctx, { type: 'applyForRole', roleId: 'choreo-head' });
    ctx.setDate(addDays(ctx.world.date, 7));
    evaluateApplications(ctx);
    expect(p.roles[0]).toBe('choreo-officer');
    expect(ctx.world.inbox.at(-1)?.bodyKey).toMatch(/applicationRejected\.body\.(vote|outscored)/);
  });
});

describe('NPC offices, proposals, discipline', () => {
  it('fillVacancies promotes eligible NPCs top-down', () => {
    const ctx = testContext(quiet());
    const { group, members } = buildGroup(ctx, 10);
    for (const m of members) m.status.respect = 30;
    expect(hasVacancyFor(ctx.world, ctx.data, group, 'flag-waver')).toBe(true);
    const n = fillVacancies(ctx, group, { maxFills: 3, maxLevel: 1 });
    expect(n).toBe(3);
    expect(members.filter((m) => m.roles[0] !== 'card-holder')).toHaveLength(3);
  });

  it('an NPC decider proposes the protagonist; accepting grants a supervisor role', () => {
    const data = dataWith((d) => {
      d.balance.career.proposals = { ...d.balance.career.proposals, chancePerMonth: 1, scoreMargin: 0 };
    });
    const ctx = testContext(data);
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    p.status.respect = 90;
    for (const k of Object.keys(p.attributes) as (keyof typeof p.attributes)[]) p.attributes[k] = 18;
    for (const id of ctx.world.groups[p.groupId!]!.memberIds)
      if (id !== p.id) setRelation(ctx.world, p.id, id, 80);
    considerProposals(ctx);
    const pr = p.career.proposals[0]!;
    expect(pr).toBeDefined();
    expect(ctx.world.inbox.at(-1)?.refId).toBe(pr.id);
    expect(
      CAREER_COMMAND_HANDLERS.answerRoleProposal(ctx, {
        type: 'answerRoleProposal',
        proposalId: pr.id,
        accept: true,
      }),
    ).toEqual({ ok: true });
    expect(p.roles[0]).toBe(pr.roleId);
  });

  it('heavy misconduct gets the protagonist expelled; he is back at level 0 and cannot rejoin', () => {
    const ctx = testContext(quiet());
    const p = getProtagonist(ctx.world);
    grantProtagonistRole(ctx, 'card-holder');
    giveRole(ctx, p.id, 'drummer');
    const groupId = p.groupId!;
    for (const id of ctx.world.groups[groupId]!.memberIds)
      if (id !== p.id) setRelation(ctx.world, p.id, id, -50);
    ctx.world.flags[MISCONDUCT_FLAG] = ctx.data.balance.career.discipline.expulsion.misconductAt * 2;
    expect(expulsionVote(ctx, p.id, ctx.world.flags[MISCONDUCT_FLAG]!).expelled).toBe(true);
    reviewProtagonist(ctx);
    expect(p.groupId).toBeNull();
    expect(p.roles).toEqual(['curva-fan']);
    expect(ctx.world.groups[groupId]!.memberIds).not.toContain(p.id);
    expect(ctx.world.flags[EXPELLED_FLAG_PREFIX + groupId]).toBe(1);
    expect(ctx.world.inbox.at(-1)?.bodyKey).toBe('inbox.career.expelled.body');
    expect(groupLeaderId(ctx.world.groups[groupId]!)).not.toBe(p.id);
  });
});
