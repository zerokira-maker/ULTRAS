import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { formatCurrency, formatDate, formatSeason, formatShortDate } from '../format';
import { stopReasonLabel, useLanguage } from './shared';
import styles from './screens.module.css';

export function HomeScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const lastContinue = useGameStore((s) => s.lastContinue);
  if (!snapshot) return null;
  const recent = snapshot.inbox.slice(0, 5);

  return (
    <section className={styles.screen} aria-labelledby="home-title">
      <div className={styles.header}>
        <h1 id="home-title">{t('home.title')}</h1>
        <span className={styles.dim}>{t('home.season', { season: formatSeason(snapshot.season) })}</span>
      </div>
      <div className={styles.grid}>
        <div className={styles.panel}>
          <p className={styles.big}>{formatDate(snapshot.date, language)}</p>
          <p>{t('app.treasury', { amount: formatCurrency(snapshot.treasury, language) })}</p>
          <p>{t('app.unread', { count: snapshot.unreadCount })}</p>
        </div>
        <div className={styles.panel}>
          <h2>{t('home.lastStop')}</h2>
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
          <h2>{t('home.recentMessages')}</h2>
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
          <h2>{t('home.upcoming')}</h2>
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
