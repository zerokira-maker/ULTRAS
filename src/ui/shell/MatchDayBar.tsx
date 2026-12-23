import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { useUiStore } from '../uiStore';
import { FocusRegion } from '../components/FocusRegion';
import { MatchDayActions } from '../screens/MatchDayActions';
import { playsToday } from '../screens/match/logic';
import styles from '../screens/screens.module.css';

/**
 * Shown on every screen while today's match is still to be played, so it can be
 * reached from wherever Continue stopped. The match screen has its own buttons.
 */
export function MatchDayBar() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const screen = useUiStore((s) => s.screen);
  const plans = useSimQuery((c) => c.getMatchPlans(1), [snapshot]);
  const plan = plans.data?.[0];
  if (!snapshot || screen === 'match' || !plan || !playsToday(plan, snapshot.date)) return null;

  const live = snapshot.liveMatchId === plan.matchId;
  return (
    <FocusRegion focusKey="matchday">
      <div data-testid="matchday-bar" className={styles.matchdayBar}>
        <div>
          <strong>
            {t(plan.home ? 'matchdayBar.home' : 'matchdayBar.away', {
              opponent: plan.opponentName,
              kickoff: plan.kickoff,
            })}
          </strong>
          <div className={styles.dim}>{t(live ? 'matchdayBar.live' : 'matchdayBar.hint')}</div>
        </div>
        <div className={styles.actions}>
          <MatchDayActions matchId={plan.matchId} />
        </div>
      </div>
    </FocusRegion>
  );
}
