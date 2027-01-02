import { useTranslation } from 'react-i18next';
import type { MatchPlanView } from '@/sim/career/views';
import { useGameStore } from '../store/gameStore';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { MatchDayActions } from '../screens/MatchDayActions';
import { finaleWaits } from '../screens/ventures/logic';
import { uiStore, useUiStore } from '../uiStore';
import styles from '../screens/screens.module.css';

/**
 * Shown on every screen while today's match is still to be played, so it can be
 * reached from wherever Continue stopped. The match screen has its own buttons.
 */
export function MatchDayBar({ plan, live }: { plan: MatchPlanView; live: boolean }) {
  const { t } = useTranslation();
  const onTv = useGameStore((s) => s.snapshot?.flags.matchOnTv ?? false);
  // The finale of his story falls on the same day: said before Play and Simulate, which stay.
  const finale = useGameStore((s) => finaleWaits(s.snapshot?.venture));
  const there = useUiStore((s) => s.screen === 'ventures');
  return (
    <FocusRegion focusKey="matchday">
      {finale && !there && (
        <div data-testid="matchday-venture" className={styles.matchdayBar}>
          <div>
            <strong>{t('ventureUi.shell.matchday')}</strong>
            <div className={styles.dim}>{t('ventureUi.shell.matchdayHint')}</div>
          </div>
          <FocusButton variant="primary" focusKey="matchday-venture" onPress={() => uiStore.getState().setScreen('ventures')}>
            {t('ventureUi.shell.button')}
          </FocusButton>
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
          <div className={styles.dim}>{t(live ? 'matchdayBar.live' : onTv ? 'matchdayBar.hintTv' : 'matchdayBar.hint')}</div>
        </div>
        <div className={styles.actions}>
          <MatchDayActions matchId={plan.matchId} />
        </div>
      </div>
    </FocusRegion>
  );
}
