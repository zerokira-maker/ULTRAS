import { useTranslation } from 'react-i18next';
import type { CurvaEpisode } from '@/sim/curva/types';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { episodeText } from './logic';
import styles from '../screens.module.css';
import cstyles from './curva.module.css';

/** What happened in the curva, newest first. */
export function Story({ story }: { story: CurvaEpisode[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="curva-story-title">
      <h2 id="curva-story-title">
        <FactWord topic="word.curva.story" label={t('curvaUi.story.title')} />
      </h2>
      {story.length === 0 ? (
        <p className={styles.dim}>{t('curvaUi.story.empty')}</p>
      ) : (
        <ul className={styles.list} data-testid="curva-story">
          {story.map((e, i) => {
            const { key, params, common } = episodeText(e);
            return (
              <FocusStop key={story.length - i} className={cstyles.item}>
                {t(key, common ? { ...params, decision: t(common) } : params)}
                <span className={cstyles.sub}>{formatDate(e.date, language, false)}</span>
              </FocusStop>
            );
          })}
        </ul>
      )}
    </section>
  );
}
