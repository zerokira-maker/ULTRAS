import { useTranslation } from 'react-i18next';
import type { MatchPlanView } from '@/sim/career/views';
import { FocusRegion } from '../components/FocusRegion';
import { MatchDayActions } from '../screens/MatchDayActions';
import styles from '../screens/screens.module.css';

/**
 * Shown on every screen while today's match is still to be played, so it can be
 * reached from wherever Continue stopped. The match screen has its own buttons.
 */
export function MatchDayBar({ plan, live }: { plan: MatchPlanView; live: boolean }) {
  const { t } = useTranslation();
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
