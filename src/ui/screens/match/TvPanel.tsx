import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { FocusButton } from '../../components/FocusButton';
import { Icon } from '../../art/icons';
import styles from '../screens.module.css';
import mstyles from './match.module.css';

const HIT = 'tv-hit';

/** In place of the commands of the curva when he is not at the stadium: nothing he does here reaches it. */
export function TvPanel({ why, lost, onJolt, onHit }: {
  /** Nobody of the curva is there either. */
  why: 'closed' | 'banned' | null;
  /** No signal: a blow brings it back. */
  lost: boolean;
  onJolt: () => void;
  onHit: () => void;
}) {
  const { t } = useTranslation();
  const [thrown, setThrown] = useState(false);
  // The button goes with the static: the focus that was on it stays in the panel.
  const wasLost = useRef(lost);
  useEffect(() => {
    if (wasLost.current && !lost) {
      const now = getCurrentFocusKey();
      if (!now || now === HIT) void setFocus('tv-shout');
    }
    wasLost.current = lost;
  }, [lost]);
  return (
    <div className={`${styles.panel} ${mstyles.box}`} data-testid="tv-panel">
      <h2>{t('liveMatch.tv.title')}</h2>
      <p className={styles.dim}>{t('liveMatch.tv.note')}</p>
      {why && <p data-testid="curva-closed">{t(`matchday.panel.${why}`)}</p>}
      <div className={mstyles.commandGrid}>
        {lost && (
          <FocusButton focusKey={HIT} variant="primary" className={`${mstyles.command} ${mstyles.wide}`} onPress={onHit}>
            <Icon name="clap" size={18} />
            <span>{t('liveMatch.tv.hit')}</span>
          </FocusButton>
        )}
        <FocusButton focusKey="tv-shout" className={mstyles.command} onPress={onJolt}>
          <Icon name="chant" size={18} />
          <span>{t('liveMatch.tv.shout')}</span>
        </FocusButton>
        <FocusButton
          focusKey="tv-remote"
          className={mstyles.command}
          onPress={() => {
            if (!thrown) onJolt();
            setThrown(!thrown);
          }}
        >
          <Icon name="phone" size={18} />
          <span>{t(`liveMatch.tv.${thrown ? 'pick' : 'throw'}`)}</span>
        </FocusButton>
      </div>
    </div>
  );
}
