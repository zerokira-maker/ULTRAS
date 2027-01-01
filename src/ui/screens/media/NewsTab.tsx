import { useTranslation } from 'react-i18next';
import type { MediaView, NewsView } from '@/sim/media/views';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { filterNews, pressTotal, toneTag, type NewsFilter } from './logic';
import { Tag } from './Parts';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import mstyles from './media.module.css';

const itemKey = (id: string) => `news-item-${id}`;

function Item({ news }: { news: NewsView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const tone = news.tone === null ? null : toneTag(news.tone);
  return (
    <FocusStop focusKey={itemKey(news.id)} className={mstyles.item}>
      <strong>{t(news.titleKey, news.params)}</strong>
      <span className={mstyles.meta}>
        <span>{formatDate(news.date, language, false)}</span>
        <span>
          {news.outlet} · {t(`mediaUi.outletKind.${news.outletKind}`)} · {t(`newsScreen.scope.${news.scope}`)}
        </span>
        {news.important && <span>{t('inbox.important')}</span>}
        {tone && (
          <Tag mark={tone.mark} label={t(`mediaUi.newsTone.${tone.name}`)} className={mstyles[tone.name]} />
        )}
      </span>
      <span>{t(news.bodyKey, news.params)}</span>
    </FocusStop>
  );
}

function Press({ press }: { press: MediaView['press'] }) {
  const { t } = useTranslation();
  return (
    <section className={styles.panel} aria-labelledby="media-press-title">
      <h2 id="media-press-title">
        <FactWord topic="word.media.press" label={t('mediaUi.press.title')} />
      </h2>
      <p className={cstyles.sub}>{t('mediaUi.press.about')}</p>
      <ul className={styles.list} data-testid="media-press">
        {press.map((o) => (
          <FocusStop key={o.outletId} className={cstyles.item}>
            <strong>{o.name}</strong>
            <span className={cstyles.sub}>
              {t(`mediaUi.outletKind.${o.kind}`)} · {t(`newsScreen.scope.${o.scope}`)} ·{' '}
              {t(`mediaUi.press.stance.${o.stance}`)}
            </span>
            <span className={cstyles.small}>
              {pressTotal(o) === 0
                ? t('mediaUi.press.none')
                : t('mediaUi.press.count', { bad: o.bad, neutral: o.neutral, good: o.good })}
            </span>
          </FocusStop>
        ))}
      </ul>
    </section>
  );
}

/** What the papers, the radio and the TV say, and how they stand with us. */
export function NewsTab({
  news,
  filter,
  press,
}: {
  news: readonly NewsView[];
  filter: NewsFilter;
  press: MediaView['press'];
}) {
  const { t } = useTranslation();
  const rows = filterNews(news, filter);
  const first = rows[0];
  return (
    <FocusRegion
      focusKey="media-news"
      className={cstyles.layout}
      {...(first ? { preferredChildFocusKey: itemKey(first.id) } : {})}
    >
      <div className={styles.panel}>
        {rows.length === 0 ? (
          <p className={styles.dim}>{t(filter === 'us' ? 'mediaUi.news.noneAboutUs' : filter === 'twins' ? 'mediaUi.news.noneAboutTwins' : 'newsScreen.empty')}</p>
        ) : (
          <ul className={styles.list} aria-label={t('mediaUi.tab.news')} data-testid="media-feed">
            {rows.map((n) => (
              <Item key={n.id} news={n} />
            ))}
          </ul>
        )}
      </div>
      <Press press={press} />
    </FocusRegion>
  );
}
