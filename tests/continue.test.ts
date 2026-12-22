import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { addAgendaEntry } from '@/core/agenda';
import { pushMessage } from '@/core/inbox';
import { createWorld } from '@/core/world';
import type { SimSystem } from '@/core/system';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { continueUntil, dataWith, realData } from './helpers';

describe('Continue and interrupts', () => {
  it('starts at the configured date and stops at the monthly report', () => {
    const engine = GameEngine.newGame(1, realData());
    expect(engine.world.date).toBe('2026-07-01');
    expect(engine.world.season).toBe(2026);
    // Events or tasks may stop Continue earlier: the monthly report always stops it on 08-01.
    const res = continueUntil(engine, '2026-08-01');
    expect(res.snapshot.date).toBe('2026-08-01');
    expect(res.stoppedBy).toContain('importantMessage');
    const report = res.snapshot.inbox.find((m) => m.titleKey === 'inbox.monthlyReport.title');
    expect(report).toBeDefined();
    expect(res.snapshot.flags.hasImportantUnread).toBe(true);
    expect(res.interrupts.map((i) => i.refId)).toContain(report?.id);
  });

  it('respects disabled interrupts and the maxDays cap', () => {
    const data = dataWith((d) => {
      d.balance.time.continue.maxDays = 10;
      d.events = []; // a waiting decision would stop Continue whatever the settings
      d.tasks = [];
    });
    const engine = GameEngine.newGame(1, data);
    const r = engine.dispatch({
      type: 'updateSettings',
      settings: { interrupts: Object.fromEntries(INTERRUPT_REASONS.map((k) => [k, false])) },
    });
    expect(r.ok).toBe(true);
    const res = engine.continue();
    expect(res.stoppedBy).toEqual(['maxDays']);
    expect(res.daysAdvanced).toBe(10);
    expect(res.snapshot.date).toBe('2026-07-11');
  });

  it('stops on matchday and deadline agenda entries', () => {
    const data = realData();
    const world = createWorld(1, data);
    addAgendaEntry(world, { date: '2026-07-05', kind: 'match', labelKey: 'interrupt.matchday', params: {} });
    addAgendaEntry(world, {
      date: '2026-07-09',
      kind: 'deadline',
      labelKey: 'interrupt.deadline',
      params: {},
    });
    // Scheduler only: no system may add its own interrupts (events, tasks) on the fake matchday.
    const engine = GameEngine.fromWorld(world, data, { systems: [] });

    const first = engine.continue();
    expect(first.stoppedBy).toEqual(['matchday']);
    expect(first.snapshot.date).toBe('2026-07-05');
    expect(first.snapshot.flags.isMatchday).toBe(true);

    const second = engine.continue();
    expect(second.stoppedBy).toEqual(['deadline']);
    expect(second.snapshot.date).toBe('2026-07-09');
    expect(second.daysAdvanced).toBe(4);
  });

  it('a decision message interrupts with the decision reason', () => {
    const decider: SimSystem = {
      id: 'test.decider',
      onDayStart(ctx) {
        if (ctx.date === '2026-07-03') {
          pushMessage(ctx, {
            kind: 'decision',
            titleKey: 'interrupt.decision',
            bodyKey: 'interrupt.decision',
          });
        }
      },
    };
    const engine = GameEngine.newGame(1, realData(), { systems: [decider] });
    const res = engine.continue();
    expect(res.stoppedBy).toEqual(['decision']);
    expect(res.snapshot.date).toBe('2026-07-03');
    expect(res.snapshot.flags.hasPendingDecision).toBe(true);
  });

  it('an important message raised before the first continue() stops Continue', () => {
    const opener: SimSystem = {
      id: 'test.opener',
      onDayStart(ctx) {
        if (ctx.date === '2026-07-01') {
          pushMessage(ctx, { kind: 'info', titleKey: 'app.title', bodyKey: 'app.title', important: true });
        }
      },
    };
    // newGame runs onDayStart for 2026-07-01 outside continue(): the interrupt is queued.
    const engine = GameEngine.newGame(1, realData(), { systems: [opener] });
    const msgId = engine.world.inbox[0]?.id;
    expect(msgId).toBeDefined();
    const res = engine.continue();
    expect(res.stoppedBy).toEqual(['importantMessage']);
    expect(res.daysAdvanced).toBe(1);
    expect(res.interrupts[0]?.refId).toBe(msgId);
    // Drained: the next Continue is not stopped by the same interrupt again.
    expect(engine.continue().stoppedBy).toEqual(['maxDays']);
  });

  it('validates commands with zod', () => {
    const engine = GameEngine.newGame(1, realData());
    expect(engine.dispatch({ type: 'nope' })).toMatchObject({ ok: false, errorKey: 'error.command.invalid' });
    expect(engine.dispatch({ type: 'markMessageRead' })).toMatchObject({ ok: false });
    expect(engine.dispatch({ type: 'markMessageRead', messageId: 'msg-999' })).toMatchObject({
      ok: false,
      errorKey: 'error.command.messageNotFound',
    });
    const { snapshot } = engine.continue();
    const id = snapshot.inbox[0]?.id ?? '';
    expect(engine.dispatch({ type: 'markMessageRead', messageId: id })).toEqual({ ok: true });
    expect(engine.getSnapshot().unreadCount).toBe(snapshot.unreadCount - 1);
  });

  it('flags autosave when the configured boundary is crossed', () => {
    const engine = GameEngine.newGame(1, realData());
    expect(engine.getSnapshot().settings.autosave).toBe('weekly'); // default
    let due = false;
    for (let i = 0; i < 10 && !due; i++) due = engine.continue().autosaveDue; // a week boundary is crossed
    expect(due).toBe(true);
    engine.dispatch({ type: 'updateSettings', settings: { autosave: 'off' } });
    expect(engine.continue().autosaveDue).toBe(false);
  });

  it('keeps the inbox within maxMessages', () => {
    const data = dataWith((d) => {
      d.balance.inbox.maxMessages = 20;
      d.balance.time.continue.maxDays = 366;
    });
    const spammer: SimSystem = {
      id: 'test.spam',
      onDayStart(ctx) {
        pushMessage(ctx, { kind: 'info', titleKey: 'app.title', bodyKey: 'app.title' });
      },
    };
    const engine = GameEngine.newGame(1, data, { systems: [spammer] });
    engine.continue();
    expect(engine.world.inbox.length).toBe(20);
  });
});
