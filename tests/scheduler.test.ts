import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { EventBus } from '@/core/eventBus';
import { addAgendaEntry } from '@/core/agenda';
import { createWorld } from '@/core/world';
import { SYSTEM_ORDER } from '@/core/systemOrder';
import type { SimSystem, SystemHook } from '@/core/system';
import { realData } from './helpers';

const HOOKS: SystemHook[] = [
  'onDayStart',
  'onMatchday',
  'onDayEnd',
  'onWeekEnd',
  'onMonthEnd',
  'onSeasonEnd',
];

function recorder(id: string, log: string[]): SimSystem {
  const system: Record<string, unknown> = { id };
  for (const hook of HOOKS) {
    system[hook] = (ctx: { date: string }) => log.push(`${id}:${hook}:${ctx.date}`);
  }
  return system as unknown as SimSystem;
}

describe('scheduler', () => {
  it('runs hooks in system order with the documented day timing', () => {
    const log: string[] = [];
    const systems = [recorder('A', log), recorder('B', log)];
    const engine = GameEngine.newGame(1, realData(), { systems });
    expect(log).toEqual(['A:onDayStart:2026-07-01', 'B:onDayStart:2026-07-01']);

    log.length = 0;
    engine.advanceOneDay();
    expect(log).toEqual([
      'A:onDayEnd:2026-07-01',
      'B:onDayEnd:2026-07-01',
      'A:onDayStart:2026-07-02',
      'B:onDayStart:2026-07-02',
    ]);
  });

  it('fires matchday, week, month and season end hooks on the right days', () => {
    const data = realData();
    const world = createWorld(1, data);
    world.agenda = []; // drop the followed club's fixtures: only the test entry matters here
    addAgendaEntry(world, { date: '2026-07-03', kind: 'match', labelKey: 'interrupt.matchday', params: {} });
    const log: string[] = [];
    const engine = GameEngine.fromWorld(world, data, { systems: [recorder('A', log)] });
    while (engine.world.date !== '2027-07-01') engine.advanceOneDay();

    const ends = (hook: SystemHook) => log.filter((l) => l.includes(`:${hook}:`)).map((l) => l.split(':')[2]);
    expect(ends('onMatchday')).toEqual(['2026-07-03']);
    expect(log.indexOf('A:onMatchday:2026-07-03')).toBeLessThan(log.indexOf('A:onDayEnd:2026-07-03'));
    expect(ends('onWeekEnd')[0]).toBe('2026-07-05'); // first Sunday
    expect(ends('onWeekEnd')).toHaveLength(52);
    expect(ends('onMonthEnd')).toHaveLength(12);
    expect(ends('onMonthEnd')[0]).toBe('2026-07-31');
    expect(ends('onSeasonEnd')).toEqual(['2027-06-30']);
    const i = log.indexOf('A:onSeasonEnd:2027-06-30');
    expect(log[i - 1]).toBe('A:onMonthEnd:2027-06-30');
    expect(log[i + 1]).toBe('A:onDayStart:2027-07-01');
    expect(engine.world.season).toBe(2027);
    expect(engine.world.agenda).toHaveLength(0); // past entries pruned
  });

  it('SYSTEM_ORDER is the single registry and has unique ids', () => {
    const ids = SYSTEM_ORDER.map((s) => s.id);
    expect(ids).toContain('economy.monthlyReport');
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('EventBus', () => {
  it('delivers synchronously in subscription order and unsubscribes', () => {
    const bus = new EventBus<{ ping: { n: number } }>();
    const got: string[] = [];
    const off = bus.on('ping', ({ n }) => got.push(`a${n}`));
    bus.on('ping', ({ n }) => got.push(`b${n}`));
    bus.emit('ping', { n: 1 });
    off();
    bus.emit('ping', { n: 2 });
    expect(got).toEqual(['a1', 'b1', 'b2']);
  });
});
