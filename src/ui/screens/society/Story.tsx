import { useTranslation } from 'react-i18next';
import type { ClubEpisode } from '@/sim/club/types';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { episodeText } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';

/** What happened between the curva and the club, newest first. */
export function Story({ story }: { story: ClubEpisode[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="society-story-title">
      <h2 id="society-story-title">
        <FactWord topic="word.society.story" label={t('clubUi.story.title')} />
      </h2>
      {story.length === 0 ? (
        <p className={styles.dim}>{t('clubUi.story.empty')}</p>
      ) : (
        <ul className={styles.list} data-testid="society-story">
          {story.map((e, i) => {
            const { key, params, request } = episodeText(e);
            return (
              <FocusStop key={story.length - i} className={cstyles.item}>
                {t(key, request ? { ...params, request: t(request) } : params)}
                <span className={cstyles.sub}>{formatDate(e.date, language, false)}</span>
              </FocusStop>
            );
          })}
        </ul>
      )}
    </section>
  );
}
