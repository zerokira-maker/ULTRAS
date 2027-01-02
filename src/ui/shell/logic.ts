/** Pure logic of the shell: state of Continue, next appointment, notices and deadlines. Tested in tests/interface.test.ts. */
import { diffDays } from '@/core/date';
import type { InterruptReason } from '@/core/interrupts';
import type { Snapshot } from '@/core/snapshot';
import type { AgendaEntry, AgendaKind, InboxMessage } from '@/core/world';
import type { TaskView } from '@/sim/career/views';
import { finaleWaits } from '../screens/ventures/logic';

/**
 * Ready to go on, a choice comes first, or today's match is still to be played: then only Play or Simulate lead on.
 * venture: the finale of his story is today, and Continue opens it (gameStore.ts).
 */
export type ContinueState = 'ready' | 'decide' | 'match' | 'venture';

export function continueState(snapshot: Pick<Snapshot, 'blockedBy' | 'flags'> & Partial<Pick<Snapshot, 'venture'>>): ContinueState {
  if (snapshot.blockedBy !== null) return 'decide';
  // The match that waits for the finale comes after it.
  if (snapshot.flags.matchToPlay && !snapshot.venture?.holdsMatch) return 'match';
  return finaleWaits(snapshot.venture) ? 'venture' : 'ready';
}

const STOPS: Record<AgendaKind, InterruptReason> = { match: 'matchday', deadline: 'deadline' };

export type Appointment = Pick<AgendaEntry, 'date' | 'kind' | 'labelKey' | 'params'>;

/**
 * The next dated thing Continue will stop for. A task without an answer stops it on its day whatever the settings
 * say (core/pending.ts). What happens by chance cannot be known, and is not announced.
 */
export function nextAppointment(
  { agenda, date, settings }: Pick<Snapshot, 'agenda' | 'date' | 'settings'>,
  tasks: readonly TaskView[],
): Appointment | null {
  const planned = agenda.find((e) => e.date > date && settings.interrupts[STOPS[e.kind]]) ?? null;
  const [task] = tasks.filter((x) => x.approachId === null && x.dueOn > date).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  if (!task || (planned && planned.date <= task.dueOn)) return planned;
  return { date: task.dueOn, kind: 'deadline', labelKey: task.titleKey, params: task.params };
}

export interface NoticeView {
  /** The one to open. */
  message: InboxMessage;
  /** New ones, that one included. */
  count: number;
}

/** What has arrived since the messages in `seen`: an important one, else the oldest. The choice Continue waits for is said there. */
export function noticeOf(snapshot: Pick<Snapshot, 'inbox' | 'blockedBy'>, seen: ReadonlySet<string>): NoticeView | null {
  const fresh = snapshot.inbox.filter((m) => !m.read && m.id !== snapshot.blockedBy && !seen.has(m.id)).reverse();
  const message = fresh.find((m) => m.important) ?? fresh[0];
  return message ? { message, count: fresh.length } : null;
}

export interface Deadline {
  task: TaskView;
  daysLeft: number;
}

/** Tasks still without an answer that are due within `within` days, the closest first. */
export function deadlines(tasks: readonly TaskView[], today: string, within: number): Deadline[] {
  return tasks
    .filter((task) => task.approachId === null)
    .map((task) => ({ task, daysLeft: diffDays(today, task.dueOn) }))
    .filter((d) => d.daysLeft >= 0 && d.daysLeft <= within)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
