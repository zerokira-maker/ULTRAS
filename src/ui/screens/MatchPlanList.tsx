import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { Failure, Loading } from '../components/States';
import { formatCurrency, formatShortDateWithDay } from '../format';
import { uiStore } from '../uiStore';
import { startPlay, startSimulate } from './match/actions';
import { forecastText, useLanguage } from './shared';
import styles from './screens.module.css';

/** Upcoming followed-club matches with the attend / skip plan (planMatch). */
export function MatchPlanList({ limit }: { limit: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const run = (action: typeof startPlay, matchId: string) =>
    void action(actions, matchId).then((err) => {
      setErrorKey(err);
      if (!err) uiStore.getState().openMatch(matchId);
    });
  const q = useSimQuery((c) => c.getMatchPlans(limit), [snapshot, limit]);
  if (!q.data) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;
  if (q.data.length === 0) return <p className={styles.dim}>{t('homeExt.noMatches')}</p>;
  return (
    <>
    {errorKey && <p role="alert">{t(errorKey)}</p>}
    <ul className={styles.list} data-testid="match-plans">
      {q.data.map((m) => (
        <li key={m.matchId} className={styles.row}>
          <span>
            {formatShortDateWithDay(m.date, language)} · {m.kickoff} ·{' '}
            {m.home ? t('homeExt.vsHome', { opponent: m.opponentName }) : t('homeExt.vsAway', { opponent: m.opponentName })}
            <br />
            <span className={styles.dim}>
              {t('homeExt.matchInfo', {
                cost: formatCurrency(m.cost, language),
                availability: m.availability,
                slot: t(`homeExt.slot.${m.slot}`),
              })}
              {m.weather && (
                <>
                  <br />
                  {forecastText(t, m.weather)}
                </>
              )}
            </span>
          </span>
          <FocusButton
            disabled={busy}
            aria-label={t('matchday.openPlanFor', { opponent: m.opponentName })}
            onPress={() => uiStore.getState().openMatchPlan(m.matchId)}
          >
            {t('matchday.openPlan')}
          </FocusButton>
          {m.date === snapshot?.date && (
            <>
              <FocusButton
                variant="primary"
                disabled={busy}
                onPress={() => run(startPlay, m.matchId)}
              >
                {t('liveMatch.play')}
              </FocusButton>
              <FocusButton
                disabled={busy}
                onPress={() => run(startSimulate, m.matchId)}
              >
                {t('liveMatch.simulate')}
              </FocusButton>
            </>
          )}
          <FocusButton
            disabled={busy}
            aria-pressed={m.attend}
            selected={m.attend}
            aria-label={t('homeExt.toggleAttend', { opponent: m.opponentName })}
            onPress={() => void actions.dispatch({ type: 'planMatch', matchId: m.matchId, attend: !m.attend })}
          >
            {m.attend ? t('homeExt.attending') : t('homeExt.skipping')}
          </FocusButton>
        </li>
      ))}
    </ul>
    </>
  );
}
