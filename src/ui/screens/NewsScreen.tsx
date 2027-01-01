import { useTranslation } from 'react-i18next';
import { OptionGroup } from '../components/OptionGroup';
import { Enter } from '../components/Enter';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { QueryView } from './football/common';
import { CrisisBanner } from './media/CrisisBanner';
import { MediaHeader } from './media/MediaHeader';
import { NewsTab } from './media/NewsTab';
import { SocialTab } from './media/SocialTab';
import { StatementsTab } from './media/StatementsTab';
import { MEDIA_TABS, type MediaTab, type MediaUiState, type NewsFilter } from './media/logic';
import styles from './screens.module.css';
import mstyles from './media/media.module.css';

const TAB_TOPIC = {
  news: 'word.media.press',
  social: 'word.media.page',
  statements: 'word.media.statement',
} as const;

const update = (change: Partial<MediaUiState>) =>
  uiStore.setState((s) => ({ media: { ...s.media, ...change } }));

/** Media (sez. 23): what is said of the group, its page and its statements. */
export function NewsScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const { tab, filter } = useUiStore((s) => s.media);
  const media = useSimQuery((c) => c.getMedia(), [snapshot]);
  const news = useSimQuery((c) => c.getNews(50, filter === 'twins'), [snapshot, filter]);
  const view = media.data;
  return (
    <section className={styles.screen} aria-labelledby="news-title">
      <MediaHeader view={view} />
      <QueryView
        loading={media.loading || news.loading}
        errorKey={media.errorKey ?? news.errorKey}
        hasData={view !== null && news.data !== null}
        retry={() => {
          media.retry();
          news.retry();
        }}
      >
        {view && news.data && (
          <>
            <CrisisBanner view={view} />
            <div className={mstyles.header}>
              <OptionGroup<MediaTab>
                label={t('mediaUi.tabs')}
                value={tab}
                onChange={(next) => update({ tab: next })}
                options={MEDIA_TABS.map((value) => ({ value, label: t(`mediaUi.tab.${value}`), topic: TAB_TOPIC[value] }))}
              />
              {tab === 'news' && (
                <OptionGroup<NewsFilter>
                  label={t('mediaUi.news.filter')}
                  value={filter}
                  onChange={(next) => update({ filter: next })}
                  options={[
                    { value: 'all', label: t('mediaUi.news.all') },
                    { value: 'us', label: t('mediaUi.news.us') },
                    { value: 'twins', label: t('mediaUi.news.twins') },
                  ]}
                />
              )}
            </div>
            <Enter key={tab}>
              {tab === 'news' && <NewsTab news={news.data} filter={filter} press={view.press} />}
              {tab === 'social' && <SocialTab view={view} />}
              {tab === 'statements' && <StatementsTab view={view} />}
            </Enter>
          </>
        )}
      </QueryView>
    </section>
  );
}
