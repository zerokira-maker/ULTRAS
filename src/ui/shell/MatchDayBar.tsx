import { useTranslation } from 'react-i18next';
import type { MatchPlanView } from '@/sim/career/views';
import { useGameStore } from '../store/gameStore';
import { FocusRegion } from '../components/FocusRegion';
import { MatchDayActions, ToFinale, useHeld } from '../screens/MatchDayActions';
import { finaleWaits } from '../screens/ventures/logic';
import { useUiStore } from '../uiStore';
import styles from '../screens/screens.module.css';

/**
 * Shown on every screen while today's match is still to be played, so it can be
 * reached from wherever Continue stopped. The match screen has its own buttons.
 */
export function MatchDayBar({ plan, live }: { plan: MatchPlanView; live: boolean }) {
  const { t } = useTranslation();
  const onTv = useGameStore((s) => s.snapshot?.flags.matchOnTv ?? false);
  // The finale of his story falls on the same day. When it leads to this match, Play and Simulate come after it.
  const finale = useGameStore((s) => finaleWaits(s.snapshot?.venture));
  const held = useHeld(plan.matchId);
  const there = useUiStore((s) => s.screen === 'ventures');
  const bars = (
    <>
      {finale && !there && (
        <div data-testid="matchday-venture" className={styles.matchdayBar}>
          <div>
            <strong>{t('ventureUi.shell.matchday')}</strong>
            <div className={styles.dim}>{t('ventureUi.shell.matchdayHint')}</div>
          </div>
          <ToFinale focusKey="matchday-venture" />
        </div>
      )}
      <div data-testid="matchday-bar" className={styles.matchdayBar}>
        <div>
          <strong>
            {t(plan.home ? 'matchdayBar.home' : 'matchdayBar.away', {
              opponent: plan.opponentName,
              kickoff: plan.kickoff,
            })}
          </strong>
          <div className={styles.dim}>{t(held ? 'ventureUi.shell.held' : live ? 'matchdayBar.live' : onTv ? 'matchdayBar.hintTv' : 'matchdayBar.hint')}</div>
        </div>
        {!held && (
          <div className={styles.actions}>
            <MatchDayActions matchId={plan.matchId} />
          </div>
        )}
      </div>
    </>
  );
  // With nothing to press it is no stop for the focus.
  return held && there ? <div>{bars}</div> : <FocusRegion focusKey="matchday">{bars}</FocusRegion>;
}
