import { describe, expect, it } from 'vitest';
import { pushMessage } from '@/core/inbox';
import { assignRole } from '@/sim/career/roles';
import { buildSnapshot } from '@/core/snapshot';
import { assignTask } from '@/sim/career/tasks';
import { fireChainedEvent } from '@/sim/events/engine';
import { addMemberToGroup, removeMemberFromGroup } from '@/sim/group/membership';
import { fullName, getProtagonist } from '@/sim/members/people';
import { splitNames } from '@/ui/components/splitNames';
import { uiStore } from '@/ui/uiStore';
import { buildGroup } from './m3helpers';
import { realData, testContext } from './helpers';

function inGroup() {
  const ctx = testContext(realData(), 3);
  const p = getProtagonist(ctx.world);
  if (p.groupId) removeMemberFromGroup(ctx, p.id, 'switched');
  const built = buildGroup(ctx, 10);
  addMemberToGroup(ctx.world, p.id, built.group.id);
  p.career.affiliatedGroupId = built.group.id;
  return { ctx, p, ...built };
}

describe('names inside sentences (P1)', () => {
  const rossi = { id: 'a', name: 'Marco Rossi' };
  const rossini = { id: 'b', name: 'Marco Rossini' };

  it('cuts the sentence around every name, the longest first', () => {
    expect(splitNames('Marco Rossini e Marco Rossi. Poi Marco Rossi.', [rossi, rossini])).toEqual([
      { text: 'Marco Rossini', person: rossini },
      { text: ' e ' },
      { text: 'Marco Rossi', person: rossi },
      { text: '. Poi ' },
      { text: 'Marco Rossi', person: rossi },
      { text: '.' },
    ]);
  });

  it('leaves a sentence with nobody in it alone', () => {
    expect(splitNames('Nessun nome.', [rossi])).toEqual([{ text: 'Nessun nome.' }]);
    expect(splitNames('Nessun nome.', [])).toEqual([{ text: 'Nessun nome.' }]);
  });
});

describe('messages remember who they name (P1)', () => {
  it('a task message carries who assigned it', () => {
    const { ctx } = inGroup();
    const task = assignTask(ctx, 'raffle-tickets', { force: true })!;
    const message = ctx.world.inbox.find((m) => m.id === task.messageId)!;
    const supervisor = ctx.world.members[task.assignedBy!]!;
    expect(message.people).toContainEqual({ id: supervisor.id, name: fullName(supervisor) });
    expect(message.people!.map((x) => x.id)).not.toContain(ctx.world.protagonistId);
  });

  it('an event message carries its characters', () => {
    const { ctx, group } = inGroup();
    assignRole(ctx.world, ctx.data, ctx.world.protagonistId, 'card-holder', group.id);
    group.stats.cohesion = 40;
    expect(fireChainedEvent(ctx, 'sp-ultimatum', { actors: {}, params: {}, eventId: '' }, 0)).toBe(true);
    const decision = ctx.world.events.pending[0]!;
    const message = ctx.world.inbox.find((m) => m.id === decision.messageId)!;
    expect(message.people!.map((x) => x.id)).toEqual(
      expect.arrayContaining([decision.scope.actors.rebel, decision.scope.actors.peer]),
    );
  });

  it('the snapshot adds the group of today, what the face needs, and drops those who are gone', () => {
    const { ctx, group, members } = inGroup();
    const [stays, gone] = members;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.title',
      bodyKey: 'inbox.title',
      people: [
        { id: stays!.id, name: fullName(stays!) },
        { id: gone!.id, name: fullName(gone!) },
      ],
    });
    delete ctx.world.members[gone!.id];
    expect(buildSnapshot(ctx.world, ctx.data).inbox[0]!.people).toEqual([
      { id: stays!.id, name: fullName(stays!), groupId: group.id, look: { age: stays!.age, gender: stays!.gender } },
    ]);
  });
});

describe('the way back to the message (P1)', () => {
  it('is kept from profile to profile and forgotten on leaving', () => {
    uiStore.getState().setScreen('inbox');
    uiStore.getState().openMember('mem-1', 'grp-1', 'msg-7');
    uiStore.getState().openMember('mem-2', 'grp-1');
    expect(uiStore.getState()).toMatchObject({ memberId: 'mem-2', returnMessageId: 'msg-7' });
    uiStore.getState().setScreen('group');
    expect(uiStore.getState().returnMessageId).toBeNull();
    uiStore.getState().openMember('mem-1', 'grp-1');
    expect(uiStore.getState().returnMessageId).toBeNull();
  });
});
