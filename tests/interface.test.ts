/** Feedback of the interface (sez. 26.2): changes, order of the tables, bands, Continue, notices, deadlines, contrast. */
import { describe, expect, it } from 'vitest';
import type { AgendaEntry, InboxMessage } from '@/core/world';
import type { TaskView } from '@/sim/career/views';
import clubs from '@/data/world/clubs.json';
import { PRESENTATION } from '@/data/presentation';
import { interfaceSchema } from '@/data/schemas/presentation';
import { accentFor, contrastRatio } from '@/ui/accent';
import { ChangeMemory, toneOf } from '@/ui/changes';
import { bandOf } from '@/ui/components/bands';
import { nextSort, sortRows, type SortColumns } from '@/ui/components/sorting';
import { continueState, deadlines, nextAppointment, noticeOf } from '@/ui/shell/logic';
import { SCREENS } from '@/ui/uiStore';
import { relationBand } from '@/ui/screens/society/logic';

describe('what has changed', () => {
  it('says nothing of a value seen for the first time', () => {
    expect(new ChangeMemory().observe(1, 'cash', 100, 'd1')).toBeNull();
  });

  it('gives the difference, the same one however many times it is asked', () => {
    const m = new ChangeMemory();
    m.observe(1, 'cash', 100, 'd1');
    const change = m.observe(1, 'cash', 80, 'd2');
    expect(change).toEqual({ from: 100, delta: -20, serial: 1 });
    expect(m.observe(1, 'cash', 80, 'd2')).toEqual(change);
  });

  it('forgets the difference when time goes on and the value does not move', () => {
    const m = new ChangeMemory();
    m.observe(1, 'cash', 100, 'd1');
    m.observe(1, 'cash', 80, 'd2');
    expect(m.observe(1, 'cash', 80, 'd3')).toBeNull();
    expect(m.observe(1, 'cash', 90, 'd3')).toMatchObject({ from: 80, delta: 10 });
  });

  it('never compares two games', () => {
    const m = new ChangeMemory();
    m.observe(1, 'cash', 100, 'd1');
    expect(m.observe(2, 'cash', 900, 'd1')).toBeNull();
    expect(m.observe(1, 'cash', 100, 'd1')).toBeNull();
  });

  it('lights a change once', () => {
    const m = new ChangeMemory();
    m.observe(1, 'cash', 100, 'd1');
    const serial = m.observe(1, 'cash', 80, 'd2')?.serial ?? 0;
    expect(m.isNew(serial)).toBe(true);
    m.markPlayed(serial);
    expect(m.isNew(serial)).toBe(false);
  });

  it('is green when it is better for the protagonist, not when it is higher', () => {
    expect(toneOf(5, 'higher')).toBe('better');
    expect(toneOf(-5, 'higher')).toBe('worse');
    expect(toneOf(5, 'lower')).toBe('worse');
    expect(toneOf(-5, 'lower')).toBe('better');
    expect(toneOf(5, 'neither')).toBe('neutral');
  });
});

describe('order of the rows', () => {
  interface Row {
    id: number;
    name: string;
    n: number | null;
  }
  const rows: Row[] = [
    { id: 1, name: 'b', n: null },
    { id: 2, name: 'a', n: 5 },
    { id: 3, name: 'c', n: 9 },
    { id: 4, name: 'a', n: 5 },
  ];
  const columns: SortColumns<Row, 'name' | 'n'> = {
    name: { value: (r) => r.name, dir: 'asc' },
    n: { value: (r) => r.n, dir: 'desc' },
  };
  const ids = (key: 'name' | 'n', dir: 'asc' | 'desc') => sortRows(rows, columns, { key, dir }).map((r) => r.id);

  it('keeps the order given until a header is pressed, and does not touch the rows', () => {
    expect(sortRows(rows, columns, null).map((r) => r.id)).toEqual([1, 2, 3, 4]);
    ids('n', 'asc');
    expect(rows[0]?.id).toBe(1);
  });

  it('keeps ties in order and what cannot be compared at the end, both ways', () => {
    expect(ids('n', 'asc')).toEqual([2, 4, 3, 1]);
    expect(ids('n', 'desc')).toEqual([3, 2, 4, 1]);
    expect(ids('name', 'asc')).toEqual([2, 4, 1, 3]);
  });

  it('a second press turns the order round, another column starts from its own', () => {
    const first = nextSort<'name' | 'n'>(null, 'n', 'desc');
    expect(first).toEqual({ key: 'n', dir: 'desc' });
    expect(nextSort(first, 'n', 'desc').dir).toBe('asc');
    expect(nextSort(first, 'name', 'asc')).toEqual({ key: 'name', dir: 'asc' });
  });
});

describe('bands', () => {
  it('rise with the value', () => {
    expect([1, 5, 6, 9, 10, 13, 14, 16, 17, 20].map((v) => bandOf(v, 'attribute'))).toEqual(
      ['poor', 'poor', 'low', 'low', 'mid', 'mid', 'good', 'good', 'high', 'high'],
    );
  });

  it('of a relation change where its words change', () => {
    const words = { hostile: 'poor', tense: 'low', neutral: 'mid', good: 'good', excellent: 'high' };
    for (let v = -100; v <= 100; v++) expect(bandOf(v, 'relation')).toBe(words[relationBand(v)]);
  });

  it('must rise in the file too', () => {
    const { bands } = PRESENTATION.interface;
    const wrong = { ...PRESENTATION.interface, bands: { ...bands, percent: [20, 20, 60, 80] } };
    expect(interfaceSchema.safeParse(wrong).success).toBe(false);
  });
});

const entry = (date: string, kind: AgendaEntry['kind']) => ({ id: `${date}-${kind}`, date, kind, labelKey: 'x', params: {} }) as unknown as AgendaEntry;
const task = (id: string, dueOn: string, approachId: string | null = null) => ({ id, dueOn, approachId }) as unknown as TaskView;
const message = (id: string, extra: Partial<InboxMessage> = {}) => ({ id, read: false, important: false, ...extra }) as unknown as InboxMessage;

describe('Continue', () => {
  it('has three states, and a choice comes before the match', () => {
    const flags = (matchToPlay: boolean) => ({ isMatchday: true, matchToPlay, matchOnTv: false, hasPendingDecision: false, hasImportantUnread: false });
    expect(continueState({ blockedBy: null, flags: flags(false) })).toBe('ready');
    expect(continueState({ blockedBy: null, flags: flags(true) })).toBe('match');
    // A match at the end of his story waits for the finale; any other one comes first.
    expect(continueState({ blockedBy: null, flags: flags(true), venture: { stage: 'finale', eveningsLeft: 0, holdsMatch: 'x' } })).toBe('venture');
    expect(continueState({ blockedBy: null, flags: flags(true), venture: { stage: 'finale', eveningsLeft: 0, holdsMatch: null } })).toBe('match');
    expect(continueState({ blockedBy: 'm1', flags: flags(true) })).toBe('decide');
  });

  const interrupts = { importantMessage: true, decision: true, matchday: true, deadline: true };
  const agenda = [entry('2026-08-10', 'match'), entry('2026-08-12', 'match'), entry('2026-08-14', 'deadline')];
  const appointment = (change: Partial<typeof interrupts>, tasks: TaskView[] = []) =>
    nextAppointment({ agenda, date: '2026-08-10', settings: { interrupts: { ...interrupts, ...change }, autosave: 'weekly' } }, tasks)?.date;

  it('announces only what it will really stop for, never today', () => {
    expect(appointment({})).toBe('2026-08-12');
    expect(appointment({ matchday: false })).toBe('2026-08-14');
    expect(appointment({ matchday: false, deadline: false })).toBeUndefined();
  });

  it('announces a task without an answer even with the stops switched off, because it stops all the same', () => {
    const off = { matchday: false, deadline: false };
    const open = task('a', '2026-08-14');
    expect(appointment(off, [open])).toBe('2026-08-14');
    expect(appointment(off, [task('b', '2026-08-20'), open])).toBe('2026-08-14');
    expect(appointment(off, [task('a', '2026-08-14', 'x')])).toBeUndefined();
    expect(appointment({}, [open])).toBe('2026-08-12');
  });
});

describe('notices and deadlines', () => {
  it('a notice is about what is new and unread, the important first, and never about the choice Continue waits for', () => {
    const inbox = [message('4'), message('3', { important: true }), message('2'), message('1'), message('0', { read: true })];
    const at = (blockedBy: string | null, ...seen: string[]) => noticeOf({ inbox, blockedBy }, new Set(seen));
    expect(at('3')).toMatchObject({ message: { id: '1' }, count: 3 });
    expect(at(null)?.message.id).toBe('3');
    expect(at(null, '3')?.message.id).toBe('1');
    expect(at(null, '1', '2', '3', '4')).toBeNull();
  });

  it('shows the tasks still to be answered that are about to expire, the closest first', () => {
    const tasks = [task('a', '2026-08-12'), task('b', '2026-08-11'), task('c', '2026-08-10', 'x'), task('d', '2026-08-20'), task('e', '2026-08-09')];
    expect(deadlines(tasks, '2026-08-10', 2).map((d) => [d.task.id, d.daysLeft])).toEqual([['b', 1], ['a', 2]]);
  });
});

describe('screens that open at once', () => {
  it('are screens of the game', () => {
    for (const id of PRESENTATION.interface.enter.still) expect(SCREENS).toContain(id);
  });
});

describe('contrast on the dark theme', () => {
  const mix = (over: string, share: number, under: string): string => {
    const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return `#${[0, 1, 2].map((i) => Math.round(at(over, i) * share + at(under, i) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
  };
  /** As in ui.module.css and football.module.css. */
  const CHANGE = ['#6fcf8f', '#ff8a80', '#e8e8ea'];
  const FOLLOWED = 0.16;

  it('the change of a number reads on every surface, and on our row with the colours of any club', () => {
    for (const under of ['#111318', '#1a1d24', '#242833'])
      for (const c of CHANGE) expect(contrastRatio(c, under)).toBeGreaterThanOrEqual(4.5);
    for (const club of clubs.clubs) {
      const accent = accentFor(club.colors[0])?.accent ?? '#7f9ccf';
      for (const c of CHANGE) expect(contrastRatio(c, mix(accent, FOLLOWED, '#111318')), club.colors[0]).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the attributes read on their colours', () => {
    for (const c of ['#d0635f', '#d98b4a', '#d6c24a', '#8cc152', '#3fae6a']) expect(contrastRatio('#111111', c)).toBeGreaterThanOrEqual(4.5);
  });
});
