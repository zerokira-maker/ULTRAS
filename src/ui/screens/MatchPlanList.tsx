import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { diffDays } from '@/core/date';
import type { MatchPlanView } from '@/sim/career/views';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { Failure, Loading } from '../components/States';
import { formatCurrency, formatShortDateWithDay } from '../format';
import { uiStore } from '../uiStore';
import { startPlay, startSimulate } from './match/actions';
import { ToFinale } from './MatchDayActions';
import { commitmentText, forecastText, useLanguage, whenText } from './shared';
import styles from './screens.module.css';
import hstyles from './home/home.module.css';
import { ClubCrest } from '../art/ClubCrest';
import { SkyIcon } from '../art/SkyIcon';

/** Upcoming followed-club matches with the attend / skip plan (planMatch). `featured`: the first one as a card. */
export function MatchPlanList({ limit, featured = false }: { limit: number; featured?: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const onTv = useGameStore((s) => s.snapshot?.flags.matchOnTv ?? false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const run = (action: typeof startPlay, matchId: string) =>
    void action(actions, matchId).then((err) => {
      setErrorKey(err);
      if (!err) uiStore.getState().openMatch(matchId);
    });
  const q = useSimQuery((c) => c.getMatchPlans(limit), [snapshot, limit]);
  if (!q.data) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;
  if (q.data.length === 0) return <p className={styles.dim}>{t('homeExt.noMatches')}</p>;

  const buttons = (m: MatchPlanView) => (
    <div className={styles.actions}>
      {m.date === snapshot?.date && m.matchId === snapshot.venture?.holdsMatch && <ToFinale />}
      {m.date === snapshot?.date && m.matchId !== snapshot.venture?.holdsMatch && (
        <>
          <FocusButton variant="primary" disabled={busy} onPress={() => run(startPlay, m.matchId)}>
            {t(onTv ? 'liveMatch.watch' : 'liveMatch.play')}
          </FocusButton>
          <FocusButton disabled={busy} onPress={() => run(startSimulate, m.matchId)}>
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
      <FocusButton
        disabled={busy}
        aria-label={t('matchday.openPlanFor', { opponent: m.opponentName })}
        onPress={() => uiStore.getState().openMatchPlan(m.matchId)}
      >
        {t('matchday.openPlan')}
      </FocusButton>
    </div>
  );
  const own = { id: snapshot?.followedClub.id ?? '', name: snapshot?.followedClub.name ?? '' };
  const them = (m: MatchPlanView) => ({ id: m.opponentId, name: m.opponentName });
  const gender = snapshot?.protagonist.gender ?? 'm';
  const when = (m: MatchPlanView) => `${formatShortDateWithDay(m.date, language)} · ${m.kickoff}`;

  return (
    <>
      {errorKey && <p role="alert">{t(errorKey)}</p>}
      <ul className={styles.list} data-testid="match-plans">
        {q.data.map((m, i) =>
          featured && i === 0 ? (
            <li key={m.matchId} className={hstyles.next} data-testid="next-match">
              <div className={hstyles.teams}>
                {(m.home ? [own, them(m)] : [them(m), own]).map((club, k) => (
                  <Fragment key={club.id}>
                    {k === 1 && <span className={hstyles.versus} aria-hidden="true">–</span>}
                    <span className={hstyles.team}>
                      <ClubCrest id={club.id} size={72} />
                      {club.name}
                    </span>
                  </Fragment>
                ))}
                <span className={hstyles.where}>{t(m.home ? 'homeExt.home' : 'homeExt.away')}</span>
              </div>
              <dl className={hstyles.facts}>
                <div>
                  <dt>{snapshot ? whenText(t, diffDays(snapshot.date, m.date)) : ''}</dt>
                  <dd>{when(m)}</dd>
                </div>
                <div>
                  <dt>{t('homeExt.costLabel')}</dt>
                  <dd>{m.cost > 0 ? formatCurrency(m.cost, language) : t('homeExt.paid')}</dd>
                </div>
                <div>
                  <dt>{t(`homeExt.slot.${m.slot}`)}</dt>
                  <dd>{commitmentText(t, m.commitment, gender, language)}</dd>
                </div>
              </dl>
              <p className={styles.dim}><SkyIcon weather={m.weather} />{forecastText(t, m.weather)}</p>
              {buttons(m)}
            </li>
          ) : (
            <li key={m.matchId} className={styles.row}>
              <span className={hstyles.withCrest}>
                <ClubCrest id={m.opponentId} size={32} />
                <span>
                <strong>{m.home ? t('homeExt.vsHome', { opponent: m.opponentName }) : t('homeExt.vsAway', { opponent: m.opponentName })}</strong>
                <br />
                <span className={styles.dim}>
                  {[when(m), m.cost > 0 ? formatCurrency(m.cost, language) : t('homeExt.paid'), commitmentText(t, m.commitment, gender, language)].join(' · ')}
                  {m.weather && (
                    <>
                      <br />
                      <SkyIcon weather={m.weather} />
                      {forecastText(t, m.weather)}
                    </>
                  )}
                </span>
                </span>
              </span>
              {buttons(m)}
            </li>
          ),
        )}
      </ul>
    </>
  );
}
