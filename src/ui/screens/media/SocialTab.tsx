import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import mediaBalance from '@/data/balance/media.json';
import type { PostTone } from '@/data/schemas/mediaBalance';
import type { MediaView } from '@/sim/media/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { formatDate, formatNumber, formatShortDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { uiStore, useUiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { historyBars, openFirst, pickOpen, signedCount, topicFocusKey } from './logic';
import { Choice, Picker, Tag } from './Parts';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import sstyles from '../society/society.module.css';
import mstyles from './media.module.css';

const FIGURES_KEY = 'media-page-figures';
type Social = MediaView['social'];

/** How many follow the page, and how it has gone in the last months. */
function Page({ social }: { social: Social }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const bars = historyBars(social.history);
  return (
    <section className={styles.panel} aria-labelledby="media-page-title" data-testid="media-page">
      <h2 id="media-page-title">
        <FactWord topic="word.media.page" label={t('mediaUi.social.pageTitle')} />
      </h2>
      <ul className={styles.list}>
        <FocusStop focusKey={FIGURES_KEY} className={sstyles.info}>
          <p>
            <strong className={styles.big}>{formatNumber(social.followers, language)}</strong>{' '}
            {t('mediaUi.social.followers')}
          </p>
          <p className={cstyles.small}>
            {social.trend === null
              ? t('mediaUi.social.noTrend')
              : t('mediaUi.social.trend', { change: signedCount(social.trend, language) })}
          </p>
          <p className={cstyles.small}>{t(`mediaUi.social.reach.${social.reach}`)}</p>
          <p className={cstyles.small}>
            {social.manager
              ? t('mediaUi.social.manager', { name: social.manager })
              : t('mediaUi.social.noManager')}
          </p>
        </FocusStop>
        {bars.length > 0 && (
          <FocusStop className={sstyles.info}>
            <h3 className={cstyles.small}>{t('mediaUi.social.history')}</h3>
            <dl className={mstyles.history} data-testid="media-history">
              {bars.map((b) => (
                <div key={b.date} className={mstyles.historyRow}>
                  <dt>{formatShortDate(b.date, language)}</dt>
                  <dd aria-hidden="true">
                    <div className={mstyles.bar} style={{ width: `${b.width}%` }} />
                  </dd>
                  <dd>{formatNumber(b.followers, language)}</dd>
                </div>
              ))}
            </dl>
          </FocusStop>
        )}
      </ul>
    </section>
  );
}

/** Topic, then the three real texts; a press asks for a confirmation. */
function Composer({ view }: { view: MediaView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const chosen = useUiStore((s) => s.media.topic);
  const [confirming, setConfirming] = useState<PostTone | null>(null);
  const { topics } = view.social;
  const topic = pickOpen(topics, (x) => x.topic === chosen);
  const keys = openFirst(topics).map((x) => topicFocusKey(x.topic));
  const kept = useKeptFocus(view, topic ? [topicFocusKey(topic.topic), ...keys] : keys);
  const asked = topic?.options.find((o) => o.tone === confirming);
  return (
    <>
      <section
        {...kept}
        className={styles.panel}
        aria-labelledby="media-compose-title"
        data-testid="media-compose"
      >
        <h2 id="media-compose-title">
          <FactWord topic="word.media.compose" label={t('mediaUi.social.composeTitle')} />
        </h2>
        <Picker
          id="post-topic"
          label={t('mediaUi.social.topicLabel')}
          items={topics}
          selected={topic}
          focusKeyOf={(x) => topicFocusKey(x.topic)}
          nameOf={(x) => t(`mediaUi.topic.${x.topic}`)}
          onSelect={(x) => uiStore.setState((s) => ({ media: { ...s.media, topic: x.topic } }))}
        />
        {topic && (
          <>
            <p className={cstyles.sub}>{t('mediaUi.social.choose')}</p>
            <div className={mstyles.choices} data-testid="post-options">
              {topic.options.map((o) => (
                <Choice
                  key={o.tone}
                  id={`post-tone-${o.tone}`}
                  name={t(`mediaUi.tone.${o.tone}`)}
                  note={t(`risk.${o.risk}`)}
                  text={t(o.textKey, o.params)}
                  onPress={() => setConfirming(o.tone)}
                />
              ))}
            </div>
          </>
        )}
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {topic && asked && (
        <ConfirmDialog
          title={t('mediaUi.social.confirmTitle', {
            topic: t(`mediaUi.topic.${topic.topic}`),
            tone: t(`mediaUi.tone.${asked.tone}`),
          })}
          body={t('mediaUi.social.confirm', {
            risk: t(`risk.${asked.risk}`),
            days: mediaBalance.posts.pauseDays,
          })}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch({ type: 'publishPost', topic: topic.topic, tone: asked.tone });
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}

function Posts({ posts }: { posts: Social['posts'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="media-posts-title">
      <h2 id="media-posts-title">{t('mediaUi.social.postsTitle')}</h2>
      {posts.length === 0 ? (
        <p className={styles.dim}>{t('mediaUi.social.noPosts')}</p>
      ) : (
        <ul className={styles.list} data-testid="media-posts">
          {posts.map((p) => (
            <FocusStop key={p.id} className={mstyles.item}>
              <span>{t(p.textKey, p.params)}</span>
              <span className={mstyles.meta}>
                <span>
                  {formatDate(p.date, language, false)} · {p.author}
                </span>
                <span>
                  {t(`mediaUi.topic.${p.topic}`)} · {t(`mediaUi.tone.${p.tone}`)}
                </span>
                <Tag label={t(`mediaUi.result.${p.result}`)} />
                <span>
                  {t('mediaUi.social.postFollowers', { change: signedCount(p.followers, language) })}
                </span>
              </span>
            </FocusStop>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The page of the group: who follows it, what to publish, what has been published. */
export function SocialTab({ view }: { view: MediaView }) {
  const { t } = useTranslation();
  const chosen = useUiStore((s) => s.media.topic);
  const { social } = view;
  if (!view.group) return <p className={styles.dim}>{t('mediaUi.noGroup')}</p>;
  const start = pickOpen(social.topics, (x) => x.topic === chosen) ?? openFirst(social.topics)[0];
  return (
    <FocusRegion
      focusKey="media-social"
      className={cstyles.layout}
      preferredChildFocusKey={social.manages && start ? topicFocusKey(start.topic) : FIGURES_KEY}
    >
      <div className={cstyles.column}>
        {social.manages ? (
          <Composer view={view} />
        ) : (
          <p className={styles.notice} data-testid="media-page-who">
            {t('mediaUi.social.notYours')}
          </p>
        )}
        <Posts posts={social.posts} />
      </div>
      <Page social={social} />
    </FocusRegion>
  );
}
