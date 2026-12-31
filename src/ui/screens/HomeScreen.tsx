import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { GroupCash, OwnMoney } from '../components/Money';
import { Failure, Loading } from '../components/States';
import { MatchPlanList } from './MatchPlanList';
import { HomeGoals } from './goals/HomeGoals';
import { TodoPanel } from './home/TodoPanel';
import { formatSeason, formatShortDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { stopReasonLabel, useLanguage, weatherText } from './shared';
import styles from './screens.module.css';
import hstyles from './home/home.module.css';
import { SkyIcon } from '../art/SkyIcon';

/** What waits for him, the next match, then what happened: the most pressing things at the top (sez. 26.1). */
export function HomeScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const lastContinue = useGameStore((s) => s.lastContinue);
  const tasks = useSimQuery((c) => c.getTasks(), [snapshot]);
  const news = useSimQuery((c) => c.getNews(3), [snapshot]);
  if (!snapshot) return null;
  const recent = snapshot.inbox.slice(0, 4);
  const active = tasks.data?.active ?? [];
  // Those still to be taken in hand are among the things to do.
  const running = active.filter((x) => x.approachId !== null);

  return (
    <section className={styles.screen} aria-labelledby="home-title">
      <div className={styles.header}>
        <h1 id="home-title"><ScreenWord screen="home" label={t('home.title')} /></h1>
        <span className={styles.dim}>
          {t('home.season', { season: formatSeason(snapshot.season) })} ·{' '}
          <span data-testid="todays-weather">
            <SkyIcon weather={snapshot.weather} />
            {t('weatherUi.today', { city: snapshot.weather.city, weather: weatherText(t, snapshot.weather) })}
          </span>
        </span>
      </div>
      <TodoPanel tasks={active} />
      <div className={hstyles.columns}>
        <div className={hstyles.column}>
          <div className={styles.panel}>
            <h2><FactWord topic="word.home.matches" label={t('homeExt.nextMatch')} /></h2>
            <MatchPlanList limit={3} featured />
          </div>
          <div className={hstyles.pair}>
            <div className={styles.panel}>
              <h2><FactWord topic="word.home.news" label={t('homeExt.latestNews')} /></h2>
              {!news.data ? (
                news.errorKey ? <Failure errorKey={news.errorKey} onRetry={news.retry} /> : <Loading />
              ) : news.data.length === 0 ? (
                <p className={styles.dim}>{t('newsScreen.empty')}</p>
              ) : (
                <ul className={styles.dated}>
                  {news.data.map((n) => (
                    <li key={n.id}>
                      <span className={styles.dim}>{formatShortDate(n.date, language)}</span>
                      <span>{t(n.titleKey, n.params)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.actions}>
                <FocusButton onPress={() => uiStore.getState().setScreen('news')}>{t('homeExt.allNews')}</FocusButton>
              </div>
            </div>
            <div className={styles.panel}>
              <h2><FactWord topic="word.home.messages" label={t('home.recentMessages')} /></h2>
              {recent.length === 0 ? (
                <p className={styles.dim}>{t('home.noMessages')}</p>
              ) : (
                <ul className={styles.dated}>
                  {recent.map((m) => (
                    <li key={m.id} className={m.read ? undefined : styles.unread}>
                      <span className={styles.dim}>{formatShortDate(m.date, language)}</span>
                      <span>{t(m.titleKey, m.params)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.actions}>
                <FocusButton onPress={() => uiStore.getState().setScreen('inbox')}>{t('home.openInbox')}</FocusButton>
              </div>
            </div>
          </div>
        </div>
        <div className={hstyles.column}>
          <HomeGoals />
          {tasks.errorKey && !tasks.data && <Failure errorKey={tasks.errorKey} onRetry={tasks.retry} />}
          {running.length > 0 && (
            <div className={styles.panel}>
              <h2><FactWord topic="word.home.tasks" label={t('homeExt.openTasks')} /></h2>
              <ul className={styles.list} data-testid="open-tasks">
                {running.map((task) => {
                  const message = snapshot.inbox.find((m) => m.refId === task.id && m.kind === 'task');
                  return (
                    <li key={task.id}>
                      <FocusButton
                        variant="nav"
                        disabled={!message}
                        onPress={() => message && uiStore.getState().openMessage(message.id)}
                      >
                        {t(task.titleKey, task.params)} · {t('homeExt.due', { date: formatShortDate(task.dueOn, language) })}
                      </FocusButton>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className={styles.panel}>
            <h2>{snapshot.protagonist.name}</h2>
            <p>{t(`role.${snapshot.protagonist.roleId ?? 'occasional-fan'}.name`)}</p>
            <p>
              <OwnMoney text={(amount) => t('homeExt.personalMoney', { amount })} />
            </p>
            <p>
              <GroupCash text={(amount) => t('app.treasury', { amount })} />
            </p>
          </div>
          <div className={styles.panel}>
            <h2><FactWord topic="word.home.upcoming" label={t('home.upcoming')} /></h2>
            {snapshot.agenda.length === 0 ? (
              <p className={styles.dim}>{t('home.noUpcoming')}</p>
            ) : (
              <ul className={styles.dated}>
                {snapshot.agenda.map((e) => (
                  <li key={e.id}>
                    <span className={styles.dim}>{formatShortDate(e.date, language)}</span>
                    <span>
                      {t(`agenda.${e.kind}`)}: {t(e.labelKey, e.params)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {lastContinue && (
              <p className={styles.dim}>
                <FactWord topic="word.home.lastStop" label={t('home.lastStop')} />:{' '}
                {lastContinue.stoppedBy.map((r) => stopReasonLabel(t, r)).join(', ')} ·{' '}
                {t('home.daysAdvanced', { count: lastContinue.daysAdvanced })}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
