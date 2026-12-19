import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { formatDate } from '../format';
import { QueryView } from './football/common';
import { useLanguage } from './shared';
import styles from './screens.module.css';

export function NewsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getNews(50), [snapshot]);
  return (
    <section className={styles.screen} aria-labelledby="news-title">
      <h1 id="news-title">{t('newsScreen.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null}>
        {q.data && q.data.length === 0 ? (
          <p className={styles.dim}>{t('newsScreen.empty')}</p>
        ) : (
          <ul className={styles.list}>
            {q.data?.map((n) => (
              <li key={n.id} className={styles.panel}>
                <h2>{t(n.titleKey, n.params)}</h2>
                <p className={styles.dim}>
                  {formatDate(n.date, language)} · {t(`newsScreen.scope.${n.scope}`)}
                  {n.important ? ` · ${t('inbox.important')}` : ''}
                </p>
                <p>{t(n.bodyKey, n.params)}</p>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </section>
  );
}
