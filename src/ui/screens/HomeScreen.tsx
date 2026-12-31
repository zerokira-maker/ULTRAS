import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { GroupCash, OwnMoney } from '../components/Money';
import { Failure, Loading } from '../components/States';
import { MatchPlanList } from './MatchPlanList';
import { HomeGoals } from './goals/HomeGoals';
import { formatDate, formatSeason, formatShortDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { FIRST_DECISION_KEY, stopReasonLabel, useLanguage, weatherText } from './shared';
import styles from './screens.module.css';

export function HomeScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const lastContinue = useGameStore((s) => s.lastContinue);
  const tasks = useSimQuery((c) => c.getTasks(), [snapshot]);
  const news = useSimQuery((c) => c.getNews(3), [snapshot]);
  if (!snapshot) return null;
  const pending = snapshot.inbox.filter((m) => m.kind === 'decision' && m.resolved !== true);
  const recent = snapshot.inbox.slice(0, 5);

  return (
    <section className={styles.screen} aria-labelledby="home-title">
      <div className={styles.header}>
        <h1 id="home-title"><ScreenWord screen="home" label={t('home.title')} /></h1>
        <span className={styles.dim}>{t('home.season', { season: formatSeason(snapshot.season) })}</span>
      </div>
      <div className={styles.grid}>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.decisions" label={t('homeExt.pendingDecisions')} /></h2>
          {pending.length === 0 ? (
            <p className={styles.dim}>{t('homeExt.noDecisions')}</p>
          ) : (
            <ul className={styles.list} data-testid="pending-decisions">
              {pending.map((m, i) => (
                <li key={m.id}>
                  <FocusButton variant="nav" {...(i === 0 ? { focusKey: FIRST_DECISION_KEY } : {})} onPress={() => uiStore.getState().openMessage(m.id)}>
                    {t(m.titleKey, m.params)}
                  </FocusButton>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.matches" label={t('homeExt.upcomingMatches')} /></h2>
          <MatchPlanList limit={3} />
        </div>
        <HomeGoals />
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.tasks" label={t('homeExt.openTasks')} /></h2>
          {!tasks.data ? (
            tasks.errorKey ? <Failure errorKey={tasks.errorKey} onRetry={tasks.retry} /> : <Loading />
          ) : tasks.data.active.length === 0 ? (
            <p className={styles.dim}>{t('homeExt.noTasks')}</p>
          ) : (
            <ul className={styles.list} data-testid="open-tasks">
              {tasks.data.active.map((task) => {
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
          )}
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.news" label={t('homeExt.latestNews')} /></h2>
          {!news.data ? (
            news.errorKey ? <Failure errorKey={news.errorKey} onRetry={news.retry} /> : <Loading />
          ) : news.data.length === 0 ? (
            <p className={styles.dim}>{t('newsScreen.empty')}</p>
          ) : (
            <ul className={styles.list}>
              {news.data.map((n) => (
                <li key={n.id}>
                  {formatShortDate(n.date, language)} · {t(n.titleKey, n.params)}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            <FocusButton onPress={() => uiStore.getState().setScreen('news')}>{t('homeExt.allNews')}</FocusButton>
          </div>
        </div>
        <div className={styles.panel}>
          <p className={styles.big}>{formatDate(snapshot.date, language)}</p>
          <p data-testid="todays-weather">
            {t('weatherUi.today', { city: snapshot.weather.city, weather: weatherText(t, snapshot.weather) })}
          </p>
          <p>
            <GroupCash text={(amount) => t('app.treasury', { amount })} />
          </p>
          <p>{t('app.unread', { count: snapshot.unreadCount })}</p>
          <p>
            {snapshot.protagonist.name} · {t(`role.${snapshot.protagonist.roleId ?? 'occasional-fan'}.name`)}
          </p>
          <p>
            <OwnMoney text={(amount) => t('homeExt.personalMoney', { amount })} />
          </p>
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.lastStop" label={t('home.lastStop')} /></h2>
          {lastContinue ? (
            <>
              <p>{lastContinue.stoppedBy.map((r) => stopReasonLabel(t, r)).join(', ')}</p>
              <p className={styles.dim}>{t('home.daysAdvanced', { count: lastContinue.daysAdvanced })}</p>
            </>
          ) : (
            <p className={styles.dim}>{t('home.noStop')}</p>
          )}
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.messages" label={t('home.recentMessages')} /></h2>
          {recent.length === 0 ? (
            <p className={styles.dim}>{t('home.noMessages')}</p>
          ) : (
            <ul className={styles.list}>
              {recent.map((m) => (
                <li key={m.id} className={m.read ? undefined : styles.unread}>
                  {formatShortDate(m.date, language)} · {t(m.titleKey, m.params)}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            <FocusButton onPress={() => uiStore.getState().setScreen('inbox')}>{t('home.openInbox')}</FocusButton>
          </div>
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.home.upcoming" label={t('home.upcoming')} /></h2>
          {snapshot.agenda.length === 0 ? (
            <p className={styles.dim}>{t('home.noUpcoming')}</p>
          ) : (
            <ul className={styles.list}>
              {snapshot.agenda.map((e) => (
                <li key={e.id}>
                  {formatShortDate(e.date, language)} · {t(`agenda.${e.kind}`)}: {t(e.labelKey, e.params)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
