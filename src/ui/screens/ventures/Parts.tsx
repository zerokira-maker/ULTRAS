/** Small pieces shared by the stages of a story. */
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { VentureRisk } from '@/data/schemas/ventures';
import type { TextRef } from '@/sim/ventures/views';
import type { CommandResult } from '@/core/commands';
import { FocusStop } from '../../components/FocusStop';
import { gameStore, useGameActions } from '../../store/gameStore';
import { percent } from './logic';
import vstyles from './ventures.module.css';

/** Writes a text of the engine. */
export function useSay(): (ref: TextRef) => string {
  const { t } = useTranslation();
  return (ref) => t(ref.key, ref.params);
}

export const TOLD_KEY = 'venture-told';

/** Sends a command of the story. */
export type Play = (command: { type: string; [k: string]: string }) => void;

/**
 * When `data` come back changed by a command the focus goes to what has just happened (TOLD_KEY): the button
 * pressed may be gone with its stage, and the story is read before the next move.
 */
export function useVentureMove(data: unknown): Play {
  const actions = useGameActions();
  const played = useRef(false);
  useEffect(() => {
    if (!played.current) return;
    played.current = false;
    // After the library has dropped the button pressed.
    const id = window.setTimeout(() => {
      void setFocus(doesFocusableExist(TOLD_KEY) ? TOLD_KEY : 'content');
    }, 0);
    return () => window.clearTimeout(id);
  }, [data]);
  return useCallback(
    (command) => {
      // Never really disabled while it runs: the button would lose the focus.
      if (gameStore.getState().busy) return;
      void actions.dispatch(command).then((res: CommandResult) => {
        played.current = res.ok;
      });
    },
    [actions],
  );
}

/** What has just happened, a stop for the focus. */
export function Told({ good, testId, children }: { good: boolean; testId?: string; children: ReactNode }) {
  return (
    <ul className={vstyles.plain}>
      <FocusStop focusKey={TOLD_KEY} className={vstyles.told} data-good={good} data-testid={testId}>
        {children}
      </FocusStop>
    </ul>
  );
}

export function Risk({ risk }: { risk: VentureRisk }) {
  const { t } = useTranslation();
  return (
    <span className={vstyles.risk} data-risk={risk}>
      {t(`risk.${risk}`)}
    </span>
  );
}

/** Cards a move asks for: those held, those missing. */
export function Needs({ needs, label }: { needs: readonly { name: TextRef; held: boolean }[]; label: string }) {
  const { t } = useTranslation();
  const say = useSay();
  return needs.map((n) => (
    <span key={n.name.key} className={vstyles.need} data-held={n.held}>
      {label}: {say(n.name)} ({t(n.held ? 'ventureUi.held' : 'ventureUi.missing')})
    </span>
  ));
}

/** A bar whose value is written beside it. `mark`: a notch on it. */
export function Bar({ value, total, mark, tone }: { value: number; total: number; mark?: number; tone?: 'threat' }) {
  return (
    <div className={vstyles.bar} data-tone={tone} aria-hidden="true">
      <i style={{ width: `${percent(value, total)}%` }} />
      {mark !== undefined && <b style={{ left: `${percent(mark, total)}%` }} />}
    </div>
  );
}
