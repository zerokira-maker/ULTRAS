import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { FanbasePairView } from '@/sim/rivals/views';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { ClubLink } from '../football/common';
import { useLanguage } from '../shared';
import { Diplomacy } from './Diplomacy';
import { signedDelta } from './logic';
import { pairName } from './PairTable';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';
import fstyles from './fanbases.module.css';

/** The two clubs, how they get on now and what happened between them, newest first. */
export function PairCard({
  pair,
  cardRef,
  onAct,
}: {
  pair: FanbasePairView;
  cardRef: Ref<HTMLElement>;
  /** An action on this pair is about to be confirmed. */
  onAct: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <article
      ref={cardRef}
      className={styles.panel}
      aria-label={pairName(pair)}
      aria-live="polite"
      data-testid="fanbase-card"
    >
      <div>
        <ClubLink club={pair.a.club} />
        <ClubLink club={pair.b.club} />
      </div>
      <p>
        <strong>
          <FactWord topic={`word.fanbases.${pair.type}`} label={t(`rivalry.type.${pair.type}`)} />
        </strong>{' '}
        ({pair.value})
      </p>
      {pair.truceUntil && (
        <p className={styles.notice} data-testid="fanbase-truce">
          <FactWord topic="word.fanbases.truce" label={t('fanbasesUi.truce', { until: pair.truceUntil })} />
        </p>
      )}
      <dl className={cstyles.stats}>
        {/* Of our own curva the page of the group says more. */}
        {[pair.a, pair.b].slice(pair.own ? 1 : 0).map(({ club, honour }) => (
          <div key={club.id}>
            <dt>
              <FactWord topic="word.fanbases.honour" label={t('honourUi.of', { club: club.name })} />
            </dt>
            <dd>{t(`honourUi.word.${honour}`)}</dd>
          </div>
        ))}
      </dl>
      <Diplomacy pair={pair} onAct={onAct} />
      <h2><FactWord topic="word.fanbases.history" label={t('fanbasesUi.historyTitle')} /></h2>
      {pair.history.length === 0 ? (
        <p className={styles.dim}>{t('fanbasesUi.noEpisodes')}</p>
      ) : (
        <ul className={styles.list} data-testid="fanbase-history">
          {pair.history.map((h, i) => (
            <FocusStop key={pair.history.length - i} className={fstyles.item}>
              {t(`rivalry.event.${h.kind}`)} ({signedDelta(h.delta)})
              <span className={fstyles.sub}>
                {formatDate(h.date, language, false)}
                {h.change &&
                  ` · ${t('fanbasesUi.change', {
                    from: t(`rivalry.type.${h.change.from}`),
                    to: t(`rivalry.type.${h.change.to}`),
                  })}`}
              </span>
            </FocusStop>
          ))}
        </ul>
      )}
    </article>
  );
}
