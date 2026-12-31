import { useTranslation } from 'react-i18next';
import type { MediaView } from '@/sim/media/views';
import { FocusButton } from '../../components/FocusButton';
import { Figure } from '../../components/Figure';
import { FactWord, ScreenWord } from '../../guide/Words';
import { uiStore } from '../../uiStore';
import styles from '../screens.module.css';
import sstyles from '../society/society.module.css';
import mstyles from './media.module.css';

/** Title, public image of the group and what it is worth today. */
export function MediaHeader({ view }: { view: MediaView | null }) {
  const { t } = useTranslation();
  const label = t('groupUi.stat.publicImage');
  return (
    <div className={mstyles.header}>
      <div className={styles.header}>
        <h1 id="news-title"><ScreenWord screen="news" label={t('nav.news')} /></h1>
        {view?.group && <span className={styles.dim}>{view.group.name}</span>}
      </div>
      {view?.group && (
        <div className={mstyles.image} data-testid="media-image">
          <div className={sstyles.meterHead}>
            <span>
              <FactWord topic="stat.publicImage" label={label} />
            </span>
            <strong>
              <Figure id={`media:${view.group.id}:image`} value={view.image} better="higher" show={(value) => t('mediaUi.image.value', { value })} />
            </strong>
          </div>
          <div
            className={sstyles.meter}
            role="meter"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={view.image}
          >
            <div className={sstyles.meterFill} style={{ width: `${view.image}%` }} />
          </div>
          <div className={mstyles.effects}>
            <span>
              <FactWord topic="word.media.police" label={t('mediaUi.image.police')} />:{' '}
              <strong>{t(`mediaUi.image.policeIs.${view.imageEffects.police}`)}</strong>
            </span>
            <span>
              <FactWord topic="word.media.club" label={t('mediaUi.image.club')} />:{' '}
              <strong>{t(`mediaUi.image.clubIs.${view.imageEffects.club}`)}</strong>
            </span>
          </div>
        </div>
      )}
      {/* At the top of the screen: the focus on it brings the image back into view. */}
      <FocusButton focusKey="media-group" onPress={() => uiStore.getState().setScreen('group')}>
        {t('nav.group')}
      </FocusButton>
    </div>
  );
}
