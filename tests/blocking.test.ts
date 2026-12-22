import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import type { World } from '@/core/world';
import { assignTask } from '@/sim/career/tasks';
import type { Protagonist } from '@/sim/members/types';
import { answerPending, dataWithContent, realData, testContext } from './helpers';

/** One event with two choices, fired on the first morning it can. */
const DECISION = {
  id: 'test-choice',
  phase: 'morning',
  weight: 100,
  choices: [
    { id: 'yes', textKey: 'common.on', effects: [] },
    { id: 'no', textKey: 'common.off', effects: [] },
  ],
  defaultChoice: 'no',
  titleKey: 'app.title',
  bodyKey: 'app.title',
};

/** Continues (marking nothing) until a choice is waiting. */
function untilBlocked(engine: GameEngine): string {
  for (let i = 0; i < 400; i++) {
    const waiting = engine.getSnapshot().blockedBy;
    if (waiting) return waiting;
    engine.continue();
  }
  throw new Error('no choice ever came up');
}

describe('Continue waits for the protagonist to choose', () => {
  it('does not advance with a decision waiting, even with every interrupt off', () => {
    const engine = GameEngine.newGame(1, dataWithContent([DECISION]));
    engine.dispatch({
      type: 'updateSettings',
      settings: { interrupts: Object.fromEntries(INTERRUPT_REASONS.map((k) => [k, false])) },
    });
    const messageId = untilBlocked(engine);
    const date = engine.world.date;
    const hash = engine.stateHash();

    const res = engine.continue();
    expect(res.daysAdvanced).toBe(0);
    expect(res.stoppedBy).toEqual(['decision']);
    expect(res.interrupts).toEqual([{ reason: 'decision', refId: messageId }]);
    expect(engine.world.date).toBe(date);
    expect(engine.stateHash()).toBe(hash);

    expect(engine.dispatch({ type: 'resolveDecision', messageId, choiceId: 'yes' })).toEqual({ ok: true });
    expect(engine.getSnapshot().blockedBy).toBeNull();
    expect(engine.continue().daysAdvanced).toBeGreaterThan(0);
  });

  it('a task blocks only on its due date, until an approach is chosen or it is declined', () => {
    for (const answer of ['choose', 'decline'] as const) {
      const engine = GameEngine.newGame(2, dataWithContent([], realData().tasks));
      const world = engine.world as World;
      const ctx = testContext(dataWithContent([], realData().tasks));
      ctx.world = world;
      const task = assignTask(ctx, 'raffle-tickets', { force: true })!;
      expect(engine.getSnapshot().blockedBy).toBeNull();

      expect(untilBlocked(engine)).toBe(task.messageId);
      expect(world.date).toBe(task.dueOn);
      expect(engine.continue().daysAdvanced).toBe(0);

      const command =
        answer === 'choose'
          ? { type: 'chooseTaskApproach', taskId: task.id, approachId: 'friends' }
          : { type: 'declineTask', taskId: task.id };
      expect(engine.dispatch(command)).toEqual({ ok: true });
      expect(engine.getSnapshot().blockedBy).toBeNull();
      expect(engine.continue().daysAdvanced).toBeGreaterThan(0);
    }
  });

  it('a role proposal and a split offer block until answered, not those of another group', () => {
    const engine = GameEngine.newGame(3, dataWithContent([]));
    const world = engine.world as World;
    const p = world.members[world.protagonistId] as Protagonist;
    engine.continue();
    const messageId = world.inbox[0]!.id;
    const groupId = p.career.affiliatedGroupId!;
    const proposal = { id: 'prop-test', roleId: 'flag-waver', groupId, proposedBy: null, proposedOn: world.date, expiresOn: world.date, messageId };

    p.career.proposals = [{ ...proposal, groupId: 'grp-gone' }];
    expect(engine.getSnapshot().blockedBy).toBeNull();
    p.career.proposals = [proposal];
    expect(engine.getSnapshot().blockedBy).toBe(messageId);
    expect(engine.dispatch({ type: 'answerRoleProposal', proposalId: 'prop-test', accept: false })).toEqual({ ok: true });
    expect(engine.getSnapshot().blockedBy).toBeNull();

    p.career.splitOffer = { fromGroupId: groupId, toGroupId: null, factionId: 'fac-test', asLeader: true, expiresOn: world.date, messageId };
    expect(engine.getSnapshot().blockedBy).toBe(messageId);
    expect(engine.dispatch({ type: 'answerSplitOffer', accept: false })).toEqual({ ok: true });
    expect(engine.getSnapshot().blockedBy).toBeNull();
  });

  it('every choice that comes up in two seasons can be answered (no dead end)', () => {
    for (const seed of [5, 4242]) {
      const engine = GameEngine.newGame(seed, realData());
      let answered = 0;
      for (let i = 0; i < 3000 && engine.world.date < '2028-07-01'; i++) {
        if (answerPending(engine)) answered++;
        else engine.continue();
      }
      expect(engine.world.date >= '2028-07-01').toBe(true);
      expect(answered).toBeGreaterThan(20);
      // Nothing was decided behind the protagonist's back.
      expect(engine.world.inbox.filter((m) => m.resolution?.auto)).toEqual([]);
    }
  }, 120_000);
});
