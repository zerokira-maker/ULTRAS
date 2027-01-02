import { useTranslation } from 'react-i18next';
import { useSimQuery } from '../../sim/useSimQuery';
import { FactWord } from '../../guide/Words';
import { signedDelta } from '../fanbases/logic';
import styles from './inbox.module.css';

/** Points of a phase at which the bar is full. */
const FULL = 2;

/** How a fight went, phase by phase, and why (after it: never what will happen). */
export function ClashStory({ clashId }: { clashId: string }) {
  const { t } = useTranslation();
  const story = useSimQuery((c) => c.getClashStory(clashId), [clashId]).data;
  if (!story) return null;
  return (
    <section className={styles.story} data-testid="clash-story">
      <h3><FactWord topic="word.clash.phases" label={t('clashStory.title')} /></h3>
      <ol>
        {story.phases.map((p) => {
          const share = Math.min(1, Math.abs(p.value) / FULL) * 50;
          return (
            <li key={p.phase} className={styles[p.side]}>
              <div className={styles.head}>
                <strong>{t(`clashStory.phase.${p.phase}`)}</strong>
                <span className={styles.side}>{t(`clashStory.side.${p.side}`)}</span>
              </div>
              <div className={styles.bar} aria-hidden="true">
                <span style={{ width: `${share}%`, left: p.value < 0 ? `${50 - share}%` : '50%' }} />
              </div>
              <p>{t(`clashStory.reason.${p.phase}.${p.reason === 'even' || p.reason === 'police' ? p.reason : `${p.reason}.${p.side}`}`)}</p>
            </li>
          );
        })}
      </ol>
      {story.honour && (
        <p className={styles.note} data-testid="clash-honour">
          <FactWord topic="stat.honour" label={t('honourUi.title')} /> ({signedDelta(story.honour.delta)}): {t(`honourUi.clash.${story.honour.kind}`)}
        </p>
      )}
      {story.phases.length < 3 && story.resolution !== 'police' && <p className={styles.note}>{t('clashStory.early')}</p>}
    </section>
  );
}
