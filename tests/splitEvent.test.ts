import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { EventBus } from '@/core/eventBus';
import { Rng } from '@/core/rng';
import type { SimContext, SimEvents } from '@/core/system';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { assignRole } from '@/sim/career/roles';
import { getCurvaRelation, updateCurvaRelations } from '@/sim/curva/relations';
import { nextMatch } from '@/sim/events/context';
import { fireChainedEvent, resolveDecision, runScheduled } from '@/sim/events/engine';
import { addMemberToGroup, removeMemberFromGroup } from '@/sim/group/membership';
import { activeGroups, groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { buildGroup } from './m3helpers';
import { continueUntil, dataWith, realData, testContext, type TestContext } from './helpers';

const NO_PARENT = { actors: {}, params: {}, eventId: '' };

function fireUltimatum(ctx: SimContext) {
  expect(fireChainedEvent(ctx, 'sp-ultimatum', NO_PARENT, 0)).toBe(true);
  const decision = ctx.world.events.pending.find((d) => d.eventId === 'sp-ultimatum')!;
  return { rebelId: decision.scope.actors.rebel!, peerId: decision.scope.actors.peer!, messageId: decision.messageId };
}

/** Protagonist as card-holder of a low-cohesion group of 32. No calendar: a split happens at once. */
function ultimatum(seed: number, data = realData()) {
  const ctx = testContext(data, seed);
  ctx.world.agenda = [];
  const p = getProtagonist(ctx.world);
  if (p.groupId) removeMemberFromGroup(ctx, p.id, 'switched');
  const { group } = buildGroup(ctx, 30, { respect: 60 });
  addMemberToGroup(ctx.world, p.id, group.id);
  assignRole(ctx.world, ctx.data, p.id, 'card-holder', group.id);
  p.career.affiliatedGroupId = group.id;
  group.stats.cohesion = 40;
  return { ctx, p, group, ...fireUltimatum(ctx) };
}

function split(ctx: TestContext, fromGroupId: string) {
  return activeGroups(ctx.world).find((g) => g.splitFrom === fromGroupId) ?? null;
}

/** A real game, protagonist just admitted to the group he frequents. */
function inGame(seed: number) {
  const data = realData();
  const engine = GameEngine.newGame(seed, data);
  const ctx: SimContext = {
    world: engine.world,
    data,
    rng: Rng.fromSeed(seed),
    bus: new EventBus<SimEvents>(),
    date: engine.world.date,
    interrupt() {},
  };
  grantProtagonistRole(ctx, 'card-holder');
  const group = engine.world.groups[protagonistGroupId(engine.world)!]!;
  group.stats.cohesion = 40;
  return { engine, ctx, data, group, ...fireUltimatum(ctx) };
}

describe('the split announced by sp-ultimatum (P9)', () => {
  it.each(['stay', 'follow'])('happens the day after the next match (%s)', (choice) => {
    const { engine, ctx, data, group, rebelId, peerId, messageId } = inGame(1);
    const me = engine.world.protagonistId;
    const match = nextMatch(engine.world, data)!;
    const before = activeGroups(engine.world).length;
    const size = group.memberIds.length;
    expect(resolveDecision(ctx, messageId, choice).ok).toBe(true);
    expect(activeGroups(engine.world).length).toBe(before);

    continueUntil(engine, match.date);
    expect(activeGroups(engine.world).length).toBe(before);
    continueUntil(engine, addDays(match.date, 1));
    const fresh = activeGroups(engine.world).find((g) => g.splitFrom === group.id)!;
    expect(fresh).toBeDefined();
    expect(engine.world.members[rebelId]!.groupId).toBe(fresh.id);
    expect(groupLeaderId(fresh)).toBe(rebelId);
    expect(engine.world.members[peerId]!.groupId).toBe(group.id);
    expect(engine.world.members[me]!.groupId).toBe(choice === 'follow' ? fresh.id : group.id);
    const walkedOut = fresh.memberIds.filter((id) => id !== me).length;
    expect(walkedOut / size).toBeGreaterThan(0.15);
    expect(walkedOut / size).toBeLessThan(0.4);
    expect(engine.world.inbox.some((m) => m.titleKey === 'groupMsg.split.title')).toBe(true);
  }, 60_000);

  it('does not happen if the rebel has left the group before the match', () => {
    const { engine, ctx, data, rebelId, messageId } = inGame(1);
    const match = nextMatch(engine.world, data)!;
    const before = activeGroups(engine.world).length;
    resolveDecision(ctx, messageId, 'stay');
    removeMemberFromGroup(ctx, rebelId, 'quit');
    continueUntil(engine, addDays(match.date, 1));
    expect(activeGroups(engine.world).length).toBe(before);
    expect(engine.world.events.scheduled.some((s) => s.scope.eventId === 'sp-ultimatum')).toBe(false);
  }, 60_000);

  it('a successful mediation keeps everybody in, a failed one does not', () => {
    const seen = new Set<boolean>();
    for (let seed = 1; seed <= 40 && seen.size < 2; seed++) {
      const { ctx, p, group, messageId } = ultimatum(seed);
      for (const key of ['negotiation', 'leadership', 'charisma'] as const) p.attributes[key] = 12;
      resolveDecision(ctx, messageId, 'mediate');
      const mediated = ctx.world.flags['mediated-split'] !== undefined;
      seen.add(mediated);
      expect(split(ctx, group.id) === null).toBe(mediated);
      expect(p.groupId).toBe(group.id);
    }
    expect(seen.size).toBe(2);
  });

  it('the reunion offer flag appears months after a split you stayed out of, never if you went', () => {
    for (const [choice, expected] of [['stay', true], ['follow', false]] as const) {
      const { ctx, messageId } = ultimatum(2);
      resolveDecision(ctx, messageId, choice);
      expect(ctx.world.flags['split-left-behind']).toBeUndefined();
      ctx.setDate(addDays(ctx.world.date, 90));
      runScheduled(ctx);
      expect(ctx.world.flags['split-left-behind'] !== undefined).toBe(expected);
    }
  });
});

describe('rivalry after a split (P9)', () => {
  function relationOverTime(data = realData(), seed = 1) {
    const { ctx, group, messageId } = ultimatum(seed, data);
    resolveDecision(ctx, messageId, 'stay');
    const fresh = split(ctx, group.id)!;
    return Array.from({ length: 49 }, () => {
      const r = { ...getCurvaRelation(ctx.world, group.clubId, group.id, fresh.id)! };
      updateCurvaRelations(ctx.world, ctx.data, group.clubId);
      return r;
    });
  }

  it('is usually a lasting one: open conflict for about a year, tension for years', () => {
    const data = dataWith((d) => {
      d.balance.group.curva.relations.afterSplit.rivalryChance = 1;
    });
    const months = relationOverTime(data);
    console.log(months.map((r, i) => `${i}:${r.value}:${r.type}`).join('  '));
    expect(months[0]!.type).toBe('conflict');
    expect(months[10]!.type).toBe('conflict');
    expect(months[18]!.type).toBe('tension');
    expect(months[24]!.type).toBe('tension');
    expect(months[48]!.grudge).toBeUndefined();
    expect(months[48]!.value).toBeGreaterThanOrEqual(0);
  });

  it('now and then is not there at all', () => {
    const data = dataWith((d) => {
      d.balance.group.curva.relations.afterSplit.rivalryChance = 0;
    });
    const months = relationOverTime(data);
    expect(months[0]!.type).toBe('coexistence');
    expect(months[0]!.grudge).toBeUndefined();
  });

  it('comes in about 4 splits out of 5', () => {
    let bitter = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { ctx, group, messageId } = ultimatum(seed);
      resolveDecision(ctx, messageId, 'stay');
      if (getCurvaRelation(ctx.world, group.clubId, group.id, split(ctx, group.id)!.id)!.type === 'conflict') bitter++;
    }
    expect(bitter).toBeGreaterThan(65);
    expect(bitter).toBeLessThan(92);
  }, 60_000);
});
