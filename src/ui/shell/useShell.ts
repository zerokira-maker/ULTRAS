/** What the frame around the screens needs to know, asked once for all of it. */
import { useEffect, useRef, useState } from 'react';
import { PRESENTATION } from '@/data/presentation';
import type { Snapshot } from '@/core/snapshot';
import type { Screen } from '../uiStore';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { waitingTrials } from '../screens/justice/logic';
import { playsToday } from '../screens/match/logic';
import { continueState, deadlines, nextAppointment, noticeOf, type NoticeView } from './logic';

export function useShellData(snapshot: Snapshot) {
  const { data } = useSimQuery(
    async (c) => {
      const [plans, tasks, justice] = await Promise.all([c.getMatchPlans(1), c.getTasks(), c.getJustice()]);
      return { plans, tasks, justice, cash: { group: justice.group?.name ?? '', treasury: snapshot.treasury } };
    },
    [snapshot],
  );
  const { plans, tasks, justice, cash } = data ?? {};
  const next = plans?.[0];
  const today = next && playsToday(next, snapshot.date) ? next : null;
  const open = tasks?.active ?? [];
  // The choice Continue waits for is already said next to it.
  const messageOf = (taskId: string) => snapshot.inbox.find((m) => m.kind === 'task' && m.refId === taskId);
  const due = deadlines(open, snapshot.date, PRESENTATION.interface.deadlineDays).filter(
    ({ task }) => messageOf(task.id)?.id !== snapshot.blockedBy,
  );
  return {
    /** Today's match, still to be played or being played. */
    today,
    state: continueState(snapshot, today !== null),
    due: due.map((d) => ({ ...d, messageId: messageOf(d.task.id)?.id ?? null })),
    appointment: nextAppointment(snapshot, open),
    cash: cash ?? null,
    toDecide:
      snapshot.inbox.filter((m) => m.kind === 'decision' && m.resolved !== true).length +
      open.filter((task) => task.approachId === null).length,
    trials: justice ? waitingTrials(justice.trials) : 0,
  };
}

/** The last messages arrived, until they are read, hidden or seen in the inbox. */
export function useNotice(snapshot: Snapshot, screen: Screen): { notice: NoticeView | null; hide: () => void } {
  const game = useGameStore((s) => s.game);
  const seen = useRef<{ game: number; ids: Set<string> } | null>(null);
  const [notice, setNotice] = useState<NoticeView | null>(null);
  useEffect(() => {
    const ids = new Set(snapshot.inbox.map((m) => m.id));
    // A game just opened: what is in its inbox has not just arrived.
    const fresh = seen.current?.game === game ? noticeOf(snapshot, seen.current.ids) : null;
    const opened = seen.current?.game !== game;
    seen.current = { game, ids };
    setNotice((old) => {
      if (screen === 'inbox' || opened) return null;
      if (fresh) return fresh;
      return old && snapshot.inbox.some((m) => m.id === old.message.id && !m.read) ? old : null;
    });
  }, [snapshot, game, screen]);
  return { notice, hide: () => setNotice(null) };
}
